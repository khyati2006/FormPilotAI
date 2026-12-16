
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const loginBtn = document.getElementById("loginBtn");
const logoutBtn = document.getElementById("logoutBtn");
const loginSection = document.getElementById("loginSection");
const profileSection = document.getElementById("profileSection");
const message = document.getElementById("message");

function showMessage(text, color = "red") {
    message.textContent = text;
    message.style.color = color;
}

function updateUI(isLoggedIn) {
    loginSection.hidden = isLoggedIn;
    profileSection.hidden = !isLoggedIn;
}

chrome.storage.local.get("formpilot_token").then(({ formpilot_token }) => {
    updateUI(Boolean(formpilot_token));
});

loginBtn.addEventListener("click", () => {
    const email = emailInput.value.trim().toLowerCase();
    const password = passwordInput.value;

    if (!email || !password) {
        showMessage("Enter your email and password.");
        return;
    }

    loginBtn.disabled = true;
    loginBtn.textContent = "Logging in...";

    chrome.runtime.sendMessage(
        {
            type: "LOGIN",
            email,
            password
        },
        response => {
            loginBtn.disabled = false;
            loginBtn.textContent = "Login";

            if (chrome.runtime.lastError) {
                showMessage(chrome.runtime.lastError.message);
                return;
            }

            if (!response?.success) {
                showMessage(response?.error || "Login failed.");
                return;
            }

            passwordInput.value = "";
            updateUI(true);
            showMessage("Login successful!", "green");
        }
    );
});

logoutBtn.addEventListener("click", () => {
    chrome.runtime.sendMessage({ type: "LOGOUT" }, response => {
        if (chrome.runtime.lastError || !response?.success) {
            showMessage("Logout failed.");
            return;
        }

        updateUI(false);
        emailInput.value = "";
        passwordInput.value = "";
        showMessage("Logged out successfully.", "green");
    });
});
