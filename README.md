# FormPilotAI 🚀
### Smart Resume-Based Application Form Filling Assistant

FormPilotAI is an AI-powered application designed to simplify internship and placement applications. It extracts information from students' resumes, intelligently matches application form fields, and automatically fills them using their saved profiles.

The project combines AI-based field matching, resume parsing, secure user authentication, and a Chrome browser extension to reduce repetitive manual data entry.

## 🌐 Try FormPilotAI

**Live Website:** https://formpilotai-frontend.onrender.com

**GitHub Repository:** https://github.com/khyati2006/FormPilotAI

Create an account, upload your resume, save your profile, and start using FormPilotAI.

## ✨ Features

- **User Authentication:** Secure registration and login using JWT authentication and password hashing.
- **Multi-Account Support:** Individual accounts with separate profiles and user-specific data.
- **Resume Parsing:** Upload PDF resumes and automatically extract relevant information.
- **Profile Management:** Save, retrieve, and update personal and academic information.
- **Intelligent Field Matching:** Match application form questions using direct, keyword-based, and semantic matching.
- **Semantic Matching:** Uses Sentence Transformers (`all-MiniLM-L6-v2`) and cosine similarity to identify fields with different wording.
- **Automatic Form Filling:** Fill detected application fields using saved profile information.
- **Confidence Display:** View matching methods and confidence scores.
- **Missing Information Detection:** Identify fields for which no matching profile information is available.
- **Application Tracker:** Add, edit, delete, and track applications using Applied, Pending, and Completed statuses.

## 🛠️ Technology Stack

| Component | Technologies |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | Python, FastAPI, Uvicorn |
| Database | SQLite |
| Authentication | JWT, Argon2 password hashing |
| Machine Learning | Sentence Transformers, all-MiniLM-L6-v2 |
| Matching | Cosine Similarity |
| Browser Extension | JavaScript, Chrome Extension Manifest V3 |
| Deployment | Render |
| Version Control | Git, GitHub |

## 📂 Project Structure

```text
FormPilotAI/
│
├── backend/
│   ├── main.py
│   ├── database.py
│   └── semantic_matcher.py
│
├── frontend/
│   ├── index.html
│   ├── script.js
│   └── style.css
│
├── extension/
│   ├── manifest.json
│   ├── background.js
│   ├── content.js
│   ├── popup.html
│   └── popup.js
│
├── requirements.txt
├── .gitignore
└── README.md
```

## 🚀 How to Use FormPilotAI

### 1. Create an Account
Visit the live website and register using your email and password.

### 2. Upload Your Resume
Upload your resume in PDF format.

### 3. Create Your Profile
Review the extracted information and save your profile.

### 4. Install the Chrome Extension
1. Visit the [FormPilotAI GitHub repository](https://github.com/khyati2006/FormPilotAI).
2. Click **Code → Download ZIP**.
3. Extract the downloaded ZIP file.
4. Open `chrome://extensions/` in Google Chrome.
5. Enable **Developer Mode**.
6. Click **Load unpacked**.
7. Select the `extension` folder from the extracted project.

### 5. Log In to the Extension
Open the FormPilotAI extension and log in using your account credentials.

### 6. Fill Application Forms
Visit a supported internship or placement application website. The extension detects form fields, matches them with your saved profile, and fills the available information.

### 7. Review and Submit
Review the automatically filled information and manually submit your application.

## ⚙️ How It Works

1. User registers or logs in.
2. Resume is uploaded and parsed.
3. Extracted information is saved in an individual user profile.
4. Browser extension detects application form fields.
5. Field matching identifies corresponding profile information.
6. Matching results and missing information are displayed.
7. Available fields are automatically filled.
8. User reviews and manually submits the application.
9. Applications can be monitored through the Application Tracker.

## 🧪 Testing

FormPilotAI has been tested with:
- Internshala
- AICTE National Internship Portal
- Unstop
- Custom test application forms

User authentication, independent profiles, resume uploads, profile persistence, field matching, and automatic form filling have also been tested.

Website-specific compatibility may vary depending on the structure and type of application forms.

## 🔐 Important Notes

- FormPilotAI does not automatically submit applications.
- Users remain in control of reviewing and submitting their applications.
- Each registered user has an independent profile.
- The Chrome extension requires a separate login.
- Resume information is processed by the deployed backend.

## 🔮 Future Scope

- Expand compatibility with more application websites.
- Improve support for complex form elements and dropdowns.
- Enhance resume parsing and semantic field matching.
- Introduce additional application tracking features.

---

**FormPilotAI – Making internship and placement applications easier.**
## Download Chrome Extension

[Download FormPilotAI Chrome Extension v1.0.0](https://github.com/khyati2006/FormPilotAI/releases/tag/v1.0.0)

### Installation
1. Download the ZIP file from the release page.
2. Extract the ZIP file.
3. Open Chrome and visit chrome://extensions.
4. Enable **Developer mode**.
5. Click **Load unpacked**.
6. Select the extracted extension folder.

