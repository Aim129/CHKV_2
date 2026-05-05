// =========================
// CoffeeLab AI Chatbot
// Groq API арқылы жұмыс жасайды (тегін, жылдам)
// =========================

const CHAT_HISTORY_KEY = "coffeelab_chat_history";
const GROQ_API_KEY     = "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";
const GROQ_URL         = "https://api.groq.com/openai/v1/chat/completions";

const SYSTEM_PROMPT = `Сен CoffeeLab кофеханасының AI көмекшісісің.
Міндетің:
- Кофе, шай, лимонад, тамақ және десерттер туралы сұрақтарға жауап беру
- Мәзір бағалары туралы ақпарат беру:
  Эспрессо 900₸, Капучино 1200₸, Латте 1300₸, Американо 1000₸,
  Қара шай 700₸, Жасыл шай 750₸, Лимон шайы 850₸, Какао 1100₸,
  Лимонад 1000₸, Круассан 800₸, Авокадо тост 1500₸, Чизкейк 1400₸, Құймақ 900₸
- Кофе дайындау, пайдасы туралы кеңес беру
- Тапсырыс беруге көмектесу

Жауаптарың қысқа (1-3 сөйлем), достық және нақты болсын.
Қазақша сөйлессе — қазақша, орысша — орысша жауап бер.
Кофехана тақырыбына байланысты емес сұрақты — сыпайы бағыттай бер.`;

// Тарихты жүктеу
let chatHistory = [];
try {
  chatHistory = JSON.parse(localStorage.getItem(CHAT_HISTORY_KEY) || "[]");
} catch {
  chatHistory = [];
}

// DOM элементтері
const chatMessages = document.getElementById("chatMessages");
const chatInput    = document.getElementById("chatInput");
const sendBtn      = document.getElementById("ai-send");
const clearBtn     = document.getElementById("ai-clear");

// Хабарламаны көрсету
function renderMessage(role, text, animate = false) {
  if (!chatMessages) return;

  const wrap = document.createElement("div");
  wrap.style.cssText = `
    display: flex;
    justify-content: ${role === "user" ? "flex-end" : "flex-start"};
    margin-bottom: 10px;
    ${animate ? "opacity:0; transform:translateY(8px); transition:opacity 0.3s,transform 0.3s;" : ""}
  `;

  const bubble = document.createElement("div");
  bubble.style.cssText = `
    max-width: 78%;
    padding: 10px 14px;
    border-radius: ${role === "user" ? "16px 16px 4px 16px" : "16px 16px 16px 4px"};
    font-size: 14px;
    line-height: 1.6;
    word-break: break-word;
    background: ${role === "user" ? "var(--accent, #f59e0b)" : "var(--box-bg, #2a2a3e)"};
    color: ${role === "user" ? "#000" : "var(--text, #eee)"};
    border: ${role === "user" ? "none" : "1px solid var(--border, #444)"};
    box-shadow: 0 2px 8px rgba(0,0,0,0.15);
  `;
  bubble.textContent = text;
  wrap.appendChild(bubble);
  chatMessages.appendChild(wrap);

  if (animate) {
    requestAnimationFrame(() => {
      wrap.style.opacity   = "1";
      wrap.style.transform = "translateY(0)";
    });
  }

  chatMessages.scrollTop = chatMessages.scrollHeight;
}

