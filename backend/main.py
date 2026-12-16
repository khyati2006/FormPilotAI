
import os
import re
import secrets
from datetime import datetime, timedelta, timezone
from typing import Optional

import fitz
import jwt
from fastapi import FastAPI, UploadFile, File, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pwdlib import PasswordHash
from pydantic import BaseModel, EmailStr

from database import get_connection
from semantic_matcher import semantic_match


app = FastAPI(title="FormPilotAI")

SECRET_KEY = os.getenv("SECRET_KEY") or secrets.token_urlsafe(32)
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7

password_hash = PasswordHash.recommended()
security = HTTPBearer()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://formpilotai-frontend.onrender.com",
        "http://127.0.0.1:5500",
        "http://localhost:5500"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------- DATA MODELS ----------------

class SignupRequest(BaseModel):
    email: EmailStr
    password: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class Profile(BaseModel):
    name: str = ""
    first_name: str = ""
    last_name: str = ""
    email: str = ""
    phone: str = ""
    linkedin: str = ""
    current_city: str = ""
    state: str = ""
    country: str = ""
    education: str = ""
    college: str = ""
    stream: str = ""
    skills: str = ""
    projects: str = ""
    experience: str = ""
    positions_of_responsibility: str = ""
    graduation_year: str = ""
    gender: str = ""
    user_type: str = ""


class FieldMatchRequest(BaseModel):
    label: str


class Application(BaseModel):
    company_name: str
    job_role: str
    application_link: Optional[str] = None
    status: str = "Pending"
    applied_date: Optional[str] = None
    notes: Optional[str] = None


VALID_STATUSES = ["Applied", "Pending", "Completed"]


# ---------------- AUTHENTICATION ----------------

def create_access_token(user_id: int):
    expires = datetime.now(timezone.utc) + timedelta(
        minutes=ACCESS_TOKEN_EXPIRE_MINUTES
    )

    return jwt.encode(
        {"sub": str(user_id), "exp": expires},
        SECRET_KEY,
        algorithm=ALGORITHM
    )


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        payload = jwt.decode(
            credentials.credentials,
            SECRET_KEY,
            algorithms=[ALGORITHM]
        )
        user_id = int(payload["sub"])

    except (jwt.InvalidTokenError, KeyError, ValueError, TypeError):
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired login. Please log in again."
        )

    connection = get_connection()
    try:
        user = connection.execute(
            "SELECT id, email FROM users WHERE id = ?",
            (user_id,)
        ).fetchone()
    finally:
        connection.close()

    if not user:
        raise HTTPException(status_code=401, detail="User not found.")

    return dict(user)


@app.post("/signup")
def signup(request: SignupRequest):
    email = str(request.email).strip().lower()

    if len(request.password) < 8:
        raise HTTPException(
            status_code=400,
            detail="Password must contain at least 8 characters."
        )

    connection = get_connection()

    try:
        existing = connection.execute(
            "SELECT id FROM users WHERE email = ?",
            (email,)
        ).fetchone()

        if existing:
            raise HTTPException(
                status_code=409,
                detail="An account with this email already exists."
            )

        user_count = connection.execute(
            "SELECT COUNT(*) AS total FROM users"
        ).fetchone()["total"]

        cursor = connection.execute(
            "INSERT INTO users (email, password_hash) VALUES (?, ?)",
            (email, password_hash.hash(request.password))
        )

        user_id = cursor.lastrowid

        if user_count == 0:
            connection.execute(
                "UPDATE profiles SET user_id = ? WHERE user_id IS NULL",
                (user_id,)
            )
            connection.execute(
                "UPDATE applications SET user_id = ? WHERE user_id IS NULL",
                (user_id,)
            )

        connection.commit()

    finally:
        connection.close()

    return {
        "message": "Account created successfully!",
        "access_token": create_access_token(user_id),
        "token_type": "bearer"
    }


@app.post("/login")
def login(request: LoginRequest):
    email = str(request.email).strip().lower()

    connection = get_connection()
    try:
        user = connection.execute(
            "SELECT * FROM users WHERE email = ?",
            (email,)
        ).fetchone()
    finally:
        connection.close()

    if not user or not password_hash.verify(
        request.password,
        user["password_hash"]
    ):
        raise HTTPException(
            status_code=401,
            detail="Incorrect email or password."
        )

    return {
        "message": "Login successful!",
        "access_token": create_access_token(user["id"]),
        "token_type": "bearer"
    }


