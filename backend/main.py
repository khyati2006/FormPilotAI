
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
import fitz
import re

from database import get_connection
from semantic_matcher import semantic_match

app = FastAPI(title="FormPilotAI")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------- DATA MODELS ----------------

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

    if len(parts) == 0:
        return "", ""

    if len(parts) == 1:
        return parts[0], ""

    return " ".join(parts[:-1]), parts[-1]


# ---------------- EDUCATION EXTRACTION ----------------

INSTITUTION_KEYWORDS = [
    "university",
    "college",
    "institute",
    "school",
    "academy",
    "polytechnic"
]


def extract_college(education):
    lines = [
        line.strip(" ,|;-")
        for line in education.splitlines()
        if line.strip()
    ]

    for line in lines:
        if any(
            keyword in line.lower()
            for keyword in INSTITUTION_KEYWORDS
        ):
            return line

    for line in lines:
        parts = [part.strip() for part in line.split(",")]

        for part in parts:
            if any(
                keyword in part.lower()
                for keyword in INSTITUTION_KEYWORDS
            ):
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
            return match.group(2) or match.group(1)

    return ""


# ---------------- SECTION EXTRACTION ----------------

SECTION_HEADINGS = {
    "education": [
        "education",
        "academic background",
        "academic qualifications",
        "educational background",
        "academic details",
        "qualifications"
    ],
    "skills": [
        "skills",
        "technical skills",
        "key skills",
        "core skills",
        "technical expertise",
        "technical proficiencies"
    ],
    "projects": [
        "projects",
        "personal projects",
        "academic projects",
        "project experience",
        "key projects"
    ],
    "experience": [
        "experience",
        "work experience",
        "professional experience",
        "employment history",
        "work history",
        "internships",
        "internship experience"
    ],
    "positions_of_responsibility": [
        "positions of responsibility",
        "position of responsibility",
        "positions of responsibilities",
        "position of responsibilities",
        "leadership experience",
        "leadership roles",
        "responsibilities",
        "positions held",
        "extra curricular activities",
        "extracurricular activities",
        "co curricular activities"
    ]
}


def normalize_heading(line):
    cleaned = line.lower().strip()
    cleaned = re.sub(r'^[^a-z0-9]+', '', cleaned)
    cleaned = re.sub(r'[^a-z0-9]+$', '', cleaned)
    cleaned = re.sub(r'[^a-z0-9 ]', '', cleaned)
    cleaned = re.sub(r'\s+', ' ', cleaned).strip()

    return cleaned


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
async def upload_resume(file: UploadFile = File(...)):

    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are supported."
        )

    contents = await file.read()

    try:
        pdf = fitz.open(stream=contents, filetype="pdf")
        extracted_text = ""

        for page in pdf:
            extracted_text += page.get_text() + "\n"

        pdf.close()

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
                extracted_text,
                "positions_of_responsibility"
            ),
            "graduation_year": extract_graduation_year(extracted_text),
            "extracted_text": extracted_text,
            "message": "Resume uploaded and processed successfully!"
        }

    except Exception:
        raise HTTPException(
            status_code=400,
            detail="Unable to process this PDF."
        )


# ---------------- PROFILE APIs ----------------

