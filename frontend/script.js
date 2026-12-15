
const API_URL = "https://formpilotai-backend.onrender.com";

// ---------------- AUTHENTICATION ----------------

const authSection = document.getElementById("auth-section");
const authForm = document.getElementById("authForm");
const authHeading = document.getElementById("authHeading");
const authDescription = document.getElementById("authDescription");
const authEmail = document.getElementById("authEmail");
const authPassword = document.getElementById("authPassword");
const authSubmitBtn = document.getElementById("authSubmitBtn");
const authMessage = document.getElementById("authMessage");
const authToggleBtn = document.getElementById("authToggleBtn");
const authToggleText = document.getElementById("authToggleText");
const logoutBtn = document.getElementById("logoutBtn");
const appContent = document.getElementById("app-content");

let isSignupMode = false;
let editableProfile = {};
let currentProfileId = null;
let editingApplicationId = null;

function getToken() {
    return localStorage.getItem("formpilot_token");
}

function showAuthMessage(message, color = "red") {
    authMessage.textContent = message;
    authMessage.style.color = color;
}

async function authenticatedFetch(url, options = {}) {
    const headers = {
        ...(options.headers || {}),
        Authorization: `Bearer ${getToken()}`
    };

    return fetch(url, { ...options, headers });
}

function setAuthenticated(isAuthenticated) {
    authSection.hidden = isAuthenticated;
    appContent.hidden = !isAuthenticated;
    logoutBtn.hidden = !isAuthenticated;

    if (isAuthenticated) {
        loadExistingProfileId();
        loadApplications();
    }
}

authToggleBtn.type = "button";
logoutBtn.type = "button";

authToggleBtn.addEventListener("click", () => {
    isSignupMode = !isSignupMode;

    authHeading.textContent = isSignupMode
        ? "Create Your Account"
        : "Welcome to FormPilotAI";

    authDescription.textContent = isSignupMode
        ? "Sign up to create your personal profile."
        : "Log in to access your profile and applications.";

    authSubmitBtn.textContent = isSignupMode ? "Sign Up" : "Login";

    authToggleText.textContent = isSignupMode
        ? "Already have an account?"
        : "Don't have an account?";

    authToggleBtn.textContent = isSignupMode ? "Login" : "Sign Up";

    authPassword.value = "";
    showAuthMessage("");
});

authForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const email = authEmail.value.trim().toLowerCase();
    const password = authPassword.value;

    if (isSignupMode && password.length < 8) {
        showAuthMessage("Password must contain at least 8 characters.");
        return;
    }

    authSubmitBtn.disabled = true;
    authSubmitBtn.textContent = "Please wait...";
    showAuthMessage("");

    try {
        const endpoint = isSignupMode ? "/signup" : "/login";

        const response = await fetch(`${API_URL}${endpoint}`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ email, password })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || "Authentication failed.");
        }

        localStorage.setItem("formpilot_token", data.access_token);

        authPassword.value = "";
        setAuthenticated(true);

    } catch (error) {
        showAuthMessage(error.message);
    } finally {
        authSubmitBtn.disabled = false;
        authSubmitBtn.textContent = isSignupMode ? "Sign Up" : "Login";
    }
});

logoutBtn.addEventListener("click", () => {
    localStorage.removeItem("formpilot_token");

    currentProfileId = null;
    editingApplicationId = null;
    editableProfile = {};

    authForm.reset();
    showAuthMessage("You have been logged out.", "green");

    setAuthenticated(false);
});


// ---------------- PROFILE FEATURES ----------------

const uploadBtn = document.getElementById("uploadBtn");
const resumeInput = document.getElementById("resume");
const resultDiv = document.getElementById("result");

uploadBtn.type = "button";

const profileFields = [
    { key: "name", label: "Full Name" },
    { key: "first_name", label: "First Name" },
    { key: "last_name", label: "Last Name" },
    { key: "email", label: "Email Address" },
    { key: "phone", label: "Phone Number" },
    { key: "linkedin", label: "LinkedIn URL" },
    { key: "current_city", label: "Current City" },
    { key: "state", label: "State" },
    { key: "country", label: "Country" },
    { key: "education", label: "Education Details" },
    { key: "college", label: "College / University" },
    { key: "stream", label: "Degree / Stream / Branch" },
    { key: "graduation_year", label: "Expected Graduation Year" },
    { key: "skills", label: "Skills" },
    { key: "projects", label: "Projects" },
    { key: "experience", label: "Work Experience" },
    { key: "positions_of_responsibility", label: "Positions of Responsibility" },
    { key: "gender", label: "Gender" },
    { key: "user_type", label: "User Type" }
];

