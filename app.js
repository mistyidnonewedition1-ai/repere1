"use strict";
const $ = s => document.querySelector(s);
const KEY = "repere-v1";
let S = { tasks: [], reminders: [], moods: [] };
try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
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
document.querySelectorAll("#nav button").forEach(b => b.onclick = () => {
  document.querySelectorAll(".tab").forEach(t => t.hidden = t.id !== b.dataset.tab);
  document.querySelectorAll("#nav button").forEach(x => x.classList.toggle("on", x === b));
});

/* ---------- Tâches ---------- */
function renderTasks() {
  const ul = $("#tasks"); ul.replaceChildren();
  S.tasks.forEach(t => {
    const cb = el("input", { type: "checkbox", checked: t.done, ariaLabel: t.text });
    cb.onchange = () => { t.done = cb.checked; save(); renderTasks(); };
    const del = el("button", { textContent: "Retirer", ariaLabel: "Retirer " + t.text });
    del.onclick = () => { S.tasks = S.tasks.filter(x => x !== t); save(); renderTasks(); };
    ul.append(el("li", { className: t.done ? "done" : "" }, cb, el("span", { textContent: t.text }), del));
  });
  const next = S.tasks.find(t => !t.done);
  const left = S.tasks.filter(t => !t.done).length;
  const total = S.tasks.length, doneN = total - left;
  $("#ringBar").style.strokeDashoffset = 100 - (total ? doneN / total * 100 : 0);
  $("#ringNum").textContent = total ? `${doneN}/${total}` : "0";
  const now = $("#now"); now.replaceChildren();
  if (next) now.append(el("small", { textContent: "Maintenant" }), el("strong", { textContent: next.text }),
    el("small", { textContent: left > 1 ? `Puis ${left - 1} autre${left > 2 ? "s" : ""}` : "C'est la dernière" }));
  else now.append(el("strong", { textContent: S.tasks.length ? "Tout est fait. Bien joué." : "Rien de prévu. Ajoute une petite étape." }));
}
$("#taskForm").onsubmit = e => {
  e.preventDefault();
  const v = $("#taskInput").value.trim(); if (!v) return;
  S.tasks.push({ id: uid(), text: v, done: false }); $("#taskInput").value = ""; save(); renderTasks();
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
    if (fLeft <= 0) { fStop(); fLeft = fMin * 60; fDraw(); navigator.vibrate && navigator.vibrate([300, 150, 300]); notify("Focus terminé", "Respire, bois de l'eau, puis choisis la suite.", "focus"); }
  }, 500);
};
$("#freset").onclick = () => { fStop(); fLeft = fMin * 60; fDraw(); };

/* ---------- Calme (respiration 4 s / 6 s) ---------- */
let bTimer = null;
function breathe(inhale) {
  $("#orb").className = "orb " + (inhale ? "in" : "out");
  $("#breathText").textContent = inhale ? "Inspire par le nez…" : "Expire doucement…";
  bTimer = setTimeout(() => breathe(!inhale), inhale ? 4000 : 6000);
}
$("#bgo").onclick = () => {
  if (bTimer) { clearTimeout(bTimer); bTimer = null; $("#orb").className = "orb"; $("#breathText").textContent = "Bien. Reviens quand tu veux."; $("#bgo").textContent = "Commencer"; }
  else { $("#bgo").textContent = "Arrêter"; breathe(true); }
};

/* ---------- Humeur ---------- */
const MOODS = [["😞", "Très bas"], ["😕", "Bas"], ["😐", "Neutre"], ["🙂", "Bien"], ["😄", "Très bien"]];
MOODS.forEach(([e, name], i) => {
  const b = el("button", { className: "mood-btn", textContent: e, ariaLabel: name });
  b.onclick = () => { S.moods.unshift({ t: Date.now(), v: i, note: $("#moodNote").value.trim() }); S.moods = S.moods.slice(0, 60); $("#moodNote").value = ""; save(); renderMoods(); };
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

/* ---------- Démarrage ---------- */
{ const h = new Date().getHours();
  $("#hello").textContent = h < 5 || h >= 18 ? "Bonsoir" : "Bonjour";
  $("#date").textContent = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }); }
renderTasks(); renderReminders(); renderMoods(); fDraw(); showBanner(); save();
setInterval(tick, 20000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").then(async reg => {
    try { if ("periodicSync" in reg) await reg.periodicSync.register("rappels", { minInterval: 15 * 60 * 1000 }); } catch (e) {}
  });
}