// Typing индикаторы
function showTyping() {
  if (document.getElementById("typingIndicator")) return;

  if (!document.getElementById("dotAnimStyle")) {
    const style = document.createElement("style");
    style.id = "dotAnimStyle";
    style.textContent = `
      .dot-anim {
        display: inline-block;
        opacity: 0.3;
        font-size: 10px;
        animation: dotPulse 1s infinite;
        margin: 0 1px;
        color: var(--accent, #f59e0b);
      }
      @keyframes dotPulse {
        0%, 100% { opacity: 0.3; transform: scale(1); }
        50%       { opacity: 1;   transform: scale(1.4); }
      }
    `;
    document.head.appendChild(style);
  }

  const wrap = document.createElement("div");
  wrap.id = "typingIndicator";
  wrap.style.cssText = "display:flex; justify-content:flex-start; margin-bottom:10px;";

  const bubble = document.createElement("div");
  bubble.style.cssText = `
    padding: 10px 16px;
    border-radius: 16px 16px 16px 4px;
    background: var(--box-bg, #2a2a3e);
    border: 1px solid var(--border, #444);
  `;
  bubble.innerHTML =
    `<span class="dot-anim">●</span>` +
    `<span class="dot-anim" style="animation-delay:.2s">●</span>` +
    `<span class="dot-anim" style="animation-delay:.4s">●</span>`;

  wrap.appendChild(bubble);
  chatMessages.appendChild(wrap);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

function hideTyping() {
  document.getElementById("typingIndicator")?.remove();
}

// Тарихты жүктеу және сақтау
function renderAllHistory() {
  if (!chatMessages) return;
  chatMessages.innerHTML = "";

  if (chatHistory.length === 0) {
    renderMessage("bot", "Сәлем! Мен CoffeeLab AI көмекшісімін ☕ Кофе, мәзір немесе тапсырыс туралы сұрақ қойыңыз!");
    return;
  }

  chatHistory.forEach(msg => {
    renderMessage(msg.role === "user" ? "user" : "bot", msg.content);
  });
}

function saveHistory() {
  try {
    localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(chatHistory.slice(-30)));
  } catch {
    localStorage.removeItem(CHAT_HISTORY_KEY);
  }
}

// Groq API
async function askGroq(userMessage) {
  chatHistory.push({ role: "user", content: userMessage });
  saveHistory();

  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...chatHistory.slice(-10).map(m => ({
      role: m.role === "bot" || m.role === "assistant" ? "assistant" : "user",
      content: m.content
    }))
  ];

  const response = await fetch(GROQ_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer " + GROQ_API_KEY
    },
    body: JSON.stringify({
      model: "llama-3.3-70b-versatile",
      messages: messages,
      max_tokens: 500,
      temperature: 0.7
    })
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error?.message || `HTTP ${response.status}`);
  }

  const reply = data.choices?.[0]?.message?.content?.trim() || "Жауап алынбады.";

  chatHistory.push({ role: "assistant", content: reply });
  saveHistory();

  return reply;
}

// Хабарлама жіберу
async function sendMessage() {
  const text = chatInput?.value.trim();
  if (!text) return;

  chatInput.value    = "";
  chatInput.disabled = true;
  if (sendBtn) sendBtn.disabled = true;

  renderMessage("user", text, true);
  showTyping();

  try {
    const reply = await askGroq(text);
    hideTyping();
    renderMessage("bot", reply, true);
  } catch (err) {
    hideTyping();
    console.error("CoffeeLab AI error:", err);

    let errorText = "Кешіріңіз, қазір жауап беру мүмкін болмады. Кейінірек қайталаңыз 🙏";
    if (err.message?.includes("401")) {
      errorText = "API кілті дұрыс емес.";
    } else if (err.message?.includes("429")) {
      errorText = "Сұраныс тым көп. Бірнеше секунд күтіп, қайталаңыз.";
    }

    renderMessage("bot", errorText, true);
  } finally {
    chatInput.disabled = false;
    if (sendBtn) sendBtn.disabled = false;
    chatInput.focus();
  }
}

// Инициализация
document.addEventListener("DOMContentLoaded", () => {
  renderAllHistory();

  sendBtn?.addEventListener("click", sendMessage);

  chatInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  });

  clearBtn?.addEventListener("click", () => {
    chatHistory = [];
    saveHistory();
    chatMessages.innerHTML = "";
    renderMessage("bot", "Чат тазартылды. Жаңа сұрақ қойыңыз! ☕");
  });
});