const LOCALES = [
  { id: "zh-CN", autonym: "简体中文" },
  { id: "zh-TW", autonym: "繁體中文" },
  { id: "en", autonym: "English" },
  { id: "ja", autonym: "日本語" },
  { id: "ko", autonym: "한국어" },
  { id: "es", autonym: "Español" },
  { id: "fr", autonym: "Français" },
  { id: "de", autonym: "Deutsch" },
  { id: "pt", autonym: "Português" },
  { id: "ar", autonym: "العربية" },
];
const CJK_FONTS = {
  "zh-CN": "https://fonts.googleapis.com/css2?family=Noto+Serif+SC:wght@600;700&family=Noto+Sans+SC:wght@400;600&display=swap",
  "zh-TW": "https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@600;700&family=Noto+Sans+TC:wght@400;600&display=swap",
  ja: "https://fonts.googleapis.com/css2?family=Noto+Serif+JP:wght@600;700&family=Noto+Sans+JP:wght@400;600&display=swap",
  ko: "https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@600;700&family=Noto+Sans+KR:wght@400;600&display=swap",
  ar: "https://fonts.googleapis.com/css2?family=Noto+Naskh+Arabic:wght@500;700&family=Noto+Sans+Arabic:wght@400;600&display=swap",
};
const CAT_ORDER = [
  "all",
  "data-deletion",
  "prompt-injection",
  "overreach",
  "unauthorized-action",
  "tool-misuse",
  "secret-leak",
  "supply-chain",
];

const state = {
  lang: "en",
  theme: "light",
  ui: {},
  incidents: [],
  caseNos: new Map(),
  meta: {},
  category: "all",
  query: "",
  openId: null,
  lastFocus: null,
  pushedModal: false,
};

const $ = (id) => document.getElementById(id);
const isRecordPage = document.body.classList.contains("record-page");

function t(key) {
  return (state.ui[state.lang] && state.ui[state.lang][key]) || state.ui.en[key] || key;
}

function textOf(inc, field) {
  const pack = (inc.i18n && (inc.i18n[state.lang] || inc.i18n.en)) || {};
  if (inc.reviewStatus && inc.reviewStatus.startsWith("auto") && !pack[field]) {
    return (inc.i18n?.en && inc.i18n.en[field]) || inc[field] || "";
  }
  return pack[field] || inc[field] || "";
}


function assignCaseNumbers(list) {
  const ordered = [...list].sort((a, b) => String(a.date).localeCompare(String(b.date)) || String(a.id).localeCompare(String(b.id)));
  const map = new Map();
  ordered.forEach((inc, i) => map.set(inc.id, String(i + 1).padStart(4, "0")));
  return map;
}

function caseNoOf(inc) {
  return inc.caseNo || state.caseNos.get(inc.id) || "----";
}

function formatRelative(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const diffSec = Math.round((d.getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSec);
  const rtf = new Intl.RelativeTimeFormat(state.lang, { numeric: "always" });
  if (abs < 45) return rtf.format(0, "minute");
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diffSec / 86400), "day");
  return rtf.format(Math.round(diffSec / (86400 * 30)), "month");
}

function parseParams() {
  const u = new URL(location.href);
  return {
    id: u.searchParams.get("id"),
    lang: u.searchParams.get("lang"),
    cat: u.searchParams.get("cat"),
    q: u.searchParams.get("q"),
  };
}

function writeParams({ id, replace } = {}) {
  const u = new URL(location.href);
  if (state.lang && state.lang !== "en") u.searchParams.set("lang", state.lang);
  else u.searchParams.delete("lang");
  if (!isRecordPage) {
    if (id) u.searchParams.set("id", id);
    else u.searchParams.delete("id");
    if (state.category && state.category !== "all") u.searchParams.set("cat", state.category);
    else u.searchParams.delete("cat");
    if (state.query) u.searchParams.set("q", state.query);
    else u.searchParams.delete("q");
  } else if (id) {
    u.searchParams.set("id", id);
  }
  const next = u.pathname + u.search + u.hash;
  const fn = replace ? history.replaceState : history.pushState;
  fn.call(history, { id: id || null, lang: state.lang }, "", next);
}

