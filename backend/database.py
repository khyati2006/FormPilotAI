
import sqlite3
from pathlib import Path

DATABASE_PATH = Path(__file__).resolve().parent / "formpilot.db"


def get_connection():
    connection = sqlite3.connect(DATABASE_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def create_table():
    connection = get_connection()

    connection.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT NOT NULL UNIQUE COLLATE NOCASE,
            password_hash TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    connection.execute("""
        CREATE TABLE IF NOT EXISTS profiles (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER REFERENCES users(id),
            name TEXT,
            first_name TEXT,
            last_name TEXT,
            email TEXT,
            phone TEXT,
            linkedin TEXT,
            current_city TEXT,
            state TEXT DEFAULT '',
            country TEXT DEFAULT '',
            education TEXT,
            college TEXT,
            stream TEXT,
            skills TEXT,
            projects TEXT,
            experience TEXT,
            positions_of_responsibility TEXT,
            graduation_year TEXT,
            gender TEXT DEFAULT '',
            user_type TEXT DEFAULT '',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    profile_columns = {
        row["name"]
        for row in connection.execute("PRAGMA table_info(profiles)").fetchall()
    }

    new_profile_columns = {
        "user_id": "INTEGER REFERENCES users(id)",
        "first_name": "TEXT",
        "last_name": "TEXT",
        "linkedin": "TEXT",
        "current_city": "TEXT",
        "state": "TEXT DEFAULT ''",
        "country": "TEXT DEFAULT ''",
        "college": "TEXT",
        "stream": "TEXT",
        "graduation_year": "TEXT",
        "positions_of_responsibility": "TEXT",
        "gender": "TEXT DEFAULT ''",
        "user_type": "TEXT DEFAULT ''"
    }

    for column, data_type in new_profile_columns.items():
        if column not in profile_columns:
            connection.execute(
                f"ALTER TABLE profiles ADD COLUMN {column} {data_type}"
            )

    connection.execute("""
        CREATE TABLE IF NOT EXISTS applications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER REFERENCES users(id),
            company_name TEXT NOT NULL,
            job_role TEXT NOT NULL,
            application_link TEXT,
            status TEXT DEFAULT 'Pending'
                CHECK(status IN ('Applied', 'Pending', 'Completed')),
            applied_date TEXT,
            notes TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    application_columns = {
        row["name"]
        for row in connection.execute("PRAGMA table_info(applications)").fetchall()
    }

    if "user_id" not in application_columns:
        connection.execute(
            "ALTER TABLE applications ADD COLUMN user_id INTEGER REFERENCES users(id)"
        )

    connection.execute(
        "CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON profiles(user_id)"
    )
    connection.execute(
        "CREATE INDEX IF NOT EXISTS idx_applications_user_id ON applications(user_id)"
    )

    connection.commit()
    connection.close()


create_table()
