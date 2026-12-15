# FormPilotAI

**Smart Resume-Based Application Form Filling Assistant**

FormPilotAI is a browser extension-based application designed to simplify internship and placement applications by automatically detecting form fields and filling them using information extracted from a student's resume and saved profile.

Users can review the filled information and manually submit their applications.

## Features

- **Resume Upload:** Upload a PDF resume and extract relevant information.
- **Profile Management:** Save, retrieve, and update student profile details.
- **Smart Field Matching:** Match application form labels with profile fields using direct, keyword, and semantic matching.
- **Semantic Matching:** Uses Sentence Transformers (`all-MiniLM-L6-v2`) to identify fields with different wording.
- **Automatic Form Filling:** Fill detected application fields using saved profile information.
- **Confidence Display:** Display matching methods and confidence scores.
- **Missing Information Detection:** Identify fields that have no matching profile information.
- **Application Tracker:** Add, edit, delete, and track applications using Applied, Pending, and Completed statuses.
- **Automatic Application Date:** Set the current date when adding an application.

## Technology Stack

**Frontend**
- HTML
- CSS
- JavaScript

**Backend**
- Python
- FastAPI
- Uvicorn
- SQLite

**Machine Learning**
- Sentence Transformers
- all-MiniLM-L6-v2
- Cosine Similarity

**Browser Extension**
- Chrome Extension Manifest V3
- JavaScript

## Project Structure

```text
FormPilotAI/
│
├── backend/
│   ├── main.py
│   ├── database.py
│   ├── semantic_matcher.py
│   └── formpilot.db
│
├── extension/
│   ├── manifest.json
│   ├── background.js
│   ├── content.js
│   └── test-form.html
│
├── frontend/
│   ├── index.html
│   ├── script.js
│   └── style.css
│
├── venv/
├── requirements.txt
├── .gitignore
└── README.md
```

## Installation and Setup

### 1. Clone the Repository

```bash
git clone <repository-url>
cd FormPilotAI
```

### 2. Create a Virtual Environment

```bash
python -m venv venv
```

### 3. Activate the Virtual Environment

Windows PowerShell:

```powershell
.\venv\Scripts\Activate.ps1
```

### 4. Install Dependencies

```bash
pip install -r requirements.txt
```

### 5. Start the Backend

Navigate to the backend folder:

```bash
cd backend
```

Start the FastAPI server:

```bash
uvicorn main:app --reload
```

Backend URL:

```text
http://127.0.0.1:8000
```

API documentation:

```text
http://127.0.0.1:8000/docs
```

### 6. Open the Frontend

Open `frontend/index.html` in your browser.

### 7. Load the Chrome Extension

1. Open `chrome://extensions/`.
2. Enable Developer Mode.
3. Click **Load unpacked**.
4. Select the `extension` folder.
5. Ensure FormPilotAI is enabled.

## How It Works

1. Upload a resume PDF through the frontend.
2. Extract relevant student information.
3. Retrieve previously saved profile information to fill missing details.
4. Detect application form fields through the browser extension.
5. Match field labels with saved profile information.
6. Display matching results and missing information.
7. Autofill the available fields.
8. Review the filled information and manually submit the application.
9. Track application progress through the Application Tracker.

## Testing

The application was tested using:
- Internshala
- AICTE National Internship Portal
- Unstop

Some website-specific limitations remain, including unsupported dropdown autofill on AICTE and the floating button not appearing on Unstop.

## Important Notes

- FormPilotAI does not automatically submit applications.
- Users remain in control and must review and submit forms themselves.
- The backend currently runs locally on the user's computer.
- The project uses a local SQLite database.

## Future Scope

- Improve compatibility with different application websites.
- Expand support for complex form elements and dropdowns.
- Improve resume information extraction and field matching.
- Enhance application tracking capabilities.

---

**FormPilotAI – Making internship and placement applications easier.**