async function loadExistingProfileId() {
    try {
        const response = await authenticatedFetch(`${API_URL}/profiles`);

        if (!response.ok) {
            throw new Error("Could not retrieve existing profile.");
        }

        const profiles = await response.json();

        currentProfileId = profiles.length > 0
            ? profiles[0].id
            : null;

    } catch (error) {
        console.error("Profile ID retrieval failed:", error);
    }
}


// ---------------- RESUME UPLOAD ----------------

uploadBtn.addEventListener("click", async (event) => {
    event.preventDefault();

    const file = resumeInput.files[0];

    if (!file) {
        alert("Please select a resume first.");
        return;
    }

    uploadBtn.disabled = true;
    uploadBtn.textContent = "Uploading...";

    try {
        const formData = new FormData();
        formData.append("file", file);

        const response = await authenticatedFetch(
            `${API_URL}/upload-resume`,
            {
                method: "POST",
                body: formData
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || "Resume upload failed.");
        }

        const savedResponse = await authenticatedFetch(`${API_URL}/profiles`);

        if (!savedResponse.ok) {
            throw new Error("Could not retrieve your saved profile.");
        }

        const profiles = await savedResponse.json();

        const existingProfile =
            profiles.find(profile =>
                String(profile.id) === String(currentProfileId)
            ) || profiles[0] || null;

        if (existingProfile) {
            currentProfileId = existingProfile.id;
        }

        editableProfile = {};

        profileFields.forEach(field => {
            const extractedValue = data[field.key];

            const hasExtractedValue =
                extractedValue !== null &&
                extractedValue !== undefined &&
                String(extractedValue).trim() !== "";

            editableProfile[field.key] = hasExtractedValue
                ? extractedValue
                : (existingProfile?.[field.key] ?? "");
        });

        displayEditableProfile();

    } catch (error) {
        console.error("Resume upload failed:", error);
        alert("Upload failed: " + error.message);

    } finally {
        uploadBtn.disabled = false;
        uploadBtn.textContent = "Upload & Continue";
    }
});


// ---------------- DISPLAY EDITABLE PROFILE ----------------

function displayEditableProfile() {
    resultDiv.replaceChildren();

    const heading = document.createElement("h2");
    heading.textContent = "Review Your Profile";
    resultDiv.appendChild(heading);

    const description = document.createElement("p");
    description.textContent =
        "Review your extracted information and make any necessary corrections.";
    resultDiv.appendChild(description);

    profileFields.forEach(field => {
        const container = document.createElement("div");

        const label = document.createElement("label");
        label.textContent = field.label;
        label.htmlFor = field.key;

        const textarea = document.createElement("textarea");
        textarea.id = field.key;
        textarea.value = editableProfile[field.key] || "";

        textarea.rows = [
            "name", "first_name", "last_name",
            "email", "phone", "linkedin",
            "current_city", "state", "country",
            "college", "stream", "graduation_year",
            "gender", "user_type"
        ].includes(field.key) ? 1 : 4;

        textarea.style.width = "100%";
        textarea.style.marginBottom = "15px";

        container.appendChild(label);
        container.appendChild(textarea);
        resultDiv.appendChild(container);
    });

    const saveButton = document.createElement("button");
    saveButton.id = "saveProfileBtn";
    saveButton.type = "button";
    saveButton.textContent = "Save Profile Changes";

    saveButton.addEventListener("click", saveProfile);

    resultDiv.appendChild(saveButton);
    resultDiv.hidden = false;
});


// ---------------- SAVE PROFILE ----------------

