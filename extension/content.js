
const API_URL = "http://127.0.0.1:8000";
const CONFIDENCE_THRESHOLD = 0.60;

let savedProfile = null;
let detectedFields = [];

const fieldAliases = {
    first_name: ["first name", "given name", "forename"],
    last_name: ["last name", "surname", "family name"],
    linkedin: ["linkedin profile link", "linkedin url", "linkedin profile", "linkedin"],
    college: ["college name", "college", "university name", "university", "institution", "school name"],
    stream: ["field of study", "area of study", "academic stream", "stream", "branch", "specialization", "specialisation", "major", "discipline"],

    current_city: [
        "current city",
        "city of residence",
        "present city",
        "city district",
        "city or district",
        "city / district",
        "district name",
        "district",
        "city",
        "current location",
        "place of residence"
    ],

    state: ["state", "state of residence", "current state", "province"],
    country: ["country", "country of residence", "current country"],
    gender: ["gender", "sex"],
    name: ["full name", "candidate name", "applicant name", "your name", "name"],
    email: ["email address", "contact email", "personal email", "e-mail", "email"],
    phone: ["phone number", "mobile number", "contact number", "telephone", "phone"],
    graduation_year: ["expected graduation year", "graduation year", "year of graduation", "passing year", "completion year"],
    skills: ["technical skills", "programming skills", "key skills", "technologies", "languages you know", "languages known", "programming languages", "skills"],
    degree: ["education level", "degree", "qualification", "course"]
};

const keywordRules = {
    first_name: ["first name", "given name"],
    last_name: ["last name", "family name"],
    linkedin: ["linkedin profile", "linkedin link"],
    college: ["where are you studying", "educational institution", "college or university", "which institution", "name of your college"],
    stream: ["which branch", "your branch", "course specialization", "field of study"],

    current_city: [
        "current city",
        "current location",
        "where do you live",
        "which city",
        "city district",
        "city or district",
        "which district",
        "district name"
    ],

    state: ["which state", "state you live", "state of residence"],
    country: ["which country", "country you live", "country of residence"],
    gender: ["select your gender", "what is your gender"],
    name: ["call you", "your full name", "introduce yourself"],
    email: ["reach you online", "email id"],
    phone: ["contact number", "mobile number"],
    skills: ["tools you know", "technologies you work with", "languages you know"],
    graduation_year: ["when will you graduate", "year you graduate"],
    degree: ["what degree", "degree pursuing"]
};

