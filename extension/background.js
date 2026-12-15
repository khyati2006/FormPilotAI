
const API_URL = "https://formpilotai-p6wj.onrender.com";

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

    // LOGIN
    if (message?.type === "LOGIN") {
        fetch(`${API_URL}/login`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email: message.email,
                password: message.password
            })
        })
            .then(async response => {
                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.detail || "Login failed.");
                }

                await chrome.storage.local.set({
                    formpilot_token: data.access_token
                });

                sendResponse({ success: true });
            })
            .catch(error => {
                sendResponse({
                    success: false,
                    error: error.message
                });
            });

        return true;
    }

    // GET SAVED PROFILE
    if (message?.type === "GET_PROFILE") {
        chrome.storage.local.get("formpilot_token")
            .then(({ formpilot_token }) => {
                if (!formpilot_token) {
                    throw new Error("Please log in to FormPilotAI first.");
                }

                return fetch(`${API_URL}/profiles`, {
                    headers: {
                        Authorization: `Bearer ${formpilot_token}`
                    }
                });
            })
            .then(async response => {
                if (!response.ok) {
                    throw new Error(`Profile request failed (HTTP ${response.status}).`);
                }

                return response.json();
            })
            .then(data => sendResponse({ success: true, data }))
            .catch(error => {
                sendResponse({
                    success: false,
                    error: error.message
                });
            });

        return true;
    }

    // FIELD MATCHING
    if (message?.type === "MATCH_FIELD") {
        fetch(`${API_URL}/match-field`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                label: message.label
            })
        })
            .then(async response => {
                if (!response.ok) {
                    throw new Error(`Matching request failed (HTTP ${response.status}).`);
                }

                return response.json();
            })
            .then(data => sendResponse({ success: true, data }))
            .catch(error => {
                sendResponse({
                    success: false,
                    error: error.message
                });
            });

        return true;
    }

    // LOGOUT
    if (message?.type === "LOGOUT") {
        chrome.storage.local.remove("formpilot_token")
            .then(() => sendResponse({ success: true }))
            .catch(error => sendResponse({
                success: false,
                error: error.message
            }));

        return true;
    }

    return false;
});