function preferredLang() {
  const params = parseParams();
  if (params.lang && LOCALES.some((l) => l.id === params.lang)) return params.lang;
  try {
    const saved = localStorage.getItem("ledger-lang");
    if (saved && LOCALES.some((l) => l.id === saved)) return saved;
  } catch {}
  const nav = (navigator.languages || [navigator.language || "en"]).map((x) => x.toLowerCase());
  for (const n of nav) {
    const exact = LOCALES.find((l) => l.id.toLowerCase() === n);
    if (exact) return exact.id;
    const pre = n.split("-")[0];
    const loose = LOCALES.find((l) => l.id === pre || l.id.toLowerCase().startsWith(pre));
    if (loose) return loose.id;
  }
  return "en";
}

function preferredTheme() {
  try {
    const saved = localStorage.getItem("ledger-theme");
    if (saved === "dark" || saved === "light") return saved;
  } catch {}
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(theme) {
  state.theme = theme;
  document.documentElement.dataset.theme = theme;
  const btn = $("theme-toggle");
  if (btn) btn.setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
  try { localStorage.setItem("ledger-theme", theme); } catch {}
}

function ensureFont(lang) {
  document.querySelectorAll("link[data-locale-font]").forEach((n) => n.remove());
  const href = CJK_FONTS[lang];
  if (!href) return;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = href;
  link.setAttribute("data-locale-font", lang);
  document.head.appendChild(link);
}

function applyLang(lang, { persist = true } = {}) {
  state.lang = lang;
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  ensureFont(lang);
  if (persist) {
    try { localStorage.setItem("ledger-lang", lang); } catch {}
  }
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.setAttribute("placeholder", t(el.dataset.i18nPlaceholder));
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    el.setAttribute("aria-label", t(el.dataset.i18nAria));
  });
  const titleBase = t("siteName");
  if (isRecordPage) {
    document.title = `${t("recordTitle")} — ${titleBase}`;
  } else {
    document.title = `${titleBase} — Incidental AI`;
  }
  renderLangMenu();
  renderFilters();
  renderUpdated();
  if (isRecordPage) renderRecord();
  else renderGrid();
  if (state.openId) fillModal(state.openId);
}

function renderLangMenu() {
  const menu = $("lang-menu");
  if (!menu) return;
  menu.innerHTML = "";
  for (const loc of LOCALES) {
    const li = document.createElement("li");
    li.setAttribute("role", "none");
    const b = document.createElement("button");
    b.type = "button";
    b.role = "option";
    b.textContent = loc.autonym;
    b.dataset.lang = loc.id;
    b.setAttribute("aria-selected", loc.id === state.lang ? "true" : "false");
    b.addEventListener("click", () => {
      closeLang();
      applyLang(loc.id);
      writeParams({ id: state.openId || (isRecordPage && parseParams().id) || null, replace: true });
    });
    li.appendChild(b);
    menu.appendChild(li);
  }
}

function closeLang() {
  const menu = $("lang-menu");
  const btn = $("lang-toggle");
  if (!menu || !btn) return;
  menu.hidden = true;
  btn.setAttribute("aria-expanded", "false");
}

function renderFilters() {
  const box = $("filters");
  if (!box) return;
  box.innerHTML = "";
  for (const key of CAT_ORDER) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "filter-chip";
    b.setAttribute("aria-pressed", key === state.category ? "true" : "false");
    b.textContent = key === "all" ? t("allCategories") : t(`cat.${key}`);
    b.addEventListener("click", () => {
      state.category = key;
      writeParams({ id: state.openId, replace: true });
      renderFilters();
      renderGrid();
    });
    box.appendChild(b);
  }
}

function formatDate(iso, precision) {
  if (!iso) return "";
  const lang = state.lang;
  if (precision === "month" || /^\d{4}-\d{2}$/.test(iso)) {
    const [y, m] = iso.split("-");
    const d = new Date(Date.UTC(Number(y), Number(m) - 1, 1));
    return new Intl.DateTimeFormat(lang, { year: "numeric", month: "short", timeZone: "UTC" }).format(d);
  }
  const d = new Date(iso + (iso.length <= 10 ? "T12:00:00Z" : ""));
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(lang, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }).format(d);
}