# ---------------- GENERAL EXTRACTION ----------------

def extract_email(text):
    match = re.search(
        r'[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}',
        text
    )
    return match.group(0) if match else ""


def extract_phone(text):
    patterns = [
        r'\+\d{1,3}[\s-]?\d[\d\s()-]{7,}\d',
        r'\b\d{10}\b'
    ]

    for pattern in patterns:
        match = re.search(pattern, text)
        if match:
            return match.group(0).strip()

    return ""


def extract_linkedin(text):
    pattern = (
        r'(?:https?://)?(?:www\.)?linkedin\.com/'
        r'(?:in|pub|company)/[^\s,;|]+'
    )

    match = re.search(pattern, text, re.IGNORECASE)

    if not match:
        return ""

    url = match.group(0).rstrip(".,;)")

    if not url.startswith(("http://", "https://")):
        url = "https://" + url

    return url


def extract_name(text):
    lines = [line.strip() for line in text.splitlines() if line.strip()]

    for line in lines[:10]:
        if (
            not any(char.isdigit() for char in line)
            and "@" not in line
            and "linkedin.com" not in line.lower()
            and len(line.split()) >= 2
            and len(line) < 80
        ):
            return line

    return ""


def split_name(name):
    parts = name.strip().split()

    if not parts:
        return "", ""

    if len(parts) == 1:
        return parts[0], ""

    return " ".join(parts[:-1]), parts[-1]


# ---------------- EDUCATION EXTRACTION ----------------

INSTITUTION_KEYWORDS = [
    "university", "college", "institute",
    "school", "academy", "polytechnic"
]


def extract_college(education):
    lines = [
        line.strip(" ,|;-")
        for line in education.splitlines()
        if line.strip()
    ]

    for line in lines:
        if any(keyword in line.lower() for keyword in INSTITUTION_KEYWORDS):
            return line

    for line in lines:
        for part in line.split(","):
            part = part.strip()
            if any(keyword in part.lower() for keyword in INSTITUTION_KEYWORDS):
                return part

    return ""


def extract_stream(education):
    lines = [line.strip() for line in education.splitlines() if line.strip()]

    degree_pattern = re.compile(
        r'\b(?:B\.?\s?Tech|M\.?\s?Tech|B\.?\s?E\.?|M\.?\s?E\.?|'
        r'B\.?\s?Sc\.?|M\.?\s?Sc\.?|BCA|MCA|BBA|MBA|'
        r'BA|MA|BE|ME|Ph\.?D\.?|Diploma)\b',
        re.IGNORECASE
    )

    for line in lines:
        match = degree_pattern.search(line)

        if match:
            remainder = line[match.end():].strip(" ,:-")

            if remainder:
                for keyword in INSTITUTION_KEYWORDS:
                    index = remainder.lower().find(keyword)
                    if index >= 0:
                        remainder = remainder[:index].strip(" ,:-")

                return remainder

    return ""


def extract_graduation_year(text):
    patterns = [
        r'(?:expected\s+graduation|graduation\s+year|'
        r'year\s+of\s+graduation|passing\s+year|'
        r'expected\s+to\s+graduate|expected\s+completion)'
        r'\s*[:\-]?\s*((?:19|20)\d{2})',
        r'\b((?:19|20)\d{2})\s*[-–]\s*(?:(?:present|current)|((?:19|20)\d{2}))\b'
    ]

    for pattern in patterns:
        match = re.search(pattern, text, re.IGNORECASE)

        if match:
            if match.lastindex and match.lastindex >= 2 and match.group(2):
                return match.group(2)
            return match.group(1)

    return ""


# ---------------- SECTION EXTRACTION ----------------

SECTION_HEADINGS = {
    "education": [
        "education", "academic background",
        "academic qualifications", "educational background",
        "academic details", "qualifications"
    ],
    "skills": [
        "skills", "technical skills", "key skills",
        "core skills", "technical expertise",
        "technical proficiencies"
    ],
    "projects": [
        "projects", "personal projects", "academic projects",
        "project experience", "key projects"
    ],
    "experience": [
        "experience", "work experience", "professional experience",
        "employment history", "work history",
        "internships", "internship experience"
    ],
    "positions_of_responsibility": [
        "positions of responsibility", "position of responsibility",
        "positions of responsibilities", "position of responsibilities",
        "leadership experience", "leadership roles",
        "responsibilities", "positions held",
        "extra curricular activities", "extracurricular activities",
        "co curricular activities"
    ]
}


