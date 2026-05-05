// =========================
// CoffeeLab app.js (clean)
// =========================

// ---------- Config ----------
const API = "http://127.0.0.1:5050";
const TOKEN_KEY = "token";
const CART_KEY = "cart";

// ---------- Storage helpers ----------
const LS = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  },
  remove(key) {
    localStorage.removeItem(key);
  }
};

// ---------- API ----------
async function getJSON(url, headers = {}) {
  const res = await fetch(API + url, { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Server error");
  return data;
}

async function postJSON(url, body, headers = {}) {
  const res = await fetch(API + url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers
    },
    body: JSON.stringify(body)
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Қате.");
  return data;
}

// ---------- Auth helpers ----------
function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

function getCurrentUser() {
  return LS.get("currentUser", null);
}

function setCurrentUser(user) {
  LS.set("currentUser", user);
}

function requireAuth() {
  const token = getToken();
  if (!token) {
    window.location.href = "index.html";
    return null;
  }
  return token;
}

function showAuthMessage(text, ok = false) {
  const out = document.querySelector("#authMsg");
  if (!out) return;
  out.classList.remove("hidden");
  out.className = "notice " + (ok ? "ok" : "bad");
  out.textContent = text;
}

function clearAuthMessage() {
  const out = document.querySelector("#authMsg");
  if (!out) return;
  out.className = "notice hidden";
  out.textContent = "";
}

function updateUsersList(updatedUser) {
  // Сохраняем только currentUser, без старого users[]
  setCurrentUser(updatedUser);
}

function setUserUI() {
  const user = getCurrentUser();
  const el = document.querySelector("[data-username]");
  if (!el) return;

  let html = user ? user.name : "Гость";

  if (user && user.isCoffeeman) {
    html += ` <span class="badge" style="background:var(--accent2); color:#000; margin-left:4px;" title="Скидка 10% в корзине">🏆 Кофеман</span>`;
  }

  el.innerHTML = html;
}

async function logout() {
  const token = getToken();

  localStorage.removeItem(TOKEN_KEY);
  LS.remove("currentUser");

  try {
    if (token) {
      await postJSON("/api/logout", { token });
    }
  } catch (_) {}

  window.location.href = "index.html";
}

function redirectAfterAuth() {
  const pending = LS.get("pendingItem", null);
  if (pending) {
    const cart = LS.get(CART_KEY, []);
    const existing = cart.find(x => x.id === pending.id);
    if (existing) {
      existing.qty += pending.qty || 1;
    } else {
      cart.push({
        ...pending,
        qty: pending.qty || 1,
        cartId: crypto.randomUUID()
      });
    }
    LS.set(CART_KEY, cart);
    LS.remove("pendingItem");
    window.location.href = "cart.html";
  } else {
    window.location.href = "main.html";
  }
}

// ---------- Cart ----------
function getCart() {
  return LS.get(CART_KEY, []);
}

function setCart(items) {
  LS.set(CART_KEY, items);
  updateCartBadge();
  document.dispatchEvent(new Event("cartUpdated"));
}

function addToCart(item) {
  const cart = getCart();
  const existing = cart.find(x => x.id === item.id);

  if (existing) {
    existing.qty += 1;
  } else {
    cart.push({
      ...item,
      qty: 1,
      cartId: crypto.randomUUID()
    });
  }

  setCart(cart);
}

function removeFromCart(cartId) {
  const cart = getCart().filter(x => x.cartId !== cartId);
  setCart(cart);
}

function changeCartQty(cartId, delta) {
  const cart = getCart();
  const item = cart.find(x => x.cartId === cartId);
  if (item) {
    item.qty += delta;
    if (item.qty <= 0) {
      removeFromCart(cartId);
      return;
    }
  }
  setCart(cart);
}

function clearCart() {
  setCart([]);
}

function cartTotal() {
  return getCart().reduce((s, x) => s + (x.price * x.qty), 0);
}

function updateCartBadge() {
  const badges = document.querySelectorAll("[data-cartcount]");
  const count = getCart().reduce((s, x) => s + x.qty, 0);
  badges.forEach(el => {
    el.textContent = String(count);
  });
}

// ---------- Tools: Temperature ----------
function convertTemp(value, unit) {
  const v = Number(value);
  if (Number.isNaN(v)) return null;

  if (unit === "C") {
    const f = (v * 9 / 5) + 32;
    return { out: f, outUnit: "°F" };
  } else {
    const c = (v - 32) * 5 / 9;
    return { out: c, outUnit: "°C" };
  }
}

// ---------- Tools: Sentiment ----------
const POS = [
  "хорош", "отлич", "супер", "класс", "рад", "люблю",
  "вкусн", "прекрас", "счаст", "нрав", "божествен", "лучш"
];
const NEG = [
  "плох", "ужас", "ненав", "груст", "злю", "отврат",
  "невкусн", "разочар", "проблем", "неприят", "отстой", "кисл"
];

function detectSentiment(text) {
  const t = (text || "").toLowerCase();
  let score = 0;
  POS.forEach(w => { if (t.includes(w)) score += 1; });
  NEG.forEach(w => { if (t.includes(w)) score -= 1; });

  if (score > 0) return "Положительный";
  if (score < 0) return "Негативный";
  return "Нейтральный";
}

// ---------- Tools: checkbox download ----------
async function forceDownload(url, filename = "download") {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error("Fetch failed");
    const blob = await res.blob();

    const a = document.createElement("a");
    const objectUrl = URL.createObjectURL(blob);
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();

    URL.revokeObjectURL(objectUrl);
  } catch (e) {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.target = "_blank";
    document.body.appendChild(a);
    a.click();
    a.remove();
  }
}

// ---------- Quiz data ----------
const QUIZ = [
  {
    q: "Әлемде кофенің қай түрі ең көп таралған?",
    a: ["Робуста", "Либерика", "Арабика", "Эксцельса"],
    correct: 2
  },
  {
    q: "Аңыз бойынша, кофе қай елден шыққан?",
    a: ["Италия", "Бразилия", "Эфиопия", "Колумбия"],
    correct: 2
  },
  {
    q: "Эспрессо дегеніміз не?",
    a: ["Кофе сорты", "Қысыммен дайындау әдісі", "Кофе машинасының маркасы", "Сүт қосылған кофе сусынының атауы"],
    correct: 1
  },
  {
    q: "Қай сусын тең пропорциядағы эспрессо, ыстық сүт және сүт көбігінен тұрады?",
    a: ["Капучино", "Латте", "Американо", "Флэт уайт"],
    correct: 0
  },
  {
    q: "'Бариста' сөзі нені білдіреді?",
    a: ["Кофеханадағы бармен", "Кофе сорты", "Сүт көпіршітетін құрылғы", "Плантация иесі"],
    correct: 0
  }
];

// ---------- Catalog data ----------
const PRODUCTS = [
  { id: "c1", name: "Эспрессо", cat: "Кофе", price: 900, desc: "Классикалық қою кофе, 30 мл.", img: "https://images.unsplash.com/photo-1510591509098-f4fdc6d0ff04?w=500&q=80", isPopular: false },
  { id: "c2", name: "Капучино", cat: "Кофе", price: 1200, desc: "Қалың сүт көбігі бар эспрессо.", img: "data:image/jpeg;base64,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", isPopular: true },
  { id: "c3", name: "Латте", cat: "Кофе", price: 1300, desc: "Сүті мол нәзік кофе сусыны.", img: "https://images.unsplash.com/photo-1570968915860-54d5c301fa9f?w=500&q=80", isPopular: true },
  { id: "t1", name: "Қара шай", cat: "Шай", price: 700, desc: "Хош иісті классикалық қара шай.", img: "https://images.unsplash.com/photo-1544787219-7f47ccb76574?w=500&q=80", isPopular: false },
  { id: "t2", name: "Жасыл шай", cat: "Шай", price: 750, desc: "Антиоксиданттары бар сергітетін жасыл шай.", img: "https://images.unsplash.com/photo-1627435601361-ec25f5b1d0e5?w=500&q=80", isPopular: false },
  { id: "t3", name: "Лимон қосылған шай", cat: "Шай", price: 850, desc: "Лимон тілімі қосылған қара шай, жақсы сергітеді.", img: "data:image/jpeg;base64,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", isPopular: true },
  { id: "d1", name: "Какао", cat: "Напитки", price: 1100, desc: "Суық күндері жылытатын ыстық шоколад сусыны.", img: "https://images.unsplash.com/photo-1542990253-0d0f5be5f0ed?w=500&q=80", isPopular: false },
  { id: "d2", name: "Лимонад", cat: "Напитки", price: 1000, desc: "Жалбыз қосылған салқын үй лимонады.", img: "https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?w=500&q=80", isPopular: true },
  { id: "f1", name: "Круассан", cat: "Легкая еда", price: 800, desc: "Сары май қосылған жаңа піскен француз круассаны.", img: "https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=500&q=80", isPopular: true },
  { id: "f2", name: "Авокадо қосылған тост", cat: "Легкая еда", price: 1500, desc: "Пайдалы жеңіл тамақ: қытырлақ тост және піскен авокадо.", img: "data:image/jpeg;base64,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", isPopular: false },
  { id: "s1", name: "Чизкейк", cat: "Вкусняшки", price: 1400, desc: "Нәзік классикалық нью-йорк чизкейкі.", img: "https://images.unsplash.com/photo-1533134242443-d4fd215305ad?w=500&q=80", isPopular: true },
  { id: "s2", name: "Құймақтар", cat: "Вкусняшки", price: 900, desc: "Қойытылған сүт немесе тосап қосылған үй құймақтары.", img: "https://images.unsplash.com/photo-1528207776546-365bb710ee93?w=500&q=80", isPopular: false }
];

// ---------- Theme ----------
function initTheme() {
  const isLight = LS.get("lightMode", false);
  if (isLight) document.documentElement.classList.add("light-mode");

  const tb = document.querySelector("#themeBtn");
  if (tb) {
    tb.textContent = isLight ? "🌙" : "🌞";
    tb.addEventListener("click", () => {
      document.documentElement.classList.toggle("light-mode");
      const value = document.documentElement.classList.contains("light-mode");
      LS.set("lightMode", value);
      tb.textContent = value ? "🌙" : "🌞";
    });
  }
}

// ---------- Fitts/Hick login modal ----------
let loginErrors = 0;
let loginStartTs = null;
let tEmailStart = null;
let tEmailTotal = 0;
let tPassStart = null;
let tPassTotal = 0;
let pendingRedirect = null;

function now() {
  return performance.now();
}

function hickMs(nChoices) {
  const a = 200, b = 80;
  return Math.round(a + b * Math.log2(nChoices + 1));
}

function fittsMs(D, W) {
  const a = 60, b = 90;
  return Math.round(a + b * Math.log2(D / W + 1));
}

function openLoginBanner() {
  document.getElementById("lhModal")?.classList.remove("hidden");
}

function closeLoginBanner() {
  document.getElementById("lhModal")?.classList.add("hidden");
}

function fillLoginBanner() {
  const totalSec  = loginStartTs ? ((now() - loginStartTs) / 1000) : 0;
  const emailSec  = tEmailTotal / 1000;
  const passSec   = tPassTotal  / 1000;

  const slow = emailSec >= passSec
    ? `Email өрісі — ${emailSec.toFixed(2)} сек`
    : `Пароль өрісі — ${passSec.toFixed(2)} сек`;

  const fitts = fittsMs(350, 120);
  const hick  = hickMs(5);

  const set = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };

  set("lhTotal",     totalSec.toFixed(2) + " сек");
  set("lhErrCount",  String(loginErrors));
  set("lhEmailTime", emailSec.toFixed(2) + " сек");
  set("lhPassTime",  passSec.toFixed(2)  + " сек");
  set("lhSlow",      slow);
  set("lhFitts",     fitts + " ms");
  set("lhHick",      hick  + " ms");
}