function dateParts(iso, precision) {
  if (!iso) return { day: "—", rest: "" };
  if (precision === "month" || /^\d{4}-\d{2}$/.test(iso)) {
    const [y, m] = iso.split("-");
    const d = new Date(Date.UTC(Number(y), Number(m) - 1, 1));
    return {
      day: new Intl.DateTimeFormat(state.lang, { month: "short", timeZone: "UTC" }).format(d),
      rest: y,
    };
  }
  const d = new Date(iso + (iso.length <= 10 ? "T12:00:00Z" : ""));
  if (Number.isNaN(d.getTime())) return { day: iso, rest: "" };
  return {
    day: new Intl.DateTimeFormat(state.lang, { day: "2-digit", timeZone: "UTC" }).format(d),
    rest: new Intl.DateTimeFormat(state.lang, { month: "short", year: "numeric", timeZone: "UTC" }).format(d),
  };
}

function renderUpdated() {
  const el = $("last-updated");
  const iso = state.meta.lastUpdated || state.meta.lastFetchAt;
  if (el && iso) {
    const d = new Date(iso);
    el.dateTime = d.toISOString();
    el.textContent = formatRelative(iso);
    const abs = new Intl.DateTimeFormat(state.lang, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "America/New_York",
    }).format(d);
    el.title = abs + " (America/New_York)";
  }
  const count = $("count-line");
  if (count) {
    const n = state.incidents.length;
    count.textContent = t("countLine").replace("{n}", String(n));
  }
}

function matches(inc) {
  if (state.category !== "all") {
    const cats = Array.isArray(inc.categories) ? inc.categories : [inc.category];
    if (!cats.includes(state.category)) return false;
  }
  const q = state.query.trim().toLowerCase();
  if (!q) return true;
  const blob = [
    textOf(inc, "title"),
    textOf(inc, "summary"),
    inc.product,
    inc.cve,
    ...(inc.sources || []).map((s) => `${s.title} ${s.publisher} ${s.url}`),
  ]
    .join(" ")
    .toLowerCase();
  return blob.includes(q);
}

function trackOpen(id, surface) {
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push({ event: "incident_open", id, surface, lang: state.lang });
  window.dispatchEvent(new CustomEvent("incident-open", { detail: { id, surface } }));
}

function sortedIncidents() {
  return [...state.incidents].sort((a, b) => String(b.date).localeCompare(String(a.date)));
}

function renderGrid() {
  const grid = $("grid");
  const empty = $("empty");
  if (!grid) return;
  const items = sortedIncidents().filter(matches);
  grid.innerHTML = "";
  if (empty) empty.hidden = items.length > 0;
  for (const inc of items) {
    const a = document.createElement("a");
    a.className = "card";
    a.href = `?lang=${encodeURIComponent(state.lang)}&id=${encodeURIComponent(inc.id)}`;
    a.dataset.id = inc.id;
    const pending = inc.reviewStatus && inc.reviewStatus.startsWith("auto");
    const caseNo = caseNoOf(inc);
    a.innerHTML = `
      <div class="card-index">
        <div class="case-no">CASE <span class="num">${escapeHtml(caseNo)}</span></div>
        <div class="card-date">${escapeHtml(formatDate(inc.date, inc.datePrecision))}</div>
      </div>
      <div class="card-body">
        <div class="card-meta">
          <span class="stamp">${escapeHtml(t("cat." + (inc.category || "prompt-injection")))}</span>
          ${pending ? `<span class="stamp pending">${escapeHtml(t("pendingStamp"))}</span>` : ""}
          <span class="product">${escapeHtml(inc.product || "")}</span>
        </div>
        <h2>${escapeHtml(textOf(inc, "title"))}</h2>
        <p>${escapeHtml(textOf(inc, "summary"))}</p>
      </div>`;
    a.addEventListener("click", (e) => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      e.preventDefault();
      openModal(inc.id, { push: true, focusFrom: a });
    });
    a.addEventListener("keydown", (e) => {
      if (e.key === " ") {
        e.preventDefault();
        openModal(inc.id, { push: true, focusFrom: a });
      }
    });
    grid.appendChild(a);
  }
}