async function saveProfile(event) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }

    const savedScrollPosition = window.scrollY;
    const saveButton = document.getElementById("saveProfileBtn");

    if (!saveButton) return;

    profileFields.forEach(field => {
        const input = document.getElementById(field.key);

        if (input) {
            editableProfile[field.key] = input.value.trim();
        }
    });

    if (editableProfile.first_name || editableProfile.last_name) {
        editableProfile.name = [
            editableProfile.first_name,
            editableProfile.last_name
        ].filter(Boolean).join(" ");
    }

    const isUpdating = currentProfileId !== null;

    const url = isUpdating
        ? `${API_URL}/profiles/${currentProfileId}`
        : `${API_URL}/save-profile`;

    const method = isUpdating ? "PUT" : "POST";

    try {
        saveButton.disabled = true;
        saveButton.textContent = "Saving...";

        const response = await authenticatedFetch(url, {
            method,
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(editableProfile)
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || "Unable to save profile.");
        }

        if (!isUpdating) {
            await loadExistingProfileId();
        }

        let message = document.getElementById("saveMessage");

        if (!message) {
            message = document.createElement("p");
            message.id = "saveMessage";
            resultDiv.appendChild(message);
        }

        message.textContent =
            data.message || "Profile saved successfully!";

        message.style.color = "green";
        resultDiv.hidden = false;

        requestAnimationFrame(() => {
            window.scrollTo(0, savedScrollPosition);
        });

    } catch (error) {
        console.error("Profile saving failed:", error);
        alert("Profile saving failed: " + error.message);

    } finally {
        saveButton.disabled = false;
        saveButton.textContent = "Save Profile Changes";
    }
}


// ---------------- APPLICATION TRACKER ----------------

const applicationForm = document.getElementById("applicationForm");
const applicationsContainer = document.getElementById("applicationsContainer");
const trackerMessage = document.getElementById("trackerMessage");

const companyNameInput = document.getElementById("companyName");
const jobRoleInput = document.getElementById("jobRole");
const applicationLinkInput = document.getElementById("applicationLink");
const applicationStatusInput = document.getElementById("applicationStatus");
const appliedDateInput = document.getElementById("appliedDate");
const applicationNotesInput = document.getElementById("applicationNotes");

const formHeading = document.getElementById("formHeading");
const saveApplicationBtn = document.getElementById("saveApplicationBtn");
const cancelEditBtn = document.getElementById("cancelEditBtn");

saveApplicationBtn.type = "submit";
cancelEditBtn.type = "button";

function getTodayDate() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

async function loadApplications() {
    applicationsContainer.textContent = "Loading applications...";

    try {
        const response = await authenticatedFetch(`${API_URL}/applications`);

        if (!response.ok) {
            throw new Error("Unable to retrieve applications.");
        }

        const applications = await response.json();

        displayApplications(applications);
        updateStatistics(applications);

    } catch (error) {
        applicationsContainer.textContent =
            "Could not load applications. Please check whether the backend is running.";

        console.error("Application loading failed:", error);
    }
}

function displayApplications(applications) {
    applicationsContainer.replaceChildren();

    if (applications.length === 0) {
        const emptyMessage = document.createElement("p");
        emptyMessage.className = "empty-message";
        emptyMessage.textContent =
            "No applications added yet. Add your first application using the form.";

        applicationsContainer.appendChild(emptyMessage);
        return;
    }

    applications.forEach(application => {
        const card = document.createElement("div");
        card.className = "application-card";

        const company = document.createElement("h4");
        company.textContent = application.company_name;

        const role = document.createElement("p");
        role.className = "job-role";
        role.textContent = application.job_role;

        const status = document.createElement("span");
        status.className = `status status-${application.status.toLowerCase()}`;
        status.textContent = application.status;

        const details = document.createElement("div");
        details.className = "application-details";

        const date = document.createElement("p");
        date.textContent =
            `Application Date: ${application.applied_date || "Not specified"}`;

        const notes = document.createElement("p");
        notes.textContent = `Notes: ${application.notes || "None"}`;

        details.appendChild(date);
        details.appendChild(notes);

        if (application.application_link) {
            const linkParagraph = document.createElement("p");
            const link = document.createElement("a");

            link.textContent = "View Application";
            link.href = application.application_link;
            link.target = "_blank";
            link.rel = "noopener noreferrer";

            try {
                const parsedLink = new URL(application.application_link);

                if (["http:", "https:"].includes(parsedLink.protocol)) {
                    linkParagraph.appendChild(link);
                } else {
                    linkParagraph.textContent = "Application link unavailable";
                }
            } catch {
                linkParagraph.textContent = "Application link unavailable";
            }

            details.appendChild(linkParagraph);
        }

        const actions = document.createElement("div");
        actions.className = "application-actions";

        const editButton = document.createElement("button");
        editButton.type = "button";
        editButton.textContent = "Edit";
        editButton.addEventListener("click", () => editApplication(application));

        const deleteButton = document.createElement("button");
        deleteButton.type = "button";
        deleteButton.textContent = "Delete";
        deleteButton.className = "delete-btn";
        deleteButton.addEventListener("click", () => deleteApplication(application.id));

        actions.appendChild(editButton);
        actions.appendChild(deleteButton);

        card.appendChild(company);
        card.appendChild(role);
        card.appendChild(status);
        card.appendChild(details);
        card.appendChild(actions);

        applicationsContainer.appendChild(card);
    });
}

