"use strict";
const $ = s => document.querySelector(s);
const KEY = "repere-v1";
let S = { tasks: [], reminders: [], moods: [], xp: 0, badges: [], day: "", stats: {}, streak: {}, quests: {}, settings: {} };
try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
S.stats = Object.assign({ tasks: 0, focus: 0, calm: 0, mood: 0 }, S.stats);
S.streak = Object.assign({ n: 0, best: 0, last: "", grace: "" }, S.streak);
S.settings = Object.assign({ sound: false, haptic: true, anim: true }, S.settings);
S.quests = Object.assign({ day: "", prog: {}, done: [] }, S.quests);
if (!S.reminders.length) S.reminders.push({ id: "r0", text: "Ouvre Repère et fais le point", every: 60, from: "08:00", to: "21:00", on: true, last: 0 });

const uid = () => Math.random().toString(36).slice(2, 9);
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  if ("caches" in window) caches.open("repere-data").then(c => c.put("reminders.json", new Response(JSON.stringify(S.reminders)))).catch(() => {});
}
function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  kids.forEach(k => n.append(k));
  return n;
}

/* ---------- Navigation ---------- */
function show(id) {
  document.querySelectorAll(".tab").forEach(t => t.hidden = t.id !== id);
  document.querySelectorAll("#nav button").forEach(x => x.classList.toggle("on", x.dataset.tab === id));
  if (id === "me") renderMe();
  window.scrollTo(0, 0);
}
document.querySelectorAll("#nav button").forEach(b => b.onclick = () => show(b.dataset.tab));

/* ---------- Tâches ---------- */
function renderTasks() {
  const ul = $("#tasks"); ul.replaceChildren();
  S.tasks.forEach(t => {
    const cb = el("input", { type: "checkbox", checked: t.done, ariaLabel: t.text });
    cb.onchange = () => { t.done = cb.checked; if (t.done && !t.rewarded) { t.rewarded = true; S.stats.tasks++; reward(10, "task"); } save(); renderTasks(); };
    const del = el("button", { textContent: "Retirer", ariaLabel: "Retirer " + t.text });
    del.onclick = () => { S.tasks = S.tasks.filter(x => x !== t); save(); renderTasks(); };
    ul.append(el("li", { className: t.done ? "done" : "" }, cb, el("span", { textContent: t.text + (t.daily ? "  ↻" : "") }), del));
  });
  const next = S.tasks.find(t => !t.done);
  const left = S.tasks.filter(t => !t.done).length;
  const total = S.tasks.length, doneN = total - left;
  $("#ringBar").style.strokeDashoffset = 100 - (total ? doneN / total * 100 : 0);
  $("#ringNum").textContent = total ? `${doneN}/${total}` : "0";
  const now = $("#now"); now.replaceChildren();
  if (next) now.append(el("small", { textContent: "Maintenant" }), el("strong", { textContent: next.text }),
    el("small", { textContent: left > 1 ? `Puis ${left - 1} autre${left > 2 ? "s" : ""}` : "C'est la dernière" }), focusBtn(next));
  else now.append(el("strong", { textContent: S.tasks.length ? "Tout est fait. Bien joué." : "Rien de prévu. Ajoute une petite étape." }));
}
$("#taskForm").onsubmit = e => {
  e.preventDefault();
  const v = $("#taskInput").value.trim(); if (!v) return;
  S.tasks.push({ id: uid(), text: v, done: false, daily: $("#taskDaily").checked }); $("#taskInput").value = ""; $("#taskDaily").checked = false; save(); renderTasks();
};
$("#clearDone").onclick = () => { S.tasks = S.tasks.filter(t => !t.done); save(); renderTasks(); };