function normalizeLabel(label) {
    return String(label || "").toLowerCase()
        .replace(/[^a-z0-9 ]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

function isMiddleNameLabel(label) {
    return /\bmiddle\s+name\b/.test(normalizeLabel(label));
}

function isVisible(element) {
    if (!element || !element.isConnected) return false;

    let current = element;

    while (current && current !== document.documentElement) {
        const style = window.getComputedStyle(current);

        if (
            style.display === "none" ||
            style.visibility === "hidden" ||
            style.visibility === "collapse" ||
            current.hidden ||
            current.getAttribute("aria-hidden") === "true"
        ) return false;

        current = current.parentElement;
    }

    return element.getClientRects().length > 0;
}

function matchField(label) {
    const normalizedLabel = normalizeLabel(label);

    if (
        isMiddleNameLabel(label) ||
        /salary|annual ctc|current ctc|expected ctc|last test|last exam|test cleared|exam cleared/.test(normalizedLabel)
    ) return null;

    // Check City / District before generic city matching.
    if (
        /\b(city district|city or district|district|district name|which district)\b/.test(normalizedLabel)
    ) {
        return { field: "current_city", method: "Direct match (V1)" };
    }

    const priorityFields = [
        "first_name", "last_name", "linkedin", "college",
        "stream", "current_city", "state", "country", "gender",
        "email", "phone", "graduation_year", "skills", "degree", "name"
    ];

    for (const field of priorityFields) {
        if (fieldAliases[field]?.some(alias => {
            const normalizedAlias = normalizeLabel(alias);

            return normalizedLabel === normalizedAlias ||
                normalizedLabel.includes(normalizedAlias);
        })) {
            return { field, method: "Direct match (V1)" };
        }
    }

    if (
        /\b(current city|current location|present city|city of residence|where do you live|which city)\b/.test(normalizedLabel)
    ) {
        return { field: "current_city", method: "Direct match (V1)" };
    }

    if (/\blanguages?\b/.test(normalizedLabel) && !/language proficiency|preferred language/.test(normalizedLabel)) {
        return { field: "skills", method: "Keyword match (V2)" };
    }

    for (const field of priorityFields) {
        if (keywordRules[field]?.some(keyword =>
            normalizedLabel.includes(normalizeLabel(keyword))
        )) {
            return { field, method: "Keyword match (V2)" };
        }
    }

    if (/^eg\s/.test(normalizedLabel)) {
        return { field: "college", method: "Keyword match (V2)" };
    }

    return null;
}

async function semanticMatch(label) {
    try {
        const normalized = normalizeLabel(label);

        if (
            isMiddleNameLabel(label) ||
            /salary|annual ctc|current ctc|expected ctc|last test|last exam|test cleared|exam cleared/.test(normalized)
        ) return null;

        const response = await chrome.runtime.sendMessage({
            type: "MATCH_FIELD",
            label
        });

        if (!response?.success) return null;

        const result = response.data;

        if (!result.matched_profile_field || result.matched_profile_field === "No match found") {
            return null;
        }

        return result;
    } catch (error) {
        console.error("FormPilotAI: Semantic matching failed:", error);
        return null;
    }
}

async function fetchSavedProfile() {
    try {
        const response = await chrome.runtime.sendMessage({
            type: "GET_PROFILE"
        });

        if (!response?.success) {
            throw new Error(response?.error || "Could not retrieve saved profile.");
        }

        const profile = response.data?.[0];

        if (!profile) return null;

        console.log("FormPilotAI: Latest saved profile retrieved successfully.");
        return profile;

    } catch (error) {
        console.error("FormPilotAI: Profile retrieval failed:", error);
        return null;
    }
}

function getFieldLabel(element) {
    const labels = [];

    if (element.labels?.length) {
        labels.push(...Array.from(element.labels).map(label => label.innerText));
    }

    const ariaLabel = element.getAttribute("aria-label");
    if (ariaLabel) labels.push(ariaLabel);

    const labelledBy = element.getAttribute("aria-labelledby");

    if (labelledBy) {
        labels.push(...labelledBy.split(/\s+/).map(id =>
            document.getElementById(id)?.innerText || ""
        ));
    }

    const validLabels = labels.map(text => text.trim()).filter(Boolean);

    if (validLabels.length) return validLabels.join(" ");

    let parent = element.parentElement;

    for (let i = 0; parent && i < 3; i++, parent = parent.parentElement) {
        const candidates = Array.from(parent.querySelectorAll("label, legend"))
            .filter(label => !label.contains(element) && isVisible(label));

        if (candidates.length === 1) return candidates[0].innerText.trim();
    }

    if (element.placeholder?.trim()) return element.placeholder.trim();

    return [element.name, element.id].filter(Boolean).join(" ");
}

function getChoiceContainer(element) {
    return element.closest("fieldset, [role='group'], [role='radiogroup']") ||
        element.parentElement;
}

function getChoiceGroupLabel(element, container) {
    const legend = container.querySelector("legend");
    if (legend?.innerText.trim()) return legend.innerText.trim();

    const labelledBy =
        container.getAttribute("aria-labelledby") ||
        element.getAttribute("aria-labelledby");

    if (labelledBy) {
        const text = labelledBy.split(/\s+/)
            .map(id => document.getElementById(id)?.innerText || "")
            .filter(Boolean).join(" ").trim();

        if (text) return text;
    }

    const ariaLabel = container.getAttribute("aria-label");
    if (ariaLabel?.trim()) return ariaLabel.trim();

    const label = container.querySelector("label");
    if (label?.innerText.trim()) return label.innerText.trim();

    return element.name || element.id || "";
}

function detectCustomChoiceGroups() {
    const groups = [];
    const seen = new Set();

    const labels = Array.from(document.querySelectorAll("label"))
        .filter(isVisible);

    for (const label of labels) {
        let ancestor = label.parentElement;

        for (let depth = 0; ancestor && depth < 4; depth++, ancestor = ancestor.parentElement) {
            const candidates = Array.from(ancestor.querySelectorAll("*"))
                .filter(parent => {
                    if (!isVisible(parent)) return false;

                    const children = Array.from(parent.children);

                    if (children.length < 2 || children.length > 20) return false;

                    return children.every(child => {
                        const text = child.innerText?.trim();

                        return (
                            text &&
                            text.length < 100 &&
                            !child.querySelector("input, textarea, select") &&
                            !child.querySelector("label")
                        );
                    });
                });

            if (!candidates.length) continue;

            const optionContainer = candidates
                .sort((a, b) => a.children.length - b.children.length)[0];

            if (!optionContainer || seen.has(optionContainer)) continue;

            const options = Array.from(optionContainer.children);

            if (options.some(option => option === label || option.contains(label))) continue;

            const labelText = label.innerText?.trim();
            if (!labelText || labelText.length > 200) continue;

            seen.add(optionContainer);

            groups.push({
                label: labelText,
                element: optionContainer,
                groupElements: options,
                type: "custom-choice"
            });

            break;
        }
    }

    return groups;
}

function getConfidenceValue(field) {
    const value = Number(field.confidence);

    if (!Number.isFinite(value)) return null;

    return value > 1 ? value / 100 : value;
}

function isLowConfidence(field) {
    const confidence = getConfidenceValue(field);

    return (
        field.matchMethod === "Semantic match (V3)" &&
        confidence !== null &&
        confidence < CONFIDENCE_THRESHOLD
    );
}

async function addDetectedField(label, type, element, groupElements = [element]) {
    if (!label?.trim() || isMiddleNameLabel(label)) return;

    const match = matchField(label);

    let matchedProfileField = match?.field || null;
    let matchMethod = match?.method || null;
    let confidence = null;

    if (!matchedProfileField) {
        const result = await semanticMatch(label);

        if (result) {
            matchedProfileField = result.matched_profile_field;
            confidence = result.confidence;
            matchMethod = "Semantic match (V3)";
        }
    }

    detectedFields.push({
        fieldNumber: detectedFields.length + 1,
        label,
        type,
        matchedProfileField,
        matchMethod,
        confidence,
        element,
        groupElements
    });
}

async function detectFormFields() {
    detectedFields = [];

    const elements = Array.from(
        document.querySelectorAll("input, textarea, select")
    ).filter(isVisible);

    const processedGroups = new Set();

    for (const element of elements) {
        const type = (element.type || "text").toLowerCase();

        if (["hidden", "submit", "button", "reset", "file", "password"].includes(type)) continue;

        if (type === "radio" || type === "checkbox") {
            const container = getChoiceContainer(element);
            const groupKey = element.name
                ? `${type}:${element.form?.id || ""}:${element.name}`
                : container;

            if (processedGroups.has(groupKey)) continue;
            processedGroups.add(groupKey);

            const groupElements = elements.filter(candidate =>
                candidate.type === type &&
                candidate.form === element.form &&
                (
                    element.name
                        ? candidate.name === element.name
                        : !candidate.name && getChoiceContainer(candidate) === container
                )
            );

            await addDetectedField(
                getChoiceGroupLabel(element, container),
                type,
                container,
                groupElements
            );
        } else {
            await addDetectedField(getFieldLabel(element), type, element);
        }
    }

    const customGroups = detectCustomChoiceGroups();

    for (const group of customGroups) {
        await addDetectedField(
            group.label,
            group.type,
            group.element,
            group.groupElements
        );
    }

    console.log("FormPilotAI - V1 + V2 + V3 Field Matching");

    console.table(detectedFields.map(field => ({
        fieldNumber: field.fieldNumber,
        label: field.label,
        type: field.type,
        matchedProfileField: field.matchedProfileField,
        matchMethod: field.matchMethod,
        confidence: field.confidence
    })));
}

function getProfileValue(field) {
    if (!savedProfile || !field) return "";

    if (field === "first_name") return savedProfile.first_name || "";
    if (field === "last_name") return savedProfile.last_name || "";
    if (field === "current_city") return savedProfile.current_city || "";
    if (field === "state") return savedProfile.state || "";
    if (field === "country") return savedProfile.country || "";
    if (field === "gender") return savedProfile.gender || "";

    if (field === "college") {
        if (savedProfile.college) return savedProfile.college;

        const education = savedProfile.education || "";
        const lines = education.split(/\r?\n/).map(line => line.trim()).filter(Boolean);

        return lines.find(line =>
            /university|college|institute|school|academy/i.test(line)
        ) || "";
    }

    if (field === "stream") return savedProfile.stream || "";
    if (field === "degree") return savedProfile.education || "";

    return savedProfile[field] || "";
}

function createPanel(id, position) {
    document.getElementById(id)?.remove();

    const panel = document.createElement("div");
    panel.id = id;

    const styles = {
        position: "fixed",
        width: "280px",
        maxWidth: "calc(100vw - 32px)",
        "max-height": "30vh",
        "overflow-y": "auto",
        padding: "12px",
        background: "#ffffff",
        color: "#222222",
        border: "2px solid #2563eb",
        "border-radius": "10px",
        "box-shadow": "0 4px 18px rgba(0,0,0,0.3)",
        "z-index": "2147483647",
        "font-family": "Arial, sans-serif",
        "font-size": "12px",
        "line-height": "1.35",
        "box-sizing": "border-box"
    };

    Object.entries({ ...styles, ...position }).forEach(([key, value]) => {
        panel.style.setProperty(key, value, "important");
    });

    (document.body || document.documentElement).appendChild(panel);
    return panel;
}

function displayMatchingResults() {
    const panel = createPanel(
        "formpilot-matching-panel",
        { bottom: "16px", left: "16px" }
    );

    const heading = document.createElement("h3");
    heading.textContent = "FormPilotAI - Field Matching Results";
    heading.style.cssText = "margin:0 0 8px;font-size:14px;";
    panel.appendChild(heading);

    detectedFields.forEach(field => {
        const item = document.createElement("div");
        item.style.cssText = "padding:6px 0;border-bottom:1px solid #eeeeee;";

        const label = document.createElement("strong");
        label.textContent = field.label;
        item.appendChild(label);

        const match = document.createElement("p");
        match.style.margin = "4px 0";
        match.textContent = field.matchedProfileField
            ? `Matched field: ${field.matchedProfileField}`
            : "No matching profile field found";
        match.style.color = field.matchedProfileField ? "#15803d" : "#dc2626";
        item.appendChild(match);

        const method = document.createElement("p");
        method.style.margin = "3px 0";
        method.textContent = field.matchMethod
            ? `Method: ${field.matchMethod}`
            : "Method: No match";
        item.appendChild(method);

        const confidence = document.createElement("p");
        confidence.style.margin = "3px 0";

        const value = getConfidenceValue(field);

        confidence.textContent =
            field.matchMethod === "Semantic match (V3)" && value !== null
                ? `Confidence: ${(value * 100).toFixed(2)}%`
                : field.matchedProfileField
                    ? "Confidence: Not numerically measured"
                    : "Confidence: Not available";

        item.appendChild(confidence);

        if (isLowConfidence(field)) {
            const warning = document.createElement("p");
            warning.textContent = "⚠ Low confidence - Please review this match.";
            warning.style.color = "#d97706";
            item.appendChild(warning);
        }

        panel.appendChild(item);
    });
}

function detectMissingInformation() {
    const issues = [];

    detectedFields.forEach(field => {
        if (!field.matchedProfileField) {
            issues.push({
                label: field.label,
                reason: "No matching profile field found. Enter this information manually."
            });
        } else if (isLowConfidence(field)) {
            const confidence = getConfidenceValue(field);

            issues.push({
                label: field.label,
                reason: `Low confidence match (${(confidence * 100).toFixed(2)}%). Please review this field manually.`
            });
        } else if (!getProfileValue(field.matchedProfileField)) {
            issues.push({
                label: field.label,
                reason: "Information is missing from your saved profile. Enter it manually."
            });
        }
    });

    return issues;
}

function displayMissingInformation() {
    const issues = detectMissingInformation();

    const panel = createPanel(
        "formpilot-missing-panel",
        { top: "16px", right: "16px" }
    );

    const heading = document.createElement("h3");
    heading.textContent = "FormPilotAI - Review Required";
    heading.style.cssText = "margin:0 0 8px;font-size:14px;color:#b45309;";
    panel.appendChild(heading);

    if (issues.length === 0) {
        const message = document.createElement("p");
        message.textContent = "All detected fields have matching profile information. No review is required.";
        panel.appendChild(message);
    } else {
        const description = document.createElement("p");
        description.textContent = "Please review or manually complete these fields:";
        panel.appendChild(description);

        issues.forEach(issue => {
            const item = document.createElement("div");
            item.style.cssText = "margin-bottom:8px;padding-bottom:6px;border-bottom:1px solid #eeeeee;";

            const fieldName = document.createElement("strong");
            fieldName.textContent = issue.label;

            const reason = document.createElement("p");
            reason.textContent = issue.reason;
            reason.style.cssText = "color:#b45309;margin:4px 0 0;";

            item.appendChild(fieldName);
            item.appendChild(reason);
            panel.appendChild(item);
        });
    }

    console.log("FormPilotAI: Review Required panel displayed.", {
        issuesFound: issues.length,
        issues
    });
}

function setElementValue(element, value) {
    const prototype = element.tagName === "SELECT"
        ? HTMLSelectElement.prototype
        : element.tagName === "TEXTAREA"
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;

    const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;

    if (setter) setter.call(element, value);
    else element.value = value;

    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
}

function findMatchingOption(select, profileValue) {
    const normalizedValue = normalizeLabel(profileValue);

    if (!normalizedValue) return null;

    const options = Array.from(select.options).filter(option =>
        !option.disabled && normalizeLabel(option.textContent)
    );

    const exactMatch = options.find(option =>
        normalizeLabel(option.value) === normalizedValue ||
        normalizeLabel(option.textContent) === normalizedValue
    );

    if (exactMatch) return exactMatch;

    const partialMatches = options.filter(option => {
        const optionValue = normalizeLabel(option.value);
        const optionText = normalizeLabel(option.textContent);

        return (
            optionValue.includes(normalizedValue) ||
            optionText.includes(normalizedValue)
        );
    });

    return partialMatches.length === 1 ? partialMatches[0] : null;
}

function fillFormFields() {
    if (!savedProfile) {
        alert("No saved profile found. Please save your profile first.");
        return;
    }

    let filledCount = 0;
    let skippedCount = 0;

    detectedFields.forEach(field => {
        const element = field.element;

        if (
            isMiddleNameLabel(field.label) ||
            ["radio", "checkbox", "custom-choice"].includes(field.type) ||
            !field.matchedProfileField ||
            isLowConfidence(field)
        ) {
            skippedCount++;
            return;
        }

        const profileValue = getProfileValue(field.matchedProfileField);

        if (!profileValue) {
            skippedCount++;
            return;
        }

        if (!element || !("value" in element) || String(element.value).trim() !== "") {
            skippedCount++;
            return;
        }

        if (element.tagName === "SELECT") {
            const matchingOption = findMatchingOption(element, profileValue);

            if (!matchingOption) {
                skippedCount++;
                return;
            }

            setElementValue(element, matchingOption.value);
        } else {
            setElementValue(element, profileValue);
        }

        filledCount++;
    });

    alert(
        `FormPilotAI completed!\n\n` +
        `Fields filled: ${filledCount}\n` +
        `Fields skipped: ${skippedCount}\n\n` +
        `Please review the information before submitting.`
    );

    console.log("FormPilotAI: Form filling completed.", {
        filledCount,
        skippedCount
    });
}

function createFillButton() {
    if (document.getElementById("formpilot-fill-button")) return;

    const button = document.createElement("button");
    button.id = "formpilot-fill-button";
    button.textContent = "Fill with FormPilotAI";

    const styles = {
        position: "fixed",
        bottom: "16px",
        right: "16px",
        "z-index": "2147483647",
        padding: "10px 16px",
        background: "#2563eb",
        color: "white",
        border: "none",
        "border-radius": "8px",
        "font-size": "13px",
        "font-weight": "bold",
        cursor: "pointer"
    };

    Object.entries(styles).forEach(([key, value]) => {
        button.style.setProperty(key, value, "important");
    });

    button.addEventListener("click", fillFormFields);

    (document.body || document.documentElement).appendChild(button);
}

async function initializeFormPilotAI() {
    try {
        savedProfile = await fetchSavedProfile();

        await detectFormFields();

        displayMatchingResults();
        displayMissingInformation();
        createFillButton();

    } catch (error) {
        console.error("FormPilotAI initialization failed:", error);
    }
}

initializeFormPilotAI();