def normalize_heading(line):
    cleaned = line.lower().strip()
    cleaned = re.sub(r'^[^a-z0-9]+', '', cleaned)
    cleaned = re.sub(r'[^a-z0-9]+$', '', cleaned)
    cleaned = re.sub(r'[^a-z0-9 ]', '', cleaned)
    return re.sub(r'\s+', ' ', cleaned).strip()


def identify_heading(line):
    cleaned = normalize_heading(line)

    for section, headings in SECTION_HEADINGS.items():
        if cleaned in headings:
            return section

    return None


def extract_section(text, target_section):
    lines = text.splitlines()
    capturing = False
    section_content = []

    for line in lines:
        heading = identify_heading(line)

        if heading:
            if heading == target_section:
                capturing = True
                continue

            if capturing:
                break

        if capturing and line.strip():
            section_content.append(line.strip())

    return "\n".join(section_content).strip()


# ---------------- FIELD MATCHING ----------------

@app.post("/match-field")
def match_field(request: FieldMatchRequest):
    if not request.label.strip():
        raise HTTPException(
            status_code=400,
            detail="Field label cannot be empty."
        )

    return semantic_match(request.label)


# ---------------- RESUME UPLOAD ----------------

@app.post("/upload-resume")
async def upload_resume(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user)
):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are supported."
        )

    contents = await file.read()

    if not contents:
        raise HTTPException(status_code=400, detail="The uploaded PDF is empty.")

    if not contents.startswith(b"%PDF-"):
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is not a valid PDF."
        )

    pdf = None

    try:
        pdf = fitz.open(stream=contents, filetype="pdf")

        if pdf.is_encrypted:
            raise HTTPException(
                status_code=400,
                detail="This PDF is password-protected. Please upload an unlocked PDF."
            )

        extracted_text = "\n".join(page.get_text() for page in pdf)

        if not extracted_text.strip():
            raise HTTPException(
                status_code=400,
                detail="No selectable text found. Please upload a text-based PDF."
            )

        name = extract_name(extracted_text)
        education = extract_section(extracted_text, "education")
        first_name, last_name = split_name(name)

        return {
            "filename": file.filename,
            "name": name,
            "first_name": first_name,
            "last_name": last_name,
            "email": extract_email(extracted_text),
            "phone": extract_phone(extracted_text),
            "linkedin": extract_linkedin(extracted_text),
            "current_city": "",
            "state": "",
            "country": "",
            "education": education,
            "college": extract_college(education),
            "stream": extract_stream(education),
            "skills": extract_section(extracted_text, "skills"),
            "projects": extract_section(extracted_text, "projects"),
            "experience": extract_section(extracted_text, "experience"),
            "positions_of_responsibility": extract_section(
                extracted_text, "positions_of_responsibility"
            ),
            "graduation_year": extract_graduation_year(extracted_text),
            "extracted_text": extracted_text,
            "message": "Resume uploaded and processed successfully!"
        }

    except HTTPException:
        raise

    except Exception as e:
        print("PDF PROCESSING ERROR:", repr(e))
        raise HTTPException(
            status_code=400,
            detail="Unable to process this PDF. Please try another text-based PDF."
        )

    finally:
        if pdf is not None:
            pdf.close()


# ---------------- PROFILE APIs ----------------

@app.post("/save-profile")
def save_profile(
    profile: Profile,
    current_user: dict = Depends(get_current_user)
):
    connection = get_connection()

    try:
        connection.execute("""
            INSERT INTO profiles (
                user_id, name, first_name, last_name, email, phone, linkedin,
                current_city, state, country, education, college, stream,
                skills, projects, experience, positions_of_responsibility,
                graduation_year, gender, user_type
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """, (
            current_user["id"],
            profile.name, profile.first_name, profile.last_name,
            profile.email, profile.phone, profile.linkedin,
            profile.current_city, profile.state, profile.country,
            profile.education, profile.college, profile.stream,
            profile.skills, profile.projects, profile.experience,
            profile.positions_of_responsibility, profile.graduation_year,
            profile.gender, profile.user_type
        ))

        connection.commit()
    finally:
        connection.close()

    return {"message": "Profile saved successfully!"}