/* ---------- Rappels ---------- */
const mins = hhmm => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
function inHours(r, d = new Date()) {
  const n = d.getHours() * 60 + d.getMinutes(), a = mins(r.from), b = mins(r.to);
  return a <= b ? n >= a && n <= b : n >= a || n <= b;
}
function renderReminders() {
  const ul = $("#remList"); ul.replaceChildren();
  S.reminders.forEach(r => {
    const cb = el("input", { type: "checkbox", className: "switch", checked: r.on, ariaLabel: "Activer " + r.text });
    cb.onchange = () => { r.on = cb.checked; save(); };
    const label = r.every >= 60 ? `${r.every / 60} h` : `${r.every} min`;
    const del = el("button", { textContent: "Retirer" });
    del.onclick = () => { S.reminders = S.reminders.filter(x => x !== r); save(); renderReminders(); };
    ul.append(el("li", {}, cb, el("span", { textContent: `${r.text} — toutes les ${label}, ${r.from}–${r.to}` }), del));
  });
}
$("#remForm").onsubmit = e => {
  e.preventDefault();
  S.reminders.push({ id: uid(), text: $("#remText").value.trim(), every: +$("#remEvery").value, from: $("#remFrom").value, to: $("#remTo").value, on: true, last: Date.now() });
  $("#remText").value = ""; save(); renderReminders();
};
async function notify(title, body, tag) {
  if (!("Notification" in window) || Notification.permission !== "granted") return false;
  const opts = { body, tag: tag || "repere", icon: "icon-192.png", badge: "icon-192.png", vibrate: [200, 100, 200], renotify: true };
  try { const reg = await navigator.serviceWorker.ready; await reg.showNotification(title, opts); }
  catch (e) { new Notification(title, opts); }
  return true;
}
function tick() {
  const now = Date.now(); let changed = false;
  S.reminders.forEach(r => {
    if (r.on && inHours(r) && now - r.last >= r.every * 60000) { r.last = now; changed = true; notify("Repère", r.text, r.id); }
  });
  if (changed) save();
}
$("#testNotif").onclick = async () => {
  if (Notification.permission !== "granted") await askPerm();
  if (!(await notify("Repère", "Ça marche. Tu recevras tes rappels ici.", "test"))) alert("Les notifications sont bloquées. Autorise-les dans les réglages du navigateur.");
};
async function askPerm() { try { await Notification.requestPermission(); } catch (e) {} showBanner(); }
function showBanner() { $("#banner").hidden = !("Notification" in window) || Notification.permission === "granted"; }
$("#enable").onclick = askPerm;

/* ---------- Focus ---------- */
let fMin = 25, fEnd = 0, fLeft = 25 * 60, fTimer = null;
const fmt = s => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
function fDraw() {
  $("#clock").textContent = fmt(Math.max(0, fLeft));
  $("#fBar").style.strokeDashoffset = 100 - Math.max(0, Math.min(1, fLeft / (fMin * 60))) * 100;
}
function fStop() { clearInterval(fTimer); fTimer = null; $("#fgo").textContent = "Démarrer"; }
document.querySelectorAll("[data-min]").forEach(b => b.onclick = () => {
  fMin = +b.dataset.min; fLeft = fMin * 60; fStop(); fDraw();
  document.querySelectorAll("[data-min]").forEach(x => x.classList.toggle("on", x === b));
});
$("#fgo").onclick = () => {
  if (fTimer) { fLeft = Math.round((fEnd - Date.now()) / 1000); fStop(); return; }
  fEnd = Date.now() + fLeft * 1000; $("#fgo").textContent = "Pause";
  fTimer = setInterval(() => {
    fLeft = Math.round((fEnd - Date.now()) / 1000); fDraw();
    if (fLeft <= 0) { fStop(); fLeft = fMin * 60; fDraw(); navigator.vibrate && navigator.vibrate([300, 150, 300]); notify("Focus terminé", "Respire, bois de l'eau, puis choisis la suite.", "focus"); S.stats.focus++; reward(20, "focus"); }
  }, 500);
};
$("#freset").onclick = () => { fStop(); fLeft = fMin * 60; fDraw(); };

