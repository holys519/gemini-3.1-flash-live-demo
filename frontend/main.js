// --- Main Application Logic ---

const statusDiv = document.getElementById("status");
const authSection = document.getElementById("auth-section");
const appSection = document.getElementById("app-section");
const sessionEndSection = document.getElementById("session-end-section");
const restartBtn = document.getElementById("restartBtn");
const micBtn = document.getElementById("micBtn");
const disconnectBtn = document.getElementById("disconnectBtn");
const textInput = document.getElementById("textInput");
const sendBtn = document.getElementById("sendBtn");
const connectBtn = document.getElementById("connectBtn");
const chatLog = document.getElementById("chat-log");
const languageSelect = document.getElementById("languageSelect");
const voiceVisualizer = document.getElementById("voiceVisualizer");

let currentGeminiMessageDiv = null;
let currentUserMessageDiv = null;

const mediaHandler = new MediaHandler();
const geminiClient = new GeminiClient({
  onOpen: () => {
    statusDiv.textContent = "接続済み";
    statusDiv.className = "status connected";
    authSection.classList.add("hidden");
    appSection.classList.remove("hidden");

    // Auto-start the mic
    startMic();

    // AI先に挨拶
    geminiClient.sendText(
      "こんにちは！ユーザーに親しみやすく挨拶をして、" +
      "何でも気軽に話しかけてくださいと伝えてください。" +
      "簡潔に一言で挨拶してください。"
    );
  },
  onMessage: (event) => {
    if (typeof event.data === "string") {
      try {
        const msg = JSON.parse(event.data);
        handleJsonMessage(msg);
      } catch (e) {
        console.error("Parse error:", e);
      }
    } else {
      mediaHandler.playAudio(event.data);
    }
  },
  onClose: (e) => {
    console.log("WS Closed:", e);
    statusDiv.textContent = "切断";
    statusDiv.className = "status disconnected";
    showSessionEnd();
  },
  onError: (e) => {
    console.error("WS Error:", e);
    statusDiv.textContent = "接続エラー";
    statusDiv.className = "status error";
  },
});

function handleJsonMessage(msg) {
  if (msg.type === "interrupted") {
    mediaHandler.stopAudioPlayback();
    currentGeminiMessageDiv = null;
    currentUserMessageDiv = null;
  } else if (msg.type === "turn_complete") {
    currentGeminiMessageDiv = null;
    currentUserMessageDiv = null;
  } else if (msg.type === "user") {
    if (currentUserMessageDiv) {
      currentUserMessageDiv.textContent += msg.text;
      chatLog.scrollTop = chatLog.scrollHeight;
    } else {
      currentUserMessageDiv = appendMessage("user", msg.text);
    }
  } else if (msg.type === "gemini") {
    if (currentGeminiMessageDiv) {
      currentGeminiMessageDiv.textContent += msg.text;
      chatLog.scrollTop = chatLog.scrollHeight;
    } else {
      currentGeminiMessageDiv = appendMessage("gemini", msg.text);
    }
  } else if (msg.type === "error") {
    appendMessage("system", `⚠️ エラー: ${msg.error}`);
  }
}

function appendMessage(type, text) {
  const msgDiv = document.createElement("div");
  msgDiv.className = `message ${type}`;
  msgDiv.textContent = text;
  chatLog.appendChild(msgDiv);
  chatLog.scrollTop = chatLog.scrollHeight;
  return msgDiv;
}

// --- Connect ---
connectBtn.onclick = async () => {
  statusDiv.textContent = "接続中...";
  connectBtn.disabled = true;

  try {
    await mediaHandler.initializeAudio();
    geminiClient.connect();
  } catch (error) {
    console.error("Connection error:", error);
    statusDiv.textContent = "接続失敗: " + error.message;
    statusDiv.className = "status error";
    connectBtn.disabled = false;
  }
};

// --- Disconnect ---
disconnectBtn.onclick = () => {
  mediaHandler.stopAudio();
  micBtn.classList.remove("active");
  voiceVisualizer.classList.remove("active");
  geminiClient.disconnect();
};

// --- Mic ---
async function startMic() {
  try {
    await mediaHandler.startAudio((data) => {
      if (geminiClient.isConnected()) {
        geminiClient.send(data);
      }
    });
    micBtn.classList.add("active");
    voiceVisualizer.classList.add("active");
  } catch (e) {
    console.error("Could not start mic:", e);
    appendMessage("system", "🎙️ マイクを開始できませんでした。ブラウザの権限を確認してください。");
  }
}

micBtn.onclick = async () => {
  if (mediaHandler.isRecording) {
    mediaHandler.stopAudio();
    micBtn.classList.remove("active");
    voiceVisualizer.classList.remove("active");
  } else {
    await startMic();
  }
};

// --- Language Change ---
languageSelect.onchange = () => {
  const lang = languageSelect.value;
  if (geminiClient.isConnected()) {
    geminiClient.sendJson({ type: "language_change", language: lang });
    const langLabels = {
      ja: "🇯🇵 日本語に切り替えました",
      en: "🇺🇸 Switched to English",
      zh: "🇨🇳 切换到中文",
      pt: "🇧🇷 Mudou para Português",
      ko: "🇰🇷 한국어로 전환했습니다",
      vi: "🇻🇳 Đã chuyển sang Tiếng Việt",
      es: "🇪🇸 Cambiado a Español",
    };
    appendMessage("system", langLabels[lang] || `Language: ${lang}`);
  }
};

// --- Text Send ---
sendBtn.onclick = sendText;
textInput.onkeypress = (e) => {
  if (e.key === "Enter") sendText();
};

function sendText() {
  const text = textInput.value.trim();
  if (text && geminiClient.isConnected()) {
    geminiClient.sendText(text);
    appendMessage("user", text);
    textInput.value = "";
  }
}

// --- Session End / Restart ---
function showSessionEnd() {
  appSection.classList.add("hidden");
  sessionEndSection.classList.remove("hidden");
  mediaHandler.stopAudio();
  micBtn.classList.remove("active");
  voiceVisualizer.classList.remove("active");
}

function resetUI() {
  authSection.classList.remove("hidden");
  appSection.classList.add("hidden");
  sessionEndSection.classList.add("hidden");

  mediaHandler.stopAudio();
  micBtn.classList.remove("active");
  voiceVisualizer.classList.remove("active");

  chatLog.innerHTML = "";
  connectBtn.disabled = false;
  languageSelect.value = "ja";
}

restartBtn.onclick = () => {
  resetUI();
};
