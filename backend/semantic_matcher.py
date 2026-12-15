
from functools import lru_cache
from fastembed import TextEmbedding
import math

field_descriptions = {
    "name": ["full name", "applicant name", "candidate name", "your name"],
    "first_name": ["first name", "given name", "forename"],
    "last_name": ["last name", "surname", "family name"],
    "email": ["email", "email address", "contact email"],
    "phone": ["phone number", "mobile number", "contact number", "telephone"],
    "linkedin": ["LinkedIn profile", "LinkedIn URL", "professional networking profile", "LinkedIn profile link"],
    "college": ["college name", "university name", "educational institution", "institution currently enrolled in", "name of school or university"],
    "stream": ["academic stream", "branch of study", "degree specialization", "major", "field of study", "academic discipline"],
    "education": ["educational qualification", "highest qualification", "current degree", "education background"],
    "degree": ["degree", "course", "qualification", "program of study"],
    "graduation_year": ["graduation year", "expected year of graduation", "year of completion", "passing year"],
    "skills": ["technical skills", "programming languages", "technologies known", "skills and tools"],
    "projects": ["academic projects", "personal projects", "project experience"],
    "experience": ["work experience", "professional experience", "employment history", "internship experience"],
    "positions_of_responsibility": ["positions of responsibility", "leadership roles", "student responsibilities", "extracurricular leadership"]
}


@lru_cache(maxsize=1)
def get_model():
    return TextEmbedding(
        model_name="sentence-transformers/all-MiniLM-L6-v2"
    )


@lru_cache(maxsize=1)
def get_field_embeddings():
    model = get_model()

    return {
        field: list(model.embed(descriptions))
        for field, descriptions in field_descriptions.items()
    }


def cosine_similarity(vector_a, vector_b):
    dot_product = sum(a * b for a, b in zip(vector_a, vector_b))

    norm_a = math.sqrt(sum(a * a for a in vector_a))
    norm_b = math.sqrt(sum(b * b for b in vector_b))

    if norm_a == 0 or norm_b == 0:
        return 0.0

    return dot_product / (norm_a * norm_b)


def semantic_match(label, threshold=0.45):
    if not label or not label.strip():
        return None

    model = get_model()
    label_embedding = list(model.embed([label.strip()]))[0]

    field_embeddings = get_field_embeddings()

    best_field = None
    best_score = 0.0

    for field, embeddings in field_embeddings.items():
        score = max(
            cosine_similarity(label_embedding, embedding)
            for embedding in embeddings
        )

        if score > best_score:
            best_score = score
            best_field = field

    if best_score >= threshold:
        return {
            "matched_profile_field": best_field,
            "confidence": round(best_score, 4)
        }

    return None