/* ---------- Calme (respiration 4 s / 6 s) ---------- */
let bTimer = null, bStart = 0;
function breathe(inhale) {
  $("#orb").className = "orb " + (inhale ? "in" : "out");
  $("#breathText").textContent = inhale ? "Inspire par le nez…" : "Expire doucement…";
  bTimer = setTimeout(() => breathe(!inhale), inhale ? 4000 : 6000);
}
$("#bgo").onclick = () => {
  if (bTimer) { clearTimeout(bTimer); bTimer = null; $("#orb").className = "orb"; $("#breathText").textContent = "Bien. Reviens quand tu veux."; $("#bgo").textContent = "Commencer"; if (Date.now() - bStart >= 60000) { S.stats.calm++; reward(10, "calm"); $("#breathText").textContent = "Bravo. Une minute pour toi."; } }
  else { bStart = Date.now(); $("#bgo").textContent = "Arrêter"; breathe(true); }
};

/* ---------- Humeur ---------- */
const MOODS = [["😞", "Très bas"], ["😕", "Bas"], ["😐", "Neutre"], ["🙂", "Bien"], ["😄", "Très bien"]];
MOODS.forEach(([e, name], i) => {
  const b = el("button", { className: "mood-btn", textContent: e, ariaLabel: name });
  b.onclick = () => { const first = !S.moods.some(m => dayKey(new Date(m.t)) === dayKey()); if (first) { S.stats.mood++; reward(5, "mood"); } S.moods.unshift({ t: Date.now(), v: i, note: $("#moodNote").value.trim() }); S.moods = S.moods.slice(0, 60); $("#moodNote").value = ""; save(); renderMoods(); };
  $("#moods").append(b);
});
function renderMoods() {
  const bars = $("#moodBars"); bars.replaceChildren();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
    const ms = S.moods.filter(m => m.t >= d.getTime() && m.t < d.getTime() + 864e5);
    const avg = ms.length ? ms.reduce((a, m) => a + m.v + 1, 0) / ms.length / 5 : 0;
    const fill = el("i"); fill.style.height = (ms.length ? Math.max(avg * 100, 10) : 0) + "%";
    bars.append(el("div", { className: "bar" + (i === 0 ? " today" : "") }, el("span", { className: "track" }, fill), el("small", { textContent: d.toLocaleDateString("fr-FR", { weekday: "narrow" }) })));
  }
  const ul = $("#moodList"); ul.replaceChildren();
  S.moods.slice(0, 14).forEach(m => ul.append(el("li", {}, el("span", { textContent: `${MOODS[m.v][0]} ${new Date(m.t).toLocaleString("fr-FR", { weekday: "short", hour: "2-digit", minute: "2-digit" })}${m.note ? " — " + m.note : ""}` }))));
}

