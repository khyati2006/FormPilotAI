
from sentence_transformers import SentenceTransformer, util

model = SentenceTransformer("all-MiniLM-L6-v2")

field_descriptions = {
    "name": [
        "full name",
        "applicant name",
        "candidate name",
        "your name"
    ],
    "first_name": [
        "first name",
        "given name",
        "forename"
    ],
    "last_name": [
        "last name",
        "surname",
        "family name"
    ],
    "email": [
        "email",
        "email address",
        "contact email"
    ],
    "phone": [
        "phone number",
        "mobile number",
        "contact number",
        "telephone"
    ],
    "linkedin": [
        "LinkedIn profile",
        "LinkedIn URL",
        "professional networking profile",
        "LinkedIn profile link"
    ],
    "college": [
        "college name",
        "university name",
        "educational institution",
        "institution currently enrolled in",
        "name of school or university"
    ],
    "stream": [
        "academic stream",
        "branch of study",
        "degree specialization",
        "major",
        "field of study",
        "academic discipline"
    ],
    "education": [
        "educational qualification",
        "highest qualification",
        "current degree",
        "education background"
    ],
    "degree": [
        "degree",
        "course",
        "qualification",
        "program of study"
    ],
    "graduation_year": [
        "graduation year",
        "expected year of graduation",
        "year of completion",
        "passing year"
    ],
    "skills": [
        "technical skills",
        "programming languages",
        "technologies known",
        "skills and tools"
    ],
    "projects": [
        "academic projects",
        "personal projects",
        "project experience"
    ],
    "experience": [
        "work experience",
        "professional experience",
        "employment history",
        "internship experience"
    ],
    "positions_of_responsibility": [
        "positions of responsibility",
        "leadership roles",
        "student responsibilities",
        "extracurricular leadership"
    ]
}

field_embeddings = {
    field: model.encode(descriptions, convert_to_tensor=True)
    for field, descriptions in field_descriptions.items()
}


def semantic_match(label, threshold=0.45):
    if not label or not label.strip():
        return None

    label_embedding = model.encode(
        label,
        convert_to_tensor=True
    )

    best_field = None
    best_score = 0

    for field, embeddings in field_embeddings.items():
        similarities = util.cos_sim(
            label_embedding,
            embeddings
        )[0]

        score = float(similarities.max())

        if score > best_score:
            best_score = score
            best_field = field

    if best_score >= threshold:
        return {
            "matched_profile_field": best_field,
            "confidence": round(best_score, 4)
        }

    return None