// ---------- Optional avatar ----------
async function loadNavAvatar() {
  const navImg = document.getElementById("navAvatar");
  const navDefault = document.getElementById("navAvatarDefault");
  if (!navImg) return;

  const token = getToken();
  if (!token) return;

  try {
    const data = await getJSON("/api/me", {
      "Authorization": "Bearer " + token
    });

    if (data.ok && data.avatar_url) {
      navImg.src = API + data.avatar_url + "?t=" + Date.now();
      navImg.style.display = "block";
      if (navDefault) navDefault.style.display = "none";
    }
  } catch (_) {}
}

// ---------- DOM Ready ----------
document.addEventListener("DOMContentLoaded", () => {
  initTheme();
  updateCartBadge();
  setUserUI();

  // logout buttons
  document.querySelectorAll("[data-logout]").forEach(btn => {
    btn.addEventListener("click", logout);
  });

  document.getElementById("logoutBtn")?.addEventListener("click", logout);

  // login banner modal close
  document.getElementById("lhOk")?.addEventListener("click", () => {
    closeLoginBanner();
    if (pendingRedirect) {
      window.location.href = pendingRedirect;
      pendingRedirect = null;
    }
  });

  // focus timing for login fields
  const loginEmail = document.getElementById("loginEmail");
  const loginPass = document.getElementById("loginPass");

  loginEmail?.addEventListener("focus", () => {
    // ✅ Жалпы таймерді бірінші басқанда іске қосамыз
    if (loginStartTs === null) loginStartTs = now();
    tEmailStart = now();
  }, { passive: true });

  loginEmail?.addEventListener("blur", () => {
    if (tEmailStart != null) tEmailTotal += (now() - tEmailStart);
    tEmailStart = null;
  }, { passive: true });

  loginPass?.addEventListener("focus", () => {
    if (loginStartTs === null) loginStartTs = now();
    tPassStart = now();
  }, { passive: true });

  loginPass?.addEventListener("blur", () => {
    if (tPassStart != null) tPassTotal += (now() - tPassStart);
    tPassStart = null;
  }, { passive: true });

  // ---------- AUTH PAGE ----------
  const authContainer = document.querySelector("#authContainer");
  if (authContainer) {
    const showLogin = document.querySelector("#showLogin");
    const showReg = document.querySelector("#showReg");
    const tabLogin = document.querySelector("#tabLogin");
    const tabReg = document.querySelector("#tabReg");

    const switchTab = (isLogin) => {
      if (isLogin) {
        tabLogin?.classList.remove("hidden");
        tabReg?.classList.add("hidden");
        showLogin?.classList.add("active");
        showReg?.classList.remove("active");
      } else {
        tabReg?.classList.remove("hidden");
        tabLogin?.classList.add("hidden");
        showReg?.classList.add("active");
        showLogin?.classList.remove("active");
      }
      clearAuthMessage();
    };

    showLogin?.addEventListener("click", () => switchTab(true));
    showReg?.addEventListener("click", () => switchTab(false));

    // register
    document.querySelector("#registerForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearAuthMessage();

      const name = document.querySelector("#regName")?.value.trim() || "";
      const email = document.querySelector("#regEmail")?.value.trim() || "";
      const password = document.querySelector("#regPass")?.value || "";

      if (!name || !email || !password) {
        showAuthMessage("Барлық өрістерді толтырыңыз.");
        return;
      }

      try {
        const data = await postJSON("/api/register", { name, email, password });

        localStorage.setItem(TOKEN_KEY, data.token);
        setCurrentUser({
          name: data.name,
          email: data.email,
          role: data.role || "client",
          isCoffeeman: false
        });

        showAuthMessage("Тіркелу сәтті аяқталды!", true);
        setTimeout(() => {
          redirectAfterAuth();
        }, 700);
      } catch (err) {
        showAuthMessage(err.message || "Тіркелу қатесі.");
      }
    });

    // login
    document.querySelector("#loginForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearAuthMessage();

      // blur өрістерді — blur уақытын дұрыс есептеу үшін
      loginEmail?.blur();
      loginPass?.blur();

      // Егер пайдаланушы фокус жасамай submit басса — таймерді бастаймыз
      if (loginStartTs === null) loginStartTs = now();

      const email = loginEmail?.value.trim() || "";
      const password = loginPass?.value || "";

      let localErr = 0;
      if (!email || !email.includes("@")) localErr++;
      if (!password || password.length < 4) localErr++;

      if (localErr > 0) {
        loginErrors += localErr;
        showAuthMessage("Email немесе пароль қате толтырылған.");
        return;
      }

      try {
        const data = await postJSON("/api/login", { email, password });

        localStorage.setItem(TOKEN_KEY, data.token);
        setCurrentUser({
          name: data.name,
          email: data.email,
          role: data.role || "client",
          isCoffeeman: getCurrentUser()?.isCoffeeman || false
        });

        // ✅ Баннерді толтырып көрсетеміз, OK басқанда main.html-ге өтеді
        pendingRedirect = "main.html";
        fillLoginBanner();
        openLoginBanner();

      } catch (err) {
        loginErrors += 1;
        showAuthMessage(err.message || "Кіру қатесі.");
      }
    });
  }

  // ---------- CATALOG PAGE ----------
  const catalogGrid = document.querySelector("#catalogGrid");
  if (catalogGrid) {
    requireAuth();

    const renderProducts = (filterCat = "Барлығы") => {
      catalogGrid.innerHTML = "";
      const filtered = filterCat === "Барлығы"
        ? PRODUCTS
        : PRODUCTS.filter(p => p.cat === filterCat);

      filtered.forEach(p => {
        const div = document.createElement("div");
        div.className = "card product";

        let tagsHtml = `<span class="tag">${p.cat}</span>`;
        if (p.isPopular) {
          tagsHtml += `<span class="tag popular" style="margin-left:6px;">⭐ Танымал таңдау</span>`;
        }

        div.innerHTML = `
          <div class="product-img" style="background-image:url('${p.img}')">
            <div class="overlay">
              <p>${p.desc}</p>
            </div>
          </div>
          <div class="product-info">
            <div class="top">
              <h3>${p.name}</h3>
              <div style="display:flex;">${tagsHtml}</div>
            </div>
            <div class="row" style="align-items:center; margin-top:10px;">
              <div class="price">${p.price} ₸</div>
              <button class="btn btn-sm" data-add="${p.id}" data-name="${p.name}" data-price="${p.price}">Себетке</button>
            </div>
          </div>
        `;
        catalogGrid.appendChild(div);
      });

      catalogGrid.querySelectorAll("[data-add]").forEach(btn => {
        btn.addEventListener("click", () => {
          const id = btn.getAttribute("data-add");
          const name = btn.getAttribute("data-name");
          const price = Number(btn.getAttribute("data-price"));

          addToCart({ id, name, price });

          btn.textContent = "Қосылды!";
          btn.classList.add("ok");
          setTimeout(() => {
            btn.textContent = "Себетке";
            btn.classList.remove("ok");
          }, 1000);
        });
      });
    };

    document.querySelectorAll(".cat-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".cat-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        renderProducts(btn.getAttribute("data-cat"));
      });
    });

    renderProducts();

    const renderMiniCart = () => {
      const box = document.querySelector("#miniCartList");
      if (!box) return;

      const items = getCart();
      box.innerHTML = "";

      if (items.length === 0) {
        box.innerHTML = `<div class="muted small" style="margin-top:8px;">Себет бос</div>`;
        return;
      }

      items.forEach(x => {
        const div = document.createElement("div");
        div.className = "mini-cart-item";
        div.innerHTML = `<span>${x.name} x${x.qty}</span> <b>${(x.price * x.qty)} ₸</b>`;
        box.appendChild(div);
      });
    };

    renderMiniCart();
    document.addEventListener("cartUpdated", renderMiniCart);

    const toggleBrew = document.querySelector("#toggleBrew");
    toggleBrew?.addEventListener("click", () => {
      document.querySelector("#brewWidget")?.classList.toggle("hidden");
    });

    const tForm = document.querySelector("#tempFormCat");
    tForm?.addEventListener("submit", (e) => {
      e.preventDefault();

      const val = document.querySelector("#tempValueCat")?.value;
      const unit = document.querySelector("#tempUnitCat")?.value;
      const res = convertTemp(val, unit);
      const out = document.querySelector("#tempOutCat");

      if (!out) return;
      out.classList.remove("hidden");

      if (!res) {
        out.className = "notice bad";
        out.textContent = "Қате: жарамсыз сан енгізілді.";
      } else {
        out.className = "notice ok";
        out.textContent = `${res.out.toFixed(1)} ${res.outUnit}`;
      }
    });
  }

  // ---------- CART PAGE ----------
  const cartBox = document.querySelector("#cartList");
  if (cartBox) {
    requireAuth();

    const renderCart = () => {
      const items = getCart();
      const user = getCurrentUser();

      cartBox.innerHTML = "";

      const actions = document.querySelector("#cartActions");
      if (items.length === 0) {
        cartBox.innerHTML = `<div class="notice">Себет бос. Каталогқа өтіп, сусындар немесе тағамдар қосыңыз.</div>`;
        if (actions) actions.style.display = "none";
      } else {
        if (actions) actions.style.display = "block";

        items.forEach(x => {
          const div = document.createElement("div");
          div.className = "cart-item";
          div.innerHTML = `
            <div class="meta">
              <b>${x.name}</b>
              <span>${x.price} ₸ x ${x.qty} = ${x.price * x.qty} ₸</span>
            </div>
            <div style="display:flex; gap:6px; align-items:center;">
              <button class="btn-ghost btn-sm" data-min="${x.cartId}">-</button>
              <span style="width:20px;text-align:center;">${x.qty}</span>
              <button class="btn-ghost btn-sm" data-plus="${x.cartId}">+</button>
              <button class="btn-danger btn-sm" style="margin-left:8px;" data-remove="${x.cartId}">×</button>
            </div>
          `;
          cartBox.appendChild(div);
        });
      }

      let total = cartTotal();
      const discountEl = document.querySelector("#discountRow");

      if (user?.isCoffeeman && total > 0) {
        const disc = total * 0.1;
        total -= disc;
        if (discountEl) {
          discountEl.innerHTML = `<span style="color:var(--accent2)">Алақай! Сіз Кофеман жеңілдігін (10%) қолдандыңыз: -${disc.toFixed(0)} ₸</span>`;
        }
      } else {
        if (discountEl) {
          discountEl.innerHTML = user?.isCoffeeman
            ? `<span class="muted small">Пайдаланылмаған 10% Кофеман жеңілдігі (тауарлар қосыңыз)</span>`
            : "";
        }
      }

      const totalEl = document.querySelector("#totalSum");
      if (totalEl) totalEl.textContent = total.toFixed(0) + " ₸";

      cartBox.querySelectorAll("[data-remove]").forEach(b => {
        b.addEventListener("click", () => {
          removeFromCart(b.getAttribute("data-remove"));
          renderCart();
        });
      });

      cartBox.querySelectorAll("[data-plus]").forEach(b => {
        b.addEventListener("click", () => {
          changeCartQty(b.getAttribute("data-plus"), 1);
          renderCart();
        });
      });

      cartBox.querySelectorAll("[data-min]").forEach(b => {
        b.addEventListener("click", () => {
          changeCartQty(b.getAttribute("data-min"), -1);
          renderCart();
        });
      });
    };

    renderCart();

    document.querySelector("#clearCart")?.addEventListener("click", () => {
      clearCart();
      renderCart();
    });

    const paySelect = document.querySelector("#payMethod");
    const payArea = document.querySelector("#payArea");

    const updatePayArea = () => {
      if (!paySelect || !payArea) return;
      const val = paySelect.value;

      if (val === "Card") {
        payArea.innerHTML = `
          <div class="row" style="margin-top:10px;">
            <input type="text" placeholder="карта номері (не настоящий!)" maxlength="16" required>
            <input type="text" placeholder="MM/YY" maxlength="5" style="max-width:100px;" required>
            <input type="text" placeholder="CVC" maxlength="3" style="max-width:80px;" required>
          </div>
        `;
      } else if (val === "QR") {
        payArea.innerHTML = `
          <div style="margin-top:10px; text-align:center;">
            <img src="https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=CoffeeLabPayment" style="border-radius:12px; border:2px solid var(--border);" alt="QR">
            <div class="small muted" style="margin-top:8px;">Отсканируйте код в приложении банка</div>
          </div>
        `;
      } else {
        payArea.innerHTML = `
          <div class="notice ok" style="margin-top:10px;">
            Вы сможете оплатить заказ наличными на кассе, когда он будет готов.
          </div>
        `;
      }
    };

    paySelect?.addEventListener("change", updatePayArea);
    updatePayArea();

    document.querySelector("#placeOrder")?.addEventListener("click", async () => {
      const items = getCart();
      if (items.length === 0) return;

      if (paySelect?.value === "Card") {
        const inputs = payArea?.querySelectorAll("input") || [];
        for (const i of inputs) {
          if (!i.value) {
            alert("Заполните тестовые данные карты!");
            return;
          }
        }
      }

      // optional: send order to backend
      try {
        const token = getToken();
        if (token) {
          const payload = {
            items: items.map(i => ({
              product_id: Number(String(i.id).replace(/\D/g, "")) || 1,
              quantity: i.qty
            }))
          };

          await fetch(API + "/api/orders", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": "Bearer " + token
            },
            body: JSON.stringify(payload)
          }).catch(() => null);
        }
      } catch (_) {}

      clearCart();

      document.querySelector(".catalog-header")?.style.setProperty("display", "none");
      const cartRoot = document.querySelector(".container");
      if (!cartRoot) return;

      const successDiv = document.createElement("div");
      successDiv.className = "card";
      successDiv.style.textAlign = "center";
      successDiv.style.marginTop = "40px";
      successDiv.style.padding = "40px";
      successDiv.innerHTML = `
        <h1 style="font-size:48px; margin-bottom:10px;">🎉</h1>
        <h2>Оплата прошла успешно!</h2>
        <p class="muted">Ваш заказ принят в работу. Бариста уже готовит ваши напитки.</p>
        <p style="margin-top:20px; font-weight:600; color:var(--accent);">Номер заказа: #${Math.floor(Math.random() * 9000) + 1000}</p>
        <div style="margin-top:30px;">
          <a href="main.html" class="btn">Вернуться в каталог</a>
        </div>
      `;
      cartRoot.appendChild(successDiv);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  // ---------- TOOLS PAGE ----------
  const toolsRoot = document.querySelector("#toolsRoot");
  if (toolsRoot) {
    requireAuth();

    document.querySelector("#sentForm")?.addEventListener("submit", (e) => {
      e.preventDefault();

      const text = document.querySelector("#sentText")?.value || "";
      const mood = detectSentiment(text);
      const a = document.querySelector("#followA")?.value.trim() || "";
      const out = document.querySelector("#sentOut");

      if (!out) return;
      out.classList.remove("hidden");

      if (mood === "Положительный") {
        out.className = "notice ok";
        out.innerHTML = `<b>Спасибо за теплый отзыв! ❤️</b><br>Мы рады, что вам понравилось. Ваше пожелание: <i>"${a || "—"}"</i> передано нашим бариста.`;
      } else if (mood === "Негативный") {
        out.className = "notice bad";
        out.innerHTML = `<b>Нам очень жаль... 😔</b><br>Мы учтем вашу критику, чтобы стать лучше. Пожелание: <i>"${a || "—"}"</i> передано управляющему.`;
      } else {
        out.className = "notice";
        out.innerHTML = `<b>Спасибо за отзыв! ☕</b><br>Мы всегда рады обратной связи. Пожелание: <i>"${a || "—"}"</i> учтено.`;
      }
    });

    document.querySelector("#downloadForm")?.addEventListener("change", (e) => {
      const target = e.target;
      if (target && target.matches("input[type=checkbox][data-url]") && target.checked) {
        const url = target.getAttribute("data-url");
        const name = target.getAttribute("data-fn") || "file";
        forceDownload(url, name);
      }
    });

    const quizBox = document.querySelector("#quizBox");
    if (quizBox) {
      quizBox.innerHTML = QUIZ.map((item, idx) => {
        const opts = item.a.map((txt, j) => `
          <label class="opt">
            <input type="radio" name="q${idx}" value="${j}" required>
            <span>${txt}</span>
          </label>
        `).join("");

        return `
          <div class="quiz-q" data-q="${idx}">
            <b>${idx + 1}) ${item.q}</b>
            <div class="small muted" style="margin-bottom:8px">Выберите один вариант:</div>
            ${opts}
          </div>
        `;
      }).join("");

      document.querySelector("#quizForm")?.addEventListener("submit", (e) => {
        e.preventDefault();
        let correct = 0;

        QUIZ.forEach((item, idx) => {
          const block = document.querySelector(`.quiz-q[data-q="${idx}"]`);
          block?.classList.remove("correct", "wrong");

          const chosen = document.querySelector(`input[name="q${idx}"]:checked`);
          const val = chosen ? Number(chosen.value) : -1;

          if (val === item.correct) {
            correct++;
            block?.classList.add("correct");
          } else {
            block?.classList.add("wrong");
          }
        });

        const out = document.querySelector("#quizOut");
        const user = getCurrentUser();

        if (!out || !user) return;
        out.classList.remove("hidden");

        if (correct >= 4) {
          out.className = "notice ok";
          let msg = `<b>Поздравляем! 🎉</b><br>Ваш результат: ${correct} из ${QUIZ.length}.`;

          if (!user.isCoffeeman) {
            user.isCoffeeman = true;
            updateUsersList(user);
            setUserUI();
            msg += `<br><br><span style="color:var(--accent2); font-weight:bold;">Сізге "Кофеман" мәртебесі берілді! Енді сізде себетте тұрақты 10% жеңілдік бар.</span>`;
          } else {
            msg += `<br>Вы уже являетесь Кофеманом!`;
          }

          out.innerHTML = msg;
        } else {
          out.className = "notice bad";
          out.innerHTML = `Ваш результат: ${correct} из ${QUIZ.length}.<br>Для статуса "Кофеман" нужно ответить минимум на 4 вопроса. Попробуйте еще раз!`;
        }
      });

      document.querySelector("#quizForm")?.addEventListener("reset", () => {
        QUIZ.forEach((item, idx) => {
          const block = document.querySelector(`.quiz-q[data-q="${idx}"]`);
          block?.classList.remove("correct", "wrong");
        });
        document.querySelector("#quizOut")?.classList.add("hidden");
      });
    }
  }

  // optional avatar after page load
  window.addEventListener("load", loadNavAvatar);
});