/* ---------- Progression : XP, série, quêtes, succès ---------- */
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const weekKey = () => { const d = new Date(); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return dayKey(d); };
const level = () => Math.floor(Math.sqrt(S.xp / 50)) + 1;
const QUESTS = [
  { id: "t3", text: "Terminer 3 tâches", type: "task", goal: 3, xp: 30 },
  { id: "f1", text: "Faire 1 session focus", type: "focus", goal: 1, xp: 30 },
  { id: "c1", text: "Respirer 1 minute", type: "calm", goal: 1, xp: 25 },
  { id: "m1", text: "Noter ton humeur", type: "mood", goal: 1, xp: 20 },
  { id: "t1", text: "Terminer 1 tâche", type: "task", goal: 1, xp: 15 },
  { id: "f2", text: "Faire 2 sessions focus", type: "focus", goal: 2, xp: 50 }
];
const BADGES = [
  { id: "first", name: "Premier pas", desc: "Termine ta première tâche", ok: () => S.stats.tasks >= 1 },
  { id: "t10", name: "Lancé", desc: "10 tâches terminées", ok: () => S.stats.tasks >= 10 },
  { id: "t50", name: "Increvable", desc: "50 tâches terminées", ok: () => S.stats.tasks >= 50 },
  { id: "f1", name: "Concentré", desc: "Une première session focus", ok: () => S.stats.focus >= 1 },
  { id: "f10", name: "Flow", desc: "10 sessions focus", ok: () => S.stats.focus >= 10 },
  { id: "c5", name: "Zen", desc: "5 respirations d'une minute", ok: () => S.stats.calm >= 5 },
  { id: "m7", name: "À l'écoute", desc: "7 jours d'humeur notée", ok: () => S.stats.mood >= 7 },
  { id: "s3", name: "Trois jours", desc: "3 jours d'affilée", ok: () => S.streak.best >= 3 },
  { id: "s7", name: "Une semaine", desc: "7 jours d'affilée", ok: () => S.streak.best >= 7 },
  { id: "s30", name: "Un mois", desc: "30 jours d'affilée", ok: () => S.streak.best >= 30 },
  { id: "l5", name: "Niveau 5", desc: "Atteins le niveau 5", ok: () => level() >= 5 }
];
function rollover() {
  const t = dayKey();
  if (S.day !== t) { S.day = t; S.tasks.forEach(x => { if (x.daily) { x.done = false; x.rewarded = false; } }); }
  if (S.quests.day !== t) S.quests = { day: t, prog: {}, done: [] };
}
function questsToday() { rollover(); const n = Math.floor(new Date(dayKey()) / 864e5); return [0, 1, 2].map(i => QUESTS[(n + i) % QUESTS.length]); }
function touchStreak() {
  const t = dayKey(); if (S.streak.last === t) return;
  const gap = S.streak.last ? Math.round((new Date(t) - new Date(S.streak.last)) / 864e5) : 0;
  if (!S.streak.last || gap > 2 || (gap === 2 && S.streak.grace === weekKey())) S.streak.n = 1;
  else { if (gap === 2) S.streak.grace = weekKey(); S.streak.n++; }
  S.streak.last = t; S.streak.best = Math.max(S.streak.best, S.streak.n);
}
function shownStreak() {
  if (!S.streak.last) return 0;
  const gap = Math.round((new Date(dayKey()) - new Date(S.streak.last)) / 864e5);
  return gap <= 1 || (gap === 2 && S.streak.grace !== weekKey()) ? S.streak.n : 0;
}
let toastT;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2800); }
function confetti(n) {
  if (!S.settings.anim || matchMedia("(prefers-reduced-motion:reduce)").matches) return;
  const w = el("div", { className: "confetti" });
  for (let i = 0; i < n; i++) {
    const p = el("i");
    p.style.cssText = `left:${Math.random() * 100}%;background:${["#a78bfa", "#f472b6", "#fdba74", "#7dd3fc"][i % 4]};animation-delay:${Math.random() * .25}s;--dx:${(Math.random() - .5) * 160}px`;
    w.append(p);
  }
  document.body.append(w); setTimeout(() => w.remove(), 1900);
}
let ac;
function chime() {
  if (!S.settings.sound) return;
  try {
    ac = ac || new AudioContext();
    [660, 880].forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * .12;
      o.frequency.value = f; o.connect(g); g.connect(ac.destination);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.12, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .35);
      o.start(t); o.stop(t + .4);
    });
  } catch (e) {}
}
function reward(base, type) {
  rollover();
  const bonus = Math.random() < 0.15, xp = bonus ? base * 2 : base, before = level();
  S.xp += xp; touchStreak();
  S.quests.prog[type] = (S.quests.prog[type] || 0) + 1;
  const msgs = [`+${xp} XP${bonus ? " · Bonus ×2 !" : ""}`];
  questsToday().forEach(q => {
    if (q.type === type && !S.quests.done.includes(q.id) && S.quests.prog[type] >= q.goal) { S.quests.done.push(q.id); S.xp += q.xp; msgs.push(`Quête terminée : ${q.text} (+${q.xp})`); }
  });
  if (level() > before) msgs.push(`Niveau ${level()} !`);
  BADGES.forEach(b => { if (!S.badges.includes(b.id) && b.ok()) { S.badges.push(b.id); msgs.push(`Succès : ${b.name}`); } });
  save(); renderStatus(); renderQuests(); renderMe();
  toast(msgs.join("\n")); chime(); if (S.settings.haptic && navigator.vibrate) navigator.vibrate(40);
  confetti(msgs.length > 1 ? 46 : 22);
}
function renderStatus() {
  const L = level(), a = 50 * (L - 1) ** 2, b = 50 * L ** 2;
  $("#lvl").textContent = "Niv. " + L;
  $("#xpFill").style.width = ((S.xp - a) / (b - a) * 100) + "%";
  $("#stk").textContent = "🔥 " + shownStreak();
}
function renderQuests() {
  const box = $("#quests"); box.replaceChildren(el("h2", { textContent: "Quêtes du jour" }));
  questsToday().forEach(q => {
    const p = Math.min(S.quests.prog[q.type] || 0, q.goal), done = S.quests.done.includes(q.id);
    const fill = el("i"); fill.style.width = p / q.goal * 100 + "%";
    box.append(el("div", { className: "q" + (done ? " done" : "") }, el("span", { textContent: `${q.text} (+${q.xp})` }), el("span", { className: "xpbar" }, fill), el("small", { textContent: done ? "✓" : `${p}/${q.goal}` })));
  });
}
function renderMe() {
  const L = level(), a = 50 * (L - 1) ** 2, b = 50 * L ** 2;
  $("#meLvl").textContent = L; $("#meXp").textContent = `${S.xp - a} / ${b - a} XP avant le niveau ${L + 1}`;
  $("#meFill").style.width = ((S.xp - a) / (b - a) * 100) + "%";
  const st = $("#meStats"); st.replaceChildren();
  [[S.stats.tasks, "tâches"], [S.stats.focus, "focus"], [S.stats.calm, "respirations"], [S.streak.best, "record (jours)"]]
    .forEach(([n, l]) => st.append(el("div", {}, el("b", { textContent: n }), el("small", { textContent: l }))));
  const bd = $("#badges"); bd.replaceChildren();
  BADGES.forEach(x => { const on = S.badges.includes(x.id); bd.append(el("div", { className: "badge" + (on ? "" : " off") }, el("b", { textContent: (on ? "★ " : "") + x.name }), el("small", { textContent: x.desc }))); });
  const ul = $("#settings"); ul.replaceChildren();
  [["sound", "Sons doux"], ["haptic", "Vibrations"], ["anim", "Confettis et animations"]].forEach(([k, label]) => {
    const cb = el("input", { type: "checkbox", className: "switch", checked: S.settings[k], ariaLabel: label });
    cb.onchange = () => { S.settings[k] = cb.checked; save(); };
    ul.append(el("li", {}, cb, el("span", { textContent: label })));
  });
}
function renderAll() { renderTasks(); renderStatus(); renderQuests(); }
function focusBtn(t) {
  const b = el("button", { className: "mini", textContent: "Focus 10 min sur ça" });
  b.onclick = () => {
    fStop(); fMin = 10; fLeft = 600; fDraw();
    document.querySelectorAll("[data-min]").forEach(x => x.classList.toggle("on", x.dataset.min === "10"));
    $("#fTask").textContent = t.text; show("focus"); $("#fgo").click();
  };
  return b;
}
$("#meBtn").onclick = () => show("me");
$("#export").onclick = () => {
  const a = el("a", { href: URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: "application/json" })), download: "repere-sauvegarde.json" });
  document.body.append(a); a.click(); a.remove();
};

/* ---------- Démarrage ---------- */
{ const h = new Date().getHours();
  $("#hello").textContent = h < 5 || h >= 18 ? "Bonsoir" : "Bonjour";
  $("#date").textContent = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }); }
rollover(); renderAll(); renderReminders(); renderMoods(); fDraw(); showBanner(); save();
setInterval(tick, 20000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { tick(); rollover(); renderAll(); } });
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").then(async reg => {
    try { if ("periodicSync" in reg) await reg.periodicSync.register("rappels", { minInterval: 15 * 60 * 1000 }); } catch (e) {}
  });
}