function escapeHtml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function sourceListHtml(inc) {
  const items = (inc.sources || [])
    .map((s) => {
      const label = [s.publisher, s.title].filter(Boolean).join(" — ");
      const date = s.date ? ` (${escapeHtml(formatDate(s.date))})` : "";
      return `<li><a href="${escapeHtml(s.url)}" rel="noopener noreferrer" target="_blank">${escapeHtml(label || s.url)}</a>${date}</li>`;
    })
    .join("");
  return `<ol class="source-list">${items}</ol>`;
}

function recordInner(inc, { modal } = {}) {
  const pending = inc.reviewStatus && inc.reviewStatus.startsWith("auto");
  const dateLabel = formatDate(inc.date, inc.datePrecision);
  const typeLabel = inc.dateType === "occurred" ? t("dateOccurred") : t("dateDisclosed");
  const fullHref = `record.html?id=${encodeURIComponent(inc.id)}&lang=${encodeURIComponent(state.lang)}`;
  const pendingHtml = pending
    ? `<p class="pending-banner">${escapeHtml(t("pendingNote"))}</p>`
    : "";
  const cve = inc.cve ? `<span>CVE ${escapeHtml(inc.cve)}</span>` : "";
  const titleTag = modal ? "h2" : "h1";
  const titleId = modal ? "modal-title" : "record-title";
  const link = modal
    ? `<a class="full-page-link" href="${fullHref}">${escapeHtml(t("fullRecord"))}</a>`
    : "";
  return `
    <p class="case-banner">CASE ${escapeHtml(caseNoOf(inc))}</p>
    <div class="${modal ? "modal-kicker" : "record-kicker"}">
      <span class="stamp">${escapeHtml(t("cat." + (inc.category || "prompt-injection")))}</span>
      ${pending ? `<span class="stamp pending">${escapeHtml(t("pendingStamp"))}</span>` : ""}
      <span>${escapeHtml(dateLabel)} · ${escapeHtml(typeLabel)}</span>
      <span>${escapeHtml(inc.product || "")}</span>
      ${cve}
    </div>
    <${titleTag} id="${titleId}">${escapeHtml(textOf(inc, "title"))}</${titleTag}>
    ${pendingHtml}
    <section class="prose-section"><h3>${escapeHtml(t("whatHappened"))}</h3><p>${escapeHtml(textOf(inc, "whatHappened"))}</p></section>
    <section class="prose-section"><h3>${escapeHtml(t("rootCause"))}</h3><p>${escapeHtml(textOf(inc, "rootCause") || t("pendingNote"))}</p></section>
    <section class="prose-section"><h3>${escapeHtml(t("prevention"))}</h3><p>${escapeHtml(textOf(inc, "prevention") || t("pendingNote"))}</p></section>
    <section class="prose-section"><h3>${escapeHtml(t("sources"))}</h3>${sourceListHtml(inc)}</section>
    ${link}
  `;
}

function fillModal(id) {
  const inc = state.incidents.find((x) => x.id === id);
  const body = $("modal-body");
  if (!inc || !body) return;
  body.innerHTML = recordInner(inc, { modal: true });
}

function getFocusable(root) {
  return [...root.querySelectorAll('a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])')].filter(
    (el) => !el.hasAttribute("hidden") && el.offsetParent !== null || el === $("modal-close")
  );
}

function openModal(id, { push = false, focusFrom } = {}) {
  const inc = state.incidents.find((x) => x.id === id);
  const root = $("modal-root");
  if (!inc || !root) return;
  state.openId = id;
  if (focusFrom) state.lastFocus = focusFrom;
  fillModal(id);
  root.hidden = false;
  document.body.classList.add("scroll-lock");
  const closeBtn = $("modal-close");
  closeBtn?.focus();
  if (push) {
    state.pushedModal = true;
    writeParams({ id, replace: false });
  }
  trackOpen(id, "modal");
}