// CHAT BOT — ai.js арқылы басқарылады
// Дауыс тану (voice input) ғана осында қалады

document.addEventListener("DOMContentLoaded", () => {
  const chatbotRoot = document.querySelector("#chatbotRoot");
  if (!chatbotRoot) return;

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const voiceBtn    = document.querySelector("#voiceBtn");
  const voiceStatus = document.querySelector("#voiceStatus");
  const chatInput   = document.querySelector("#chatInput");

  if (SpeechRecognition && voiceBtn) {
    const recognition = new SpeechRecognition();
    recognition.lang = "ru-RU";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    voiceBtn.addEventListener("click", () => {
      try {
        recognition.start();
        if (voiceStatus) voiceStatus.textContent = "Тыңдап тұрмын...";
      } catch (_) {
        if (voiceStatus) voiceStatus.textContent = "Дауыс тануды бастау мүмкін болмады.";
      }
    });

    recognition.onresult = (event) => {
      const transcript = event.results[0][0].transcript;
      if (chatInput) chatInput.value = transcript;
      if (voiceStatus) voiceStatus.textContent = "Дауыс мәтінге айналдырылды.";
    };

    recognition.onerror = () => {
      if (voiceStatus) voiceStatus.textContent = "Дауыс тану кезінде қате болды.";
    };

    recognition.onend = () => {
      setTimeout(() => {
        if (voiceStatus) voiceStatus.textContent = "";
      }, 1500);
    };
  }
});