function updateStatistics(applications) {
    document.getElementById("totalCount").textContent = applications.length;

    document.getElementById("appliedCount").textContent =
        applications.filter(app => app.status === "Applied").length;

    document.getElementById("pendingCount").textContent =
        applications.filter(app => app.status === "Pending").length;

    document.getElementById("completedCount").textContent =
        applications.filter(app => app.status === "Completed").length;
}


// ---------------- ADD OR UPDATE APPLICATION ----------------

applicationForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const applicationData = {
        company_name: companyNameInput.value.trim(),
        job_role: jobRoleInput.value.trim(),
        application_link: applicationLinkInput.value.trim() || null,
        status: applicationStatusInput.value,
        applied_date: appliedDateInput.value || null,
        notes: applicationNotesInput.value.trim() || null
    };

    const isUpdating = editingApplicationId !== null;

    const url = isUpdating
        ? `${API_URL}/applications/${editingApplicationId}`
        : `${API_URL}/applications`;

    const method = isUpdating ? "PUT" : "POST";

    try {
        const response = await authenticatedFetch(url, {
            method,
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(applicationData)
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || "Unable to save application.");
        }

        showTrackerMessage(
            data.message || "Application saved successfully!",
            "green"
        );

        resetApplicationForm();
        await loadApplications();

    } catch (error) {
        showTrackerMessage(error.message, "red");
    }
});

function editApplication(application) {
    editingApplicationId = application.id;

    companyNameInput.value = application.company_name || "";
    jobRoleInput.value = application.job_role || "";
    applicationLinkInput.value = application.application_link || "";
    applicationStatusInput.value = application.status || "Pending";
    appliedDateInput.value = application.applied_date || "";
    applicationNotesInput.value = application.notes || "";

    formHeading.textContent = "Update Application";
    saveApplicationBtn.textContent = "Update Application";
    cancelEditBtn.hidden = false;

    trackerMessage.textContent = "";

    document.getElementById("tracker-section").scrollIntoView({
        behavior: "smooth"
    });
}

async function deleteApplication(applicationId) {
    const confirmed = confirm("Are you sure you want to delete this application?");

    if (!confirmed) return;

    try {
        const response = await authenticatedFetch(
            `${API_URL}/applications/${applicationId}`,
            { method: "DELETE" }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || "Unable to delete application.");
        }

        showTrackerMessage(
            data.message || "Application deleted successfully!",
            "green"
        );

        if (editingApplicationId === applicationId) {
            resetApplicationForm();
        }

        await loadApplications();

    } catch (error) {
        showTrackerMessage(error.message, "red");
    }
}

function resetApplicationForm() {
    applicationForm.reset();

    editingApplicationId = null;

    appliedDateInput.value = getTodayDate();

    formHeading.textContent = "Add New Application";
    saveApplicationBtn.textContent = "Save Application";
    cancelEditBtn.hidden = true;
}

function showTrackerMessage(message, color) {
    trackerMessage.textContent = message;
    trackerMessage.style.color = color;
}

cancelEditBtn.addEventListener("click", () => {
    resetApplicationForm();
    trackerMessage.textContent = "";
});

document.getElementById("refreshApplicationsBtn")
    .addEventListener("click", loadApplications);


// ---------------- INITIALIZE ----------------

resetApplicationForm();

if (getToken()) {
    setAuthenticated(true);
} else {
    setAuthenticated(false);
}