@app.get("/profiles")
def get_profiles(current_user: dict = Depends(get_current_user)):
    connection = get_connection()

    try:
        rows = connection.execute(
            "SELECT * FROM profiles WHERE user_id = ? ORDER BY id DESC",
            (current_user["id"],)
        ).fetchall()
    finally:
        connection.close()

    return [dict(row) for row in rows]


@app.put("/profiles/{profile_id}")
def update_profile(
    profile_id: int,
    profile: Profile,
    current_user: dict = Depends(get_current_user)
):
    connection = get_connection()

    try:
        cursor = connection.execute("""
            UPDATE profiles
            SET name = ?, first_name = ?, last_name = ?,
                email = ?, phone = ?, linkedin = ?,
                current_city = ?, state = ?, country = ?,
                education = ?, college = ?, stream = ?,
                skills = ?, projects = ?, experience = ?,
                positions_of_responsibility = ?,
                graduation_year = ?, gender = ?, user_type = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ? AND user_id = ?
        """, (
            profile.name, profile.first_name, profile.last_name,
            profile.email, profile.phone, profile.linkedin,
            profile.current_city, profile.state, profile.country,
            profile.education, profile.college, profile.stream,
            profile.skills, profile.projects, profile.experience,
            profile.positions_of_responsibility,
            profile.graduation_year, profile.gender, profile.user_type,
            profile_id, current_user["id"]
        ))

        connection.commit()
    finally:
        connection.close()

    if cursor.rowcount == 0:
        raise HTTPException(status_code=404, detail="Profile not found.")

    return {"message": "Profile updated successfully!"}


# ---------------- APPLICATION TRACKER APIs ----------------

@app.post("/applications")
def create_application(
    application: Application,
    current_user: dict = Depends(get_current_user)
):
    if not application.company_name.strip() or not application.job_role.strip():
        raise HTTPException(
            status_code=400,
            detail="Company name and job role are required."
        )

    if application.status not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail="Invalid application status.")

    connection = get_connection()

    try:
        cursor = connection.execute("""
            INSERT INTO applications (
                user_id, company_name, job_role, application_link,
                status, applied_date, notes
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
        """, (
            current_user["id"],
            application.company_name,
            application.job_role,
            application.application_link,
            application.status,
            application.applied_date,
            application.notes
        ))

        application_id = cursor.lastrowid
        connection.commit()
    finally:
        connection.close()

    return {
        "message": "Application added successfully!",
        "application_id": application_id
    }


@app.get("/applications")
def get_applications(current_user: dict = Depends(get_current_user)):
    connection = get_connection()

    try:
        rows = connection.execute("""
            SELECT * FROM applications
            WHERE user_id = ?
            ORDER BY id DESC
        """, (current_user["id"],)).fetchall()
    finally:
        connection.close()

    return [dict(row) for row in rows]


@app.put("/applications/{application_id}")
def update_application(
    application_id: int,
    application: Application,
    current_user: dict = Depends(get_current_user)
):
    if not application.company_name.strip() or not application.job_role.strip():
        raise HTTPException(
            status_code=400,
            detail="Company name and job role are required."
        )

    if application.status not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail="Invalid application status.")

    connection = get_connection()

    try:
        cursor = connection.execute("""
            UPDATE applications
            SET company_name = ?, job_role = ?, application_link = ?,
                status = ?, applied_date = ?, notes = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ? AND user_id = ?
        """, (
            application.company_name,
            application.job_role,
            application.application_link,
            application.status,
            application.applied_date,
            application.notes,
            application_id,
            current_user["id"]
        ))

        connection.commit()
    finally:
        connection.close()

    if cursor.rowcount == 0:
        raise HTTPException(status_code=404, detail="Application not found.")

    return {"message": "Application updated successfully!"}


@app.delete("/applications/{application_id}")
def delete_application(
    application_id: int,
    current_user: dict = Depends(get_current_user)
):
    connection = get_connection()

    try:
        cursor = connection.execute("""
            DELETE FROM applications
            WHERE id = ? AND user_id = ?
        """, (application_id, current_user["id"]))

        connection.commit()
    finally:
        connection.close()

    if cursor.rowcount == 0:
        raise HTTPException(status_code=404, detail="Application not found.")

    return {"message": "Application deleted successfully!"}