@app.post("/save-profile")
def save_profile(profile: Profile):

    connection = get_connection()

    connection.execute("""
        INSERT INTO profiles (
            name, first_name, last_name, email, phone, linkedin,
            current_city, state, country, education, college, stream,
            skills, projects, experience, positions_of_responsibility,
            graduation_year, gender, user_type
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        profile.name,
        profile.first_name,
        profile.last_name,
        profile.email,
        profile.phone,
        profile.linkedin,
        profile.current_city,
        profile.state,
        profile.country,
        profile.education,
        profile.college,
        profile.stream,
        profile.skills,
        profile.projects,
        profile.experience,
        profile.positions_of_responsibility,
        profile.graduation_year,
        profile.gender,
        profile.user_type
    ))

    connection.commit()
    connection.close()

    return {"message": "Profile saved successfully!"}


@app.get("/profiles")
def get_profiles():

    connection = get_connection()

    rows = connection.execute(
        "SELECT * FROM profiles ORDER BY id DESC"
    ).fetchall()

    connection.close()

    return [dict(row) for row in rows]


@app.put("/profiles/{profile_id}")
def update_profile(profile_id: int, profile: Profile):

    connection = get_connection()

    cursor = connection.execute("""
        UPDATE profiles
        SET name = ?, first_name = ?, last_name = ?,
            email = ?, phone = ?, linkedin = ?,
            current_city = ?, state = ?, country = ?,
            education = ?, college = ?, stream = ?,
            skills = ?, projects = ?, experience = ?,
            positions_of_responsibility = ?,
            graduation_year = ?,
            gender = ?,
            user_type = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    """, (
        profile.name,
        profile.first_name,
        profile.last_name,
        profile.email,
        profile.phone,
        profile.linkedin,
        profile.current_city,
        profile.state,
        profile.country,
        profile.education,
        profile.college,
        profile.stream,
        profile.skills,
        profile.projects,
        profile.experience,
        profile.positions_of_responsibility,
        profile.graduation_year,
        profile.gender,
        profile.user_type,
        profile_id
    ))

    connection.commit()
    connection.close()

    if cursor.rowcount == 0:
        raise HTTPException(
            status_code=404,
            detail="Profile not found."
        )

    return {"message": "Profile updated successfully!"}


# ---------------- APPLICATION TRACKER APIs ----------------

@app.post("/applications")
def create_application(application: Application):

    if not application.company_name.strip():
        raise HTTPException(
            status_code=400,
            detail="Company name is required."
        )

    if not application.job_role.strip():
        raise HTTPException(
            status_code=400,
            detail="Job role is required."
        )

    if application.status not in VALID_STATUSES:
        raise HTTPException(
            status_code=400,
            detail="Invalid application status."
        )

    connection = get_connection()

    cursor = connection.execute("""
        INSERT INTO applications (
            company_name, job_role, application_link,
            status, applied_date, notes
        )
        VALUES (?, ?, ?, ?, ?, ?)
    """, (
        application.company_name,
        application.job_role,
        application.application_link,
        application.status,
        application.applied_date,
        application.notes
    ))

    application_id = cursor.lastrowid

    connection.commit()
    connection.close()

    return {
        "message": "Application added successfully!",
        "application_id": application_id
    }


@app.get("/applications")
def get_applications():

    connection = get_connection()

    rows = connection.execute("""
        SELECT * FROM applications
        ORDER BY id DESC
    """).fetchall()

    connection.close()

    return [dict(row) for row in rows]


@app.put("/applications/{application_id}")
def update_application(
    application_id: int,
    application: Application
):

    if not application.company_name.strip():
        raise HTTPException(
            status_code=400,
            detail="Company name is required."
        )

    if not application.job_role.strip():
        raise HTTPException(
            status_code=400,
            detail="Job role is required."
        )

    if application.status not in VALID_STATUSES:
        raise HTTPException(
            status_code=400,
            detail="Invalid application status."
        )

    connection = get_connection()

    cursor = connection.execute("""
        UPDATE applications
        SET company_name = ?,
            job_role = ?,
            application_link = ?,
            status = ?,
            applied_date = ?,
            notes = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    """, (
        application.company_name,
        application.job_role,
        application.application_link,
        application.status,
        application.applied_date,
        application.notes,
        application_id
    ))

    connection.commit()
    connection.close()

    if cursor.rowcount == 0:
        raise HTTPException(
            status_code=404,
            detail="Application not found."
        )

    return {"message": "Application updated successfully!"}


@app.delete("/applications/{application_id}")
def delete_application(application_id: int):

    connection = get_connection()

    cursor = connection.execute("""
        DELETE FROM applications
        WHERE id = ?
    """, (application_id,))

    connection.commit()
    connection.close()

    if cursor.rowcount == 0:
        raise HTTPException(
            status_code=404,
            detail="Application not found."
        )

    return {"message": "Application deleted successfully!"}
