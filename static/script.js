
document.addEventListener("DOMContentLoaded", () => {
    const chatBox = document.getElementById("chat-box");
    const userInput = document.getElementById("user-input");
    const sendButton = document.getElementById("send-button");
    const chatPanel = document.getElementById("chat-panel");

    const sidebar = document.getElementById("sidebar");
    const sidebarOverlay = document.getElementById("sidebar-overlay");
    const menuButton = document.getElementById("menu-button");
    const closeSidebarButton = document.getElementById("close-sidebar");
    const newChatButton = document.getElementById("new-chat-button");
    const clearChatButton = document.getElementById("clear-chat-button");
    const historyList = document.getElementById("chat-history-list");
    const historyCount = document.getElementById("history-count");

    // File upload elements
    const attachFileButton = document.getElementById("attach-file-button");
    const fileInput = document.getElementById("file-input");

    const STORAGE_KEY = "ecomind_conversations";
    const OLD_STORAGE_KEY = "ecomind_chat_history";

    const ALLOWED_EXTENSIONS = [
        "jpg", "jpeg", "png", "webp",
        "pdf", "docx", "txt", "csv", "xlsx", "pptx"
    ];

    const MAX_FILE_SIZE = 10 * 1024 * 1024;
    const MAX_TOTAL_SIZE = 19 * 1024 * 1024;

    let conversations = [];
    let activeChatId = null;
    let isSending = false;
    let selectedFiles = [];

    const welcomeHTML = `
        <div class="welcome-screen" id="welcome-screen">
            <div class="welcome-orb">
                <div class="orb-core">E</div>
                <div class="orb-ring"></div>
            </div>

            <span class="welcome-kicker">WELCOME TO ECOMIND</span>

            <h3>Make every <span>watt</span> count.</h3>

            <p>
                I'm your personal energy companion. Ask me about electricity,
                smarter habits, solar power or ways to reduce your energy bill.
                Let's make every watt count.
            </p>

            <div class="suggestion-heading">TRY ASKING ME</div>

            <div class="suggestion-grid">
                <button class="suggestion-card"
                    data-question="How can I save electricity at home?">
                    <span class="suggestion-icon">⌂</span>
                    <span class="suggestion-copy">
                        <strong>Save electricity</strong>
                        <small>Simple tips for your home</small>
                    </span>
                    <span class="suggestion-arrow">↗</span>
                </button>

                <button class="suggestion-card"
                    data-question="How can I reduce my electricity bill?">
                    <span class="suggestion-icon">₹</span>
                    <span class="suggestion-copy">
                        <strong>Reduce your bill</strong>
                        <small>Spend less on electricity</small>
                    </span>
                    <span class="suggestion-arrow">↗</span>
                </button>

                <button class="suggestion-card"
                    data-question="What are the benefits of solar energy?">
                    <span class="suggestion-icon">☼</span>
                    <span class="suggestion-copy">
                        <strong>Solar energy</strong>
                        <small>Explore clean energy</small>
                    </span>
                    <span class="suggestion-arrow">↗</span>
                </button>

                <button class="suggestion-card"
                    data-question="How much electricity does an AC consume?">
                    <span class="suggestion-icon">❄</span>
                    <span class="suggestion-copy">
                        <strong>Appliance usage</strong>
                        <small>Understand energy consumption</small>
                    </span>
                    <span class="suggestion-arrow">↗</span>
                </button>
            </div>
        </div>
    `;

    // --------------------------------------------------
    // CONVERSATION MANAGEMENT
    // --------------------------------------------------

    function createId() {
        return Date.now().toString(36) +
            Math.random().toString(36).slice(2, 8);
    }

    function createConversation() {
        return {
            id: createId(),
            title: "New conversation",
            messages: [],
            updatedAt: Date.now()
        };
    }

    function getActiveConversation() {
        return conversations.find(chat => chat.id === activeChatId);
    }

    function saveConversations() {
        try {
            localStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(conversations)
            );
        } catch (error) {
            console.error("Could not save conversations:", error);
        }
    }

    function getConversationTitle(chat) {
        const firstUserMessage = chat.messages.find(
            message => message.type === "user"
        );

        if (!firstUserMessage) return "New conversation";

        const title = firstUserMessage.text.trim();

        return title.length > 34
            ? title.slice(0, 34) + "..."
            : title;
    }

    function updateConversation(chat) {
        chat.title = getConversationTitle(chat);
        chat.updatedAt = Date.now();
    }

    function loadConversations() {
        try {
            const saved = localStorage.getItem(STORAGE_KEY);

            if (saved) {
                const parsed = JSON.parse(saved);

                if (Array.isArray(parsed)) {
                    conversations = parsed.filter(chat =>
                        chat &&
                        typeof chat.id === "string" &&
                        Array.isArray(chat.messages)
                    );
                }
            }

            if (conversations.length === 0) {
                const oldSaved = localStorage.getItem(OLD_STORAGE_KEY);

                if (oldSaved) {
                    const oldMessages = JSON.parse(oldSaved);

                    if (Array.isArray(oldMessages) && oldMessages.length) {
                        const migrated = createConversation();

                        migrated.messages = oldMessages.filter(message =>
                            message &&
                            typeof message.text === "string" &&
                            ["user", "bot"].includes(message.type)
                        );

                        if (migrated.messages.length) {
                            migrated.title = getConversationTitle(migrated);
                            conversations.push(migrated);
                        }
                    }
                }
            }
        } catch (error) {
            console.error("Could not load saved chats:", error);
            conversations = [];
        }

        localStorage.removeItem(OLD_STORAGE_KEY);

        if (!conversations.length) {
            const firstChat = createConversation();
            conversations.push(firstChat);
            activeChatId = firstChat.id;
        } else {
            activeChatId = [...conversations].sort(
                (a, b) => b.updatedAt - a.updatedAt
            )[0].id;
        }

        saveConversations();
    }

    function scrollToLatest() {
        requestAnimationFrame(() => {
            chatBox.scrollTo({
                top: chatBox.scrollHeight,
                behavior: "smooth"
            });
        });
    }

    // --------------------------------------------------
    // MESSAGE RENDERING
    // --------------------------------------------------

    function renderMessage(message, save = false) {
        const element = document.createElement("div");

        element.classList.add(
            message.type === "user" ? "user-message" : "bot-message"
        );

        element.textContent = message.text;
        chatBox.appendChild(element);

        if (save) {
            const chat = getActiveConversation();

            if (chat) {
                chat.messages.push(message);
                updateConversation(chat);
                saveConversations();
                renderHistory();
            }
        }

        scrollToLatest();

        return element;
    }

    function renderWelcome() {
        chatBox.innerHTML = welcomeHTML;
    }

    function renderCurrentConversation() {
        const chat = getActiveConversation();

        chatBox.innerHTML = "";

        if (!chat || !chat.messages.length) {
            renderWelcome();
            return;
        }

        chat.messages.forEach(message => renderMessage(message));
        scrollToLatest();
    }

    // --------------------------------------------------
    // CHAT HISTORY
    // --------------------------------------------------

    function renderHistory() {
        historyList.innerHTML = "";
        historyCount.textContent = conversations.length;

        if (!conversations.length) {
            historyList.innerHTML = `
                <div class="empty-history">
                    <span>◷</span>
                    <p>Your previous chats will appear here.</p>
                </div>
            `;
            return;
        }

        [...conversations]
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .forEach(chat => {
                const item = document.createElement("div");

                item.className =
                    "history-item" +
                    (chat.id === activeChatId ? " active" : "");

                const icon = document.createElement("span");
                icon.className = "history-icon";
                icon.textContent = "◷";

                const title = document.createElement("span");
                title.className = "history-title";
                title.textContent = chat.title || "New conversation";

                const remove = document.createElement("button");
                remove.className = "delete-history";
                remove.type = "button";
                remove.textContent = "×";
                remove.title = "Delete conversation";

                remove.addEventListener("click", event => {
                    event.stopPropagation();
                    deleteConversation(chat.id);
                });

                item.append(icon, title, remove);

                item.addEventListener("click", () => {
                    openConversation(chat.id);
                });

                historyList.appendChild(item);
            });
    }

    function openConversation(id) {
        if (!conversations.some(chat => chat.id === id)) return;

        activeChatId = id;
        renderCurrentConversation();
        renderHistory();
        closeSidebar();
    }

    function newChat() {
        const chat = createConversation();

        conversations.push(chat);
        activeChatId = chat.id;

        saveConversations();
        renderCurrentConversation();
        renderHistory();

        closeSidebar();
        userInput.focus();
    }

    function deleteConversation(id) {
        conversations = conversations.filter(chat => chat.id !== id);

        if (!conversations.length) {
            const replacement = createConversation();
            conversations.push(replacement);
            activeChatId = replacement.id;
        } else if (activeChatId === id) {
            activeChatId = [...conversations].sort(
                (a, b) => b.updatedAt - a.updatedAt
            )[0].id;
        }

        saveConversations();
        renderCurrentConversation();
        renderHistory();
    }

    function clearCurrentChat() {
        const chat = getActiveConversation();
        if (!chat) return;

        chat.messages = [];
        chat.title = "New conversation";
        chat.updatedAt = Date.now();

        saveConversations();
        renderCurrentConversation();
        renderHistory();

        userInput.focus();
    }

    // --------------------------------------------------
    // TYPING INDICATOR
    // --------------------------------------------------

    function showTyping() {
        removeTyping();

        const typing = document.createElement("div");
        typing.className = "bot-message typing-indicator";
        typing.id = "typing-indicator";

        for (let i = 0; i < 3; i++) {
            typing.appendChild(document.createElement("span"));
        }

        chatBox.appendChild(typing);
        chatPanel.classList.add("is-thinking");
        scrollToLatest();
    }

    function removeTyping() {
        document.getElementById("typing-indicator")?.remove();
        chatPanel.classList.remove("is-thinking");
    }

    // --------------------------------------------------
    // FOLLOW-UP QUESTIONS
    // --------------------------------------------------

    function getFollowUps(userMessage, botReply) {
        const text = (userMessage + " " + botReply).toLowerCase();

        if (/solar|sunlight|panel|photovoltaic/.test(text)) {
            return [
                "How much electricity can solar panels generate?",
                "What affects solar panel efficiency?",
                "How can I estimate solar savings?"
            ];
        }

        if (/bill|cost|rupee|₹|tariff|rate/.test(text)) {
            return [
                "How can I calculate my monthly electricity bill?",
                "Which appliances use the most electricity?",
                "How can I reduce standby power?"
            ];
        }

        if (/ac|air conditioner|cooling/.test(text)) {
            return [
                "How can I make my AC more efficient?",
                "How much does an AC cost to run?",
                "What temperature saves electricity?"
            ];
        }

        if (/unit|watt|kwh|consum|calculat|electricity/.test(text)) {
            return [
                "Can you calculate my appliance's electricity use?",
                "What is the difference between watts and units?",
                "How do I estimate monthly energy cost?"
            ];
        }

        if (/renewable|wind|hydro|clean energy/.test(text)) {
            return [
                "What are the main types of renewable energy?",
                "How does wind energy generate electricity?",
                "Why is renewable energy important?"
            ];
        }

        return [
            "Give me more energy-saving tips.",
            "Which appliances consume the most power?",
            "How can I estimate my electricity savings?"
        ];
    }

    function showFollowUps(userMessage, botReply) {
        document.querySelector(".followup-wrap")?.remove();

        const wrap = document.createElement("div");
        wrap.className = "followup-wrap";

        const label = document.createElement("span");
        label.className = "followup-label";
        label.textContent = "KEEP EXPLORING";

        const list = document.createElement("div");
        list.className = "followup-list";

        getFollowUps(userMessage, botReply).forEach(question => {
            const chip = document.createElement("button");

            chip.type = "button";
            chip.className = "followup-chip";
            chip.textContent = question;

            chip.addEventListener("click", () => {
                userInput.value = question;
                sendMessage();
            });

            list.appendChild(chip);
        });

        wrap.append(label, list);
        chatBox.appendChild(wrap);
        scrollToLatest();
    }

    // --------------------------------------------------
    // SERVER RESPONSE
    // --------------------------------------------------

    async function readResponse(response) {
        if (!response.ok) {
            let errorMessage = `Server error: ${response.status}`;

            try {
                const errorData = await response.json();

                if (errorData.error) {
                    errorMessage = errorData.error;
                }
            } catch (error) {
                // Keep original server error.
            }

            throw new Error(errorMessage);
        }

        let data;

        try {
            data = await response.json();
        } catch (error) {
            throw new Error("The server did not return valid JSON.");
        }

        if (typeof data.reply !== "string" || !data.reply.trim()) {
            throw new Error("The AI returned an empty response.");
        }

        return data.reply.trim();
    }

    // --------------------------------------------------
    // FILE UPLOAD
    // --------------------------------------------------

    attachFileButton?.addEventListener("click", () => {
        if (!isSending) {
            fileInput?.click();
        }
    });

    fileInput?.addEventListener("change", () => {
        const files = Array.from(fileInput.files || []);
        const validFiles = [];
        let totalSize = 0;

        for (const file of files) {
            const extension = file.name.split(".").pop().toLowerCase();

            if (!ALLOWED_EXTENSIONS.includes(extension)) {
                alert(`Unsupported file type: ${file.name}`);
                continue;
            }

            if (file.size > MAX_FILE_SIZE) {
                alert(`${file.name} exceeds the 10 MB file limit.`);
                continue;
            }

            if (totalSize + file.size > MAX_TOTAL_SIZE) {
                alert("The combined file size cannot exceed 19 MB.");
                break;
            }

            validFiles.push(file);
            totalSize += file.size;
        }

        selectedFiles = validFiles;

        if (selectedFiles.length) {
            attachFileButton.title =
                selectedFiles.length + " file(s) selected";
            attachFileButton.textContent = "📎 " + selectedFiles.length;
        } else {
            attachFileButton.title = "Attach images or documents";
            attachFileButton.textContent = "📎";
        }

        fileInput.value = "";
    });

    // --------------------------------------------------
    // SEND MESSAGE + VOICE RESPONSE CONNECTION
    // --------------------------------------------------

    async function sendMessage() {
        const message = userInput.value.trim();
        const filesToSend = [...selectedFiles];

        if ((!message && !filesToSend.length) || isSending) {
            return null;
        }

        if (!getActiveConversation()) {
            const chat = createConversation();
            conversations.push(chat);
            activeChatId = chat.id;
        }

        const question = message ||
            "Please analyze the attached file(s) and summarize their contents.";

        const displayedMessage = filesToSend.length
            ? `${question}\n\n📎 Attached: ${filesToSend.map(file => file.name).join(", ")}`
            : question;

        isSending = true;
        sendButton.disabled = true;

        if (attachFileButton) {
            attachFileButton.disabled = true;
        }

        userInput.value = "";
        selectedFiles = [];

        if (attachFileButton) {
            attachFileButton.textContent = "📎";
            attachFileButton.title = "Attach images or documents";
        }

        document.querySelector(".followup-wrap")?.remove();

        renderMessage({
            text: displayedMessage,
            type: "user"
        }, true);

        showTyping();

        let assistantReply = null;

        try {
            let response;

            if (filesToSend.length) {
                const formData = new FormData();

                formData.append("message", question);

                filesToSend.forEach(file => {
                    formData.append("files", file);
                });

                response = await fetch("/chat", {
                    method: "POST",
                    body: formData
                });
            } else {
                response = await fetch("/chat", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ message: question })
                });
            }

            const reply = await readResponse(response);

            assistantReply = reply;

            removeTyping();

            const botElement = document.createElement("div");
            botElement.className = "bot-message";
            botElement.textContent = reply;
            chatBox.appendChild(botElement);

            const chat = getActiveConversation();

            if (chat) {
                chat.messages.push({
                    text: reply,
                    type: "bot"
                });

                updateConversation(chat);
                saveConversations();
                renderHistory();
            }

            scrollToLatest();
            showFollowUps(question, reply);

            // Send the exact AI answer to audio.js.
            window.dispatchEvent(
                new CustomEvent("ecomind:assistant-reply", {
                    detail: {
                        reply: reply
                    }
                })
            );

        } catch (error) {
            console.error("Chat response error:", error);

            removeTyping();

            renderMessage({
                text: "I'm having trouble connecting to the AI service right now. Please try again in a moment.",
                type: "bot"
            }, true);

        } finally {
            removeTyping();
            isSending = false;
            sendButton.disabled = false;

            if (attachFileButton) {
                attachFileButton.disabled = false;
            }

            userInput.focus();
        }

        return assistantReply;
    }

    // --------------------------------------------------
    // SIDEBAR
    // --------------------------------------------------

    function openSidebar() {
        sidebar.classList.add("open");
        sidebarOverlay.classList.add("show");
    }

    function closeSidebar() {
        sidebar.classList.remove("open");
        sidebarOverlay.classList.remove("show");
    }

    menuButton?.addEventListener("click", openSidebar);
    closeSidebarButton?.addEventListener("click", closeSidebar);
    sidebarOverlay?.addEventListener("click", closeSidebar);

    newChatButton?.addEventListener("click", newChat);
    clearChatButton?.addEventListener("click", clearCurrentChat);

    document.getElementById("home-link")?.addEventListener(
        "click", closeSidebar
    );

    document.getElementById("assistant-link")?.addEventListener(
        "click", closeSidebar
    );

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closeSidebar();
        }
    });

    // --------------------------------------------------
    // CHAT INTERACTIONS
    // --------------------------------------------------

    chatBox.addEventListener("click", event => {
        const suggestion = event.target.closest("[data-question]");

        if (!suggestion) return;

        userInput.value = suggestion.dataset.question;
        sendMessage();
    });

    sendButton.addEventListener("click", sendMessage);

    userInput.addEventListener("keydown", event => {
        if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            sendMessage();
        }
    });

    // --------------------------------------------------
    // BACKGROUND PARTICLES
    // --------------------------------------------------

    const particleContainer = document.getElementById("particle-field");

    if (particleContainer) {
        for (let i = 0; i < 38; i++) {
            const particle = document.createElement("span");

            particle.className = "particle";
            particle.style.left = Math.random() * 100 + "%";
            particle.style.top = Math.random() * 100 + "%";

            particle.style.setProperty(
                "--delay",
                Math.random() * 12 + "s"
            );

            particle.style.setProperty(
                "--duration",
                (9 + Math.random() * 13) + "s"
            );

            particleContainer.appendChild(particle);
        }
    }

    document.addEventListener("mousemove", event => {
        if (window.matchMedia(
            "(prefers-reduced-motion: reduce)"
        ).matches) return;

        const x = (event.clientX / window.innerWidth - 0.5) * 5;
        const y = (event.clientY / window.innerHeight - 0.5) * 5;

        const glow = document.querySelector(".ambient-one");

        if (glow) {
            glow.style.translate = `${x}px ${y}px`;
        }
    });

    // --------------------------------------------------
    // INITIALIZE
    // --------------------------------------------------

    loadConversations();
    renderCurrentConversation();
    renderHistory();

    // Make functions available to audio.js.
    window.clearChat = clearCurrentChat;
    window.sendMessage = sendMessage;
});
