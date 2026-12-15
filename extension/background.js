const API_URL = "https://formpilotai-p6wj.onrender.com";

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message?.type === "GET_PROFILE") {
        fetch(`${API_URL}/profiles`)
            .then(async response => {
                if (!response.ok) {
                    throw new Error(`Profile request failed (HTTP ${response.status}).`);
                }
                return response.json();
            })
            .then(data => sendResponse({ success: true, data }))
            .catch(error => {
                console.error("FormPilotAI background: Profile request failed:", error);
                sendResponse({ success: false, error: error.message });
            });

        return true;
    }

    if (message?.type === "MATCH_FIELD") {
        fetch(`${API_URL}/match-field`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ label: message.label })
        })
            .then(async response => {
                if (!response.ok) {
                    throw new Error(`Semantic matching request failed (HTTP ${response.status}).`);
                }
                return response.json();
            })
            .then(data => sendResponse({ success: true, data }))
            .catch(error => {
                console.error("FormPilotAI background: Semantic matching failed:", error);
                sendResponse({ success: false, error: error.message });
            });

        return true;
    }

    return false;
});