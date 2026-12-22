
document.addEventListener("DOMContentLoaded", () => {
    const input = document.getElementById("user-input");
    const voiceButton = document.getElementById("audio-mic-button");
    const status = document.getElementById("audio-status");

    const SpeechRecognition =
        window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!input || !voiceButton || !status) return;

    let voiceActive = false;
    let waitingForAnswer = false;
    let speaking = false;
    let recognition = null;

    let audioContext = null;
    let analyser = null;
    let microphoneStream = null;
    let animationFrame = null;
    let restartTimer = null;

    // ECO ENERGY ORB DESIGN
    const orbCSS = document.createElement("style");

    orbCSS.textContent = `
        #audio-mic-button {
            width: 62px !important;
            height: 62px !important;
            min-width: 62px !important;
            padding: 0 !important;
            border: none !important;
            border-radius: 50% !important;
            background: transparent !important;
            display: flex !important;
            align-items: center !important;
            justify-content: center !important;
            cursor: pointer;
            position: relative;
            overflow: visible !important;
            box-shadow: none !important;
            flex-shrink: 0;
        }

        .eco-orb {
            width: 54px;
            height: 54px;
            position: relative;
            display: block;
            border-radius: 50%;
            overflow: visible;
            background: radial-gradient(circle at 35% 28%,
                rgba(183,255,184,.85),
                rgba(65,172,107,.65) 16%,
                rgba(12,91,57,.95) 48%,
                rgba(3,28,23,1) 78%);
            border: 1px solid rgba(173,245,184,.55);
            box-shadow:
                inset 0 0 12px rgba(183,255,184,.22),
                0 0 12px rgba(72,191,112,.22),
                0 0 24px rgba(37,135,91,.16);
            animation: ecoIdleFloat 4s ease-in-out infinite;
            transition: transform .3s ease, box-shadow .3s ease;
        }

        .eco-orb::before {
            content: "";
            position: absolute;
            inset: 4px;
            border-radius: 50%;
            border: 1px solid rgba(198,255,212,.35);
            background: linear-gradient(135deg,
                rgba(255,255,255,.17),
                transparent 40%,
                rgba(45,193,142,.12));
            pointer-events: none;
        }

        .eco-orb::after {
            content: "";
            position: absolute;
            width: 18px;
            height: 8px;
            top: 9px;
            left: 9px;
            border-radius: 50%;
            background: rgba(225,255,224,.3);
            filter: blur(5px);
            transform: rotate(-35deg);
        }

        .orb-ring {
            position: absolute;
            inset: -5px;
            border-radius: 50%;
            border: 1px solid rgba(179,220,190,.35);
            transform: rotate(-25deg) scaleY(.86);
            pointer-events: none;
        }

        .orb-ring.ring-two {
            inset: -8px;
            border-color: rgba(100,205,174,.2);
            transform: rotate(45deg) scaleY(.83);
        }

        .orb-core {
            position: absolute;
            width: 15px;
            height: 15px;
            top: 19px;
            left: 19px;
            border-radius: 50%;
            background: radial-gradient(circle,
                #e0ffd8,
                #81e99b 35%,
                #20a66c 75%,
                transparent);
            box-shadow: 0 0 13px rgba(153,255,174,.85);
            animation: ecoCorePulse 3s ease-in-out infinite;
        }

        .orb-current {
            position: absolute;
            width: 39px;
            height: 17px;
            top: 17px;
            left: 7px;
            border: 1.5px solid transparent;
            border-top-color: rgba(153,255,192,.85);
            border-radius: 50%;
            transform: rotate(-35deg);
            filter: drop-shadow(0 0 3px rgba(122,255,171,.65));
            animation: ecoCurrentOne 5s linear infinite;
        }

        .orb-current.current-two {
            width: 34px;
            height: 19px;
            top: 20px;
            left: 10px;
            border-top-color: rgba(74,215,184,.8);
            transform: rotate(125deg);
            animation: ecoCurrentTwo 6s linear infinite;
        }

        .orb-current.current-three {
            width: 29px;
            height: 13px;
            top: 22px;
            left: 12px;
            border-top-color: rgba(214,255,184,.65);
            transform: rotate(70deg);
            animation: ecoCurrentOne 7s linear infinite reverse;
        }

        .orb-leaf {
            position: absolute;
            width: 7px;
            height: 4px;
            border-radius: 100% 0 100% 0;
            background: #a7ed9b;
            box-shadow: 0 0 5px rgba(158,255,151,.65);
            opacity: .8;
        }

        .orb-leaf.leaf-one {
            top: 10px;
            right: 12px;
            transform: rotate(35deg);
            animation: ecoLeafFloat 4s ease-in-out infinite;
        }

        .orb-leaf.leaf-two {
            bottom: 11px;
            left: 9px;
            transform: rotate(210deg);
            animation: ecoLeafFloat 5s ease-in-out infinite reverse;
        }

        .orb-particle {
            position: absolute;
            width: 3px;
            height: 3px;
            border-radius: 50%;
            background: #c8ffd1;
            box-shadow: 0 0 5px #8cffae;
        }

        .orb-particle.p-one {
            top: 13px;
            left: 13px;
        }

        .orb-particle.p-two {
            bottom: 12px;
            right: 13px;
            width: 2px;
            height: 2px;
        }

        .orb-particle.p-three {
            top: 27px;
            right: 7px;
            width: 2px;
            height: 2px;
        }

        #audio-mic-button.orb-idle .eco-orb {
            animation: ecoIdleFloat 4s ease-in-out infinite;
        }

        #audio-mic-button.orb-listening .eco-orb {
            animation: ecoListening 1s ease-in-out infinite;
            box-shadow:
                0 0 15px rgba(116,239,142,.5),
                0 0 28px rgba(58,198,124,.3),
                inset 0 0 16px rgba(171,255,176,.3);
        }

        #audio-mic-button.orb-listening .orb-ring {
            animation: ecoRing 2s linear infinite;
            border-color: rgba(156,255,171,.7);
        }

        #audio-mic-button.orb-thinking .eco-orb {
            animation: ecoThinking 2s ease-in-out infinite;
            box-shadow:
                0 0 18px rgba(75,211,150,.5),
                inset 0 0 18px rgba(83,213,159,.28);
        }

        #audio-mic-button.orb-thinking .orb-current {
            animation-duration: 1.5s;
        }

        #audio-mic-button.orb-thinking .orb-ring {
            animation: ecoRing 3s linear infinite;
        }

        #audio-mic-button.orb-speaking .eco-orb {
            animation: ecoSpeaking .55s ease-in-out infinite alternate;
            box-shadow:
                0 0 20px rgba(139,255,159,.65),
                0 0 34px rgba(45,189,135,.38),
                inset 0 0 20px rgba(194,255,180,.3);
        }

        #audio-mic-button.orb-speaking .orb-core {
            animation-duration: .45s;
        }

        #audio-mic-button.orb-speaking .orb-ring {
            animation: ecoRing 2s linear infinite;
        }

        @keyframes ecoIdleFloat {
            0%, 100% { transform: translateY(0) scale(1); }
            50% { transform: translateY(-2px) scale(1.035); }
        }

        @keyframes ecoCorePulse {
            0%, 100% { transform: scale(.85); opacity: .75; }
            50% { transform: scale(1.2); opacity: 1; }
        }

        @keyframes ecoCurrentOne {
            from { transform: rotate(0deg); }
            to { transform: rotate(360deg); }
        }

        @keyframes ecoCurrentTwo {
            from { transform: rotate(0deg); }
            to { transform: rotate(-360deg); }
        }

        @keyframes ecoLeafFloat {
            0%, 100% { translate: 0 0; }
            50% { translate: 2px -3px; }
        }

        @keyframes ecoListening {
            0%, 100% { transform: scale(.96); }
            50% { transform: scale(1.07); }
        }

        @keyframes ecoThinking {
            0%, 100% { transform: rotate(-5deg) scale(1); }
            50% { transform: rotate(5deg) scale(1.04); }
        }

        @keyframes ecoSpeaking {
            from { transform: scale(.97); }
            to { transform: scale(1.09); }
        }

        @keyframes ecoRing {
            from { transform: rotate(0deg) scaleY(.86); }
            to { transform: rotate(360deg) scaleY(.86); }
        }

        #audio-status {
            color: #b6f58b;
            font-size: 12px;
            min-height: 18px;
            margin-top: 7px;
            text-align: center;
        }
    `;

    document.head.appendChild(orbCSS);

    voiceButton.innerHTML = `
        <span class="eco-orb">
            <span class="orb-ring"></span>
            <span class="orb-ring ring-two"></span>
            <span class="orb-current"></span>
            <span class="orb-current current-two"></span>
            <span class="orb-current current-three"></span>
            <span class="orb-core"></span>
            <span class="orb-leaf leaf-one"></span>
            <span class="orb-leaf leaf-two"></span>
            <span class="orb-particle p-one"></span>
            <span class="orb-particle p-two"></span>
            <span class="orb-particle p-three"></span>
        </span>
    `;

    function setOrbState(state) {
        voiceButton.classList.remove(
            "orb-idle",
            "orb-listening",
            "orb-thinking",
            "orb-speaking"
        );

        voiceButton.classList.add("orb-" + state);
    }

    setOrbState("idle");

    // MICROPHONE AUDIO LEVEL

    async function startMicrophoneMeter() {
        try {
            if (!navigator.mediaDevices?.getUserMedia) return;

            microphoneStream =
                await navigator.mediaDevices.getUserMedia({ audio: true });

            const AudioContextClass =
                window.AudioContext || window.webkitAudioContext;

            if (!AudioContextClass) return;

            audioContext = new AudioContextClass();
            analyser = audioContext.createAnalyser();
            analyser.fftSize = 256;

            const source =
                audioContext.createMediaStreamSource(microphoneStream);

            source.connect(analyser);

            const data = new Uint8Array(analyser.frequencyBinCount);

            function measure() {
                if (!voiceActive || !analyser) return;

                analyser.getByteFrequencyData(data);

                const average =
                    data.reduce((sum, value) => sum + value, 0) / data.length;

                const orb = voiceButton.querySelector(".eco-orb");

                if (orb && !waitingForAnswer && !speaking) {
                    const scale = 1 + Math.min(average / 1500, 0.07);
                    orb.style.transform = `scale(${scale})`;
                }

                animationFrame = requestAnimationFrame(measure);
            }

            measure();
        } catch (error) {
            console.warn("Microphone visualizer unavailable:", error);
        }
    }

    function stopMicrophoneMeter() {
        if (animationFrame) {
            cancelAnimationFrame(animationFrame);
            animationFrame = null;
        }

        if (microphoneStream) {
            microphoneStream.getTracks().forEach(track => track.stop());
            microphoneStream = null;
        }

        if (audioContext) {
            audioContext.close().catch(() => {});
            audioContext = null;
            analyser = null;
        }

        const orb = voiceButton.querySelector(".eco-orb");
        if (orb) orb.style.transform = "";
    }

    // SPEECH RECOGNITION

    function updateStatus(message) {
        status.textContent = message;
    }

    if (!SpeechRecognition) {
        voiceButton.disabled = true;
        updateStatus("Please use Google Chrome for voice conversations.");
        return;
    }

    if (!("speechSynthesis" in window) ||
        typeof SpeechSynthesisUtterance === "undefined") {
        voiceButton.disabled = true;
        updateStatus("Speech playback is not supported by this browser.");
        return;
    }

    recognition = new SpeechRecognition();
    recognition.lang = "en-IN";
    recognition.continuous = false;
    recognition.interimResults = false;

    function startListening() {
        if (!voiceActive || waitingForAnswer || speaking) return;

        try {
            setOrbState("listening");
            updateStatus("Listening... speak naturally.");
            recognition.start();
        } catch (error) {
            // Recognition may already be running.
        }
    }

    function stopListening() {
        if (!recognition) return;

        try {
            recognition.stop();
        } catch (error) {
            // Already stopped.
        }
    }

    recognition.onresult = event => {
        const transcript =
            event.results[event.results.length - 1][0].transcript.trim();

        if (transcript && voiceActive && !waitingForAnswer) {
            sendVoiceQuestion(transcript);
        }
    };

    recognition.onerror = event => {
        if (event.error === "not-allowed") {
            updateStatus("Please allow microphone access.");
            stopVoiceConversation();
        } else if (event.error !== "no-speech" && voiceActive) {
            updateStatus("Microphone interrupted. Restarting...");
        }
    };

    recognition.onend = () => {
        if (voiceActive && !waitingForAnswer && !speaking) {
            clearTimeout(restartTimer);
            restartTimer = setTimeout(startListening, 500);
        }
    };

    // SPEAK THE ACTUAL CHATBOT REPLY

    function speakAnswer(text) {
        if (!text || !voiceActive) {
            finishSpeaking();
            return;
        }

        window.speechSynthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = "en-IN";
        utterance.rate = 1;
        utterance.pitch = 1;

        const voices = window.speechSynthesis.getVoices();
        const preferredVoice =
            voices.find(v => v.lang === "en-IN") ||
            voices.find(v => v.lang.startsWith("en-")) ||
            voices.find(v => v.lang.startsWith("en"));

        if (preferredVoice) {
            utterance.voice = preferredVoice;
        }

        speaking = true;
        setOrbState("speaking");
        updateStatus("EcoMind is speaking...");

        utterance.onend = finishSpeaking;

        utterance.onerror = event => {
            console.error("Speech playback error:", event.error);
            finishSpeaking();
        };

        window.speechSynthesis.speak(utterance);
    }

    function finishSpeaking() {
        speaking = false;

        if (voiceActive) {
            updateStatus("Listening for your next question...");
            startListening();
        } else {
            setOrbState("idle");
        }
    }

    // SEND VOICE QUESTION

    async function sendVoiceQuestion(question) {
        if (!question || waitingForAnswer || !voiceActive) return;

        waitingForAnswer = true;
        stopListening();

        setOrbState("thinking");
        updateStatus("EcoMind is thinking...");

        input.value = question;

        try {
            if (typeof window.sendMessage !== "function") {
                throw new Error("Chat send function is unavailable.");
            }

            // Send the question and receive the exact assistant reply.
            const answer = await window.sendMessage();

            waitingForAnswer = false;

            if (voiceActive && answer) {
                speakAnswer(answer);
            } else if (voiceActive) {
                setOrbState("listening");
                updateStatus("Listening for your next question...");
                startListening();
            }
        } catch (error) {
            waitingForAnswer = false;

            console.error("EcoMind voice error:", error);

            setOrbState("listening");
            updateStatus("Please try speaking again.");

            if (voiceActive) startListening();
        }
    }

    // START / STOP VOICE CONVERSATION

    async function startVoiceConversation() {
        voiceActive = true;

        voiceButton.title = "End voice conversation";
        voiceButton.setAttribute("aria-label", "End voice conversation");

        updateStatus("Starting your voice conversation...");

        await startMicrophoneMeter();

        if (!voiceActive) return;

        startListening();
    }

    function stopVoiceConversation() {
        voiceActive = false;
        waitingForAnswer = false;
        speaking = false;

        clearTimeout(restartTimer);

        stopListening();
        stopMicrophoneMeter();

        window.speechSynthesis.cancel();

        setOrbState("idle");

        voiceButton.title = "Start voice conversation";
        voiceButton.setAttribute("aria-label", "Start voice conversation");

        updateStatus("Voice conversation ended.");
    }

    voiceButton.addEventListener("click", () => {
        if (voiceActive) {
            stopVoiceConversation();
        } else {
            startVoiceConversation();
        }
    });

    window.addEventListener("beforeunload", () => {
        stopListening();
        stopMicrophoneMeter();
        window.speechSynthesis.cancel();
    });

    // Receive the actual answer directly from script.js.
    window.addEventListener("ecomind:assistant-reply", event => {
        if (voiceActive && event.detail?.reply) {
            waitingForAnswer = false;
            speakAnswer(event.detail.reply);
        }
    });
});