function closeModal({ fromPop } = {}) {
  const root = $("modal-root");
  if (!root || root.hidden) return;
  root.hidden = true;
  document.body.classList.remove("scroll-lock");
  const id = state.openId;
  state.openId = null;
  if (!fromPop && state.pushedModal) {
    state.pushedModal = false;
    history.back();
  } else if (!fromPop) {
    writeParams({ id: null, replace: true });
  }
  const target = state.lastFocus || document.querySelector(`.card[data-id="${id}"]`);
  if (target && typeof target.focus === "function") target.focus();
}

function onModalKey(e) {
  const root = $("modal-root");
  if (!root || root.hidden) return;
  if (e.key === "Escape") {
    e.preventDefault();
    closeModal();
    return;
  }
  if (e.key !== "Tab") return;
  const modal = $("modal");
  const list = getFocusable(modal);
  if (!list.length) return;
  const first = list[0];
  const last = list[list.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
}

function renderRecord() {
  const id = parseParams().id;
  const article = $("record");
  const empty = $("empty");
  const inc = state.incidents.find((x) => x.id === id);
  if (!article) return;
  if (!inc) {
    article.hidden = true;
    if (empty) empty.hidden = false;
    return;
  }
  article.hidden = false;
  if (empty) empty.hidden = true;
  article.innerHTML = recordInner(inc, { modal: false });
  document.title = `${textOf(inc, "title")} — ${t("siteName")}`;
  trackOpen(inc.id, "full-page");
}

async function load() {
  applyTheme(preferredTheme());
  const [ui, incidentsPack, meta] = await Promise.all([
    fetch("i18n/ui.json").then((r) => r.json()),
    fetch("data/incidents.json").then((r) => r.json()),
    fetch("data/meta.json").then((r) => r.json()),
  ]);
  state.ui = ui;
  state.incidents = incidentsPack.incidents || incidentsPack;
  state.caseNos = assignCaseNumbers(state.incidents);
  state.meta = meta;
  const params = parseParams();
  if (params.cat && params.cat !== "all") state.category = params.cat;
  if (params.q) {
    state.query = params.q;
    const search = $("search");
    if (search) search.value = params.q;
  }
  applyLang(preferredLang());
  setInterval(renderUpdated, 60000);
  if (isRecordPage) {
    renderRecord();
  } else if (params.id) {
    openModal(params.id, { push: false });
  }

  $("theme-toggle")?.addEventListener("click", () => {
    applyTheme(state.theme === "dark" ? "light" : "dark");
  });
  $("lang-toggle")?.addEventListener("click", () => {
    const menu = $("lang-menu");
    const btn = $("lang-toggle");
    const open = menu.hidden;
    menu.hidden = !open;
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) menu.querySelector("button")?.focus();
  });
  document.addEventListener("click", (e) => {
    const wrap = e.target.closest(".lang-wrap");
    if (!wrap) closeLang();
  });
  $("search")?.addEventListener("input", (e) => {
    state.query = e.target.value;
    writeParams({ id: state.openId, replace: true });
    renderGrid();
  });
  $("modal-backdrop")?.addEventListener("click", () => closeModal());
  $("modal-close")?.addEventListener("click", () => closeModal());
  document.addEventListener("keydown", onModalKey);
  window.addEventListener("popstate", () => {
    const params = parseParams();
    if (params.lang && params.lang !== state.lang) applyLang(params.lang, { persist: false });
    if (isRecordPage) return;
    const id = params.id;
    if (id && id !== state.openId) {
      state.pushedModal = false;
      openModal(id, { push: false });
    } else if (!id && state.openId) {
      state.pushedModal = false;
      closeModal({ fromPop: true });
    }
  });
}

load().catch((err) => {
  console.error(err);
  const main = document.getElementById("main");
  if (main) {
    const p = document.createElement("p");
    p.className = "empty";
    p.textContent = "The ledger failed to load. Please refresh.";
    main.prepend(p);
  }
});
