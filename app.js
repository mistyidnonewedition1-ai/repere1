"use strict";
const $ = s => document.querySelector(s);
const KEY = "repere-v1";
let S = { tasks: [], reminders: [], moods: [], xp: 0, badges: [], day: "", stats: {}, streak: {}, quests: {}, settings: {} };
try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) {}
S.stats = Object.assign({ tasks: 0, focus: 0, calm: 0, mood: 0 }, S.stats);
S.streak = Object.assign({ n: 0, best: 0, last: "", grace: "" }, S.streak);
S.settings = Object.assign({ sound: false, haptic: true, anim: true }, S.settings);
S.quests = Object.assign({ day: "", prog: {}, done: [] }, S.quests);
S.mini = Object.assign({ day: "", done: [] }, S.mini);
S.cards = Object.assign({ fav: [], mine: [] }, S.cards);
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
  document.querySelectorAll("#nav button").forEach(x => x.classList.toggle("on", x.dataset.tab === ({ help: "cards", mood: "calm" }[id] || id)));
  document.querySelectorAll(".seg button").forEach(b => b.classList.toggle("on", b.dataset.go === id));
  if (id === "me") renderMe();
  window.scrollTo(0, 0);
}
document.querySelectorAll("#nav button").forEach(b => b.onclick = () => show(b.dataset.tab));

/* ---------- Tâches ---------- */
function renderTasks() {
  const ul = $("#tasks"); ul.replaceChildren();
  S.tasks.forEach(t => {
    const cb = el("input", { type: "checkbox", className: t.id === popId ? "pop" : "", checked: t.done, ariaLabel: t.text });
    cb.onchange = () => { t.done = cb.checked; popId = t.done ? t.id : ""; setTimeout(() => { popId = ""; }, 700); if (t.done && !t.rewarded) { t.rewarded = true; S.stats.tasks++; reward(10, "task"); } save(); renderTasks(); };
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
    ul.append(el("li", {}, cb, el("span", {}, el("b", { textContent: r.text }), el("small", { textContent: `Toutes les ${label} · ${r.from}–${r.to}` })), del));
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
function fStop() { clearInterval(fTimer); fTimer = null; $("#fgo").textContent = "Démarrer"; document.querySelector(".ring.big").classList.remove("run"); }
document.querySelectorAll("[data-min]").forEach(b => b.onclick = () => {
  fMin = +b.dataset.min; fLeft = fMin * 60; fStop(); fDraw();
  document.querySelectorAll("[data-min]").forEach(x => x.classList.toggle("on", x === b));
});
$("#fgo").onclick = () => {
  if (fTimer) { fLeft = Math.round((fEnd - Date.now()) / 1000); fStop(); return; }
  fEnd = Date.now() + fLeft * 1000; $("#fgo").textContent = "Pause"; document.querySelector(".ring.big").classList.add("run");
  fTimer = setInterval(() => {
    fLeft = Math.round((fEnd - Date.now()) / 1000); fDraw();
    if (fLeft <= 0) { fStop(); fLeft = fMin * 60; fDraw(); navigator.vibrate && navigator.vibrate([300, 150, 300]); notify("Focus terminé", "Respire, bois de l'eau, puis choisis la suite.", "focus"); S.stats.focus++; reward(20, "focus"); }
  }, 500);
};
$("#freset").onclick = () => { fStop(); fLeft = fMin * 60; fDraw(); };

/* ---------- Calme (respiration 4 s / 6 s) ---------- */
let bTimer = null, bStart = 0;
function breathe(i) {
  const [txt, sec, sc] = PATTERNS[bPat].steps[i % PATTERNS[bPat].steps.length];
  const o = $("#orb"); o.style.transitionDuration = sec + "s"; o.style.transform = `scale(${sc})`;
  $("#breathText").textContent = txt;
  bTimer = setTimeout(() => breathe(i + 1), sec * 1000);
}
$("#bgo").onclick = () => {
  if (bTimer) { clearTimeout(bTimer); bTimer = null; $("#orb").className = "orb"; $("#orb").style.transform = ""; $("#breathText").textContent = "Bien. Reviens quand tu veux."; $("#bgo").textContent = "Commencer"; if (Date.now() - bStart >= 60000) { S.stats.calm++; reward(10, "calm"); $("#breathText").textContent = "Bravo. Une minute pour toi."; } }
  else { bStart = Date.now(); $("#bgo").textContent = "Arrêter"; breathe(0); }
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
  if (S.mini.day !== t) S.mini = { day: t, done: [] };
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
  if (level() > before) { msgs.push(`Niveau ${level()} !`); const m = $("#meBtn"); m.classList.add("lvlup"); setTimeout(() => m.classList.remove("lvlup"), 1000); }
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
    cb.onchange = () => { S.settings[k] = cb.checked; save(); applyMotion(); };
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

/* ---------- Cartes, Et maintenant ?, effets ---------- */
let popId = "", lock = null, curCat = "body", ideaState = "", ideaIdx = -1, area = "Cuisine", bPat = 0;
const SEGS = { cards: [["cards", "Cartes"], ["help", "Et maintenant ?"]], well: [["calm", "Calme"], ["mood", "Humeur"]] };
const CATS = [
  { id: "mine", name: "★ Mes cartes", c: ["#be185d", "#6d28d9"] },
  { id: "body", name: "Mon corps", c: ["#0369a1", "#4338ca"], cards: [["🍽️", "J'ai faim"], ["💧", "J'ai soif"], ["🩹", "J'ai mal quelque part"], ["😴", "Je suis très fatigué·e"], ["🥵", "J'ai trop chaud"], ["🥶", "J'ai trop froid"]] },
  { id: "talk", name: "Parle-moi", c: ["#7c3aed", "#be185d"], cards: [["🐢", "Parle plus lentement, s'il te plaît"], ["🤫", "Parle plus doucement, s'il te plaît"], ["✍️", "Écris-le moi, c'est plus simple"], ["⏳", "Laisse-moi un moment pour répondre"], ["☝️", "Une seule question à la fois"], ["🗺️", "Dis-moi ce qui va se passer"]] },
  { id: "aid", name: "Aide-moi", c: ["#0f766e", "#1d4ed8"], cards: [["🙋", "J'ai besoin d'aide"], ["🤝", "Peux-tu rester avec moi ?"], ["📞", "Peux-tu appeler quelqu'un pour moi ?"], ["🧩", "Aide-moi à choisir"], ["💬", "Explique-moi simplement"], ["🚪", "Peux-tu m'accompagner dehors ?"]] },
  { id: "lim", name: "Mes limites", c: ["#b45309", "#be123c"], cards: [["✋", "Je ne veux pas être touché·e"], ["🔊", "C'est trop de bruit"], ["💡", "C'est trop de lumière"], ["🚶", "Je dois sortir un moment"], ["🙅", "Non, merci"], ["🛑", "Je ne peux pas le faire maintenant"]] }
];
const SOS = [["C'est trop", "C'est trop. J'ai besoin de calme."], ["Plus de mots", "Je ne peux plus parler. Laisse-moi un moment."], ["Besoin de calme", "Je suis submergé·e. J'ai besoin d'un endroit calme."]];
const STATES = [["tired", "Épuisé·e"], ["restless", "Agité·e"], ["stuck", "Bloqué·e"], ["ok", "Ça va"]];
const IDEAS = {
  tired: ["Bois un grand verre d'eau, assis·e.", "Pose ton téléphone 5 minutes et ferme les yeux.", "Mange quelque chose de simple : un fruit, une tartine, un yaourt.", "Allonge-toi 10 minutes avec un minuteur.", "Baisse la lumière et le bruit autour de toi.", "Choisis UNE seule chose à faire aujourd'hui. Le reste attendra."],
  restless: ["Marche 5 minutes, sans destination.", "Étire tes bras vers le plafond, lentement, dix fois.", "Nomme à voix haute 5 choses que tu vois.", "Mets une musique calme et fais une seule chose pendant un morceau.", "Lave-toi les mains à l'eau tiède, lentement.", "Ouvre l'onglet Calme et fais 3 respirations."],
  stuck: ["Écris la toute première étape, même minuscule.", "Mets un minuteur de 2 minutes et commence, juste ça.", "Sors le matériel sans commencer : c'est déjà un début.", "Dis à quelqu'un ce que tu vas faire, à voix haute ou par message.", "Change de pièce ou de position, puis reviens.", "Coupe la tâche en 3 morceaux et ne regarde que le premier."],
  ok: ["Fais la tâche que tu repousses, 10 minutes seulement.", "Prépare demain : vêtements, sac, clés.", "Note une chose qui s'est bien passée aujourd'hui.", "Range une seule surface : un bureau ou une table.", "Écris-toi un rappel gentil pour ce soir.", "Lance un focus de 25 minutes."]
};
const MINIS = {
  "Cuisine": ["Vider le lave-vaisselle", "Essuyer le plan de travail", "Jeter ce qui est périmé dans le frigo", "Préparer un verre d'eau et un en-cas"],
  "Vêtements": ["Sortir les vêtements de demain", "Plier 5 vêtements", "Mettre le linge sale au panier", "Lancer une machine"],
  "Maison": ["Vider une poubelle", "Ranger 5 objets à leur place", "Ouvrir la fenêtre 5 minutes", "Remettre en ordre le coin canapé"],
  "Moi": ["Se brosser les dents", "Mettre de la crème sur les mains", "S'étirer 2 minutes", "Boire un grand verre d'eau"],
  "Téléphone": ["Fermer 5 onglets ou applications", "Répondre à UN message", "Noter un rendez-vous dans un rappel", "Supprimer 10 photos floues"],
  "Dehors": ["Sortir 5 minutes prendre l'air", "Vérifier la boîte aux lettres", "Sortir les poubelles", "Marcher jusqu'au coin de la rue"]
};
const PATTERNS = [
  { name: "Apaisante 4·6", steps: [["Inspire par le nez…", 4, 1.7], ["Expire doucement…", 6, 1]] },
  { name: "Carrée", steps: [["Inspire…", 4, 1.7], ["Retiens…", 4, 1.7], ["Expire…", 4, 1], ["Retiens…", 4, 1]] },
  { name: "4·7·8", steps: [["Inspire…", 4, 1.7], ["Retiens…", 7, 1.7], ["Expire lentement…", 8, 1]] }
];
function applyMotion() { document.documentElement.classList.toggle("still", !S.settings.anim || matchMedia("(prefers-reduced-motion:reduce)").matches); }
function allCards() {
  const m = {};
  CATS.forEach(c => (c.cards || []).forEach(([e, t], i) => { m[`${c.id}:${i}`] = { key: `${c.id}:${i}`, emoji: e, text: t, c: c.c }; }));
  S.cards.mine.forEach(x => { m["u:" + x.id] = { key: "u:" + x.id, emoji: "💬", text: x.text, c: CATS[0].c, custom: true, id: x.id }; });
  return m;
}
function openCard(c) {
  const s = $("#show");
  s.style.setProperty("--c1", c.c[0]); s.style.setProperty("--c2", c.c[1]);
  $("#showEmoji").textContent = c.emoji || ""; $("#showText").textContent = c.text;
  s.classList.remove("flip"); s.hidden = false;
  const del = $("#showDel"); del.hidden = !c.custom;
  del.onclick = () => { S.cards.mine = S.cards.mine.filter(x => x.id !== c.id); save(); closeCard(); renderCards(); };
  try { if (navigator.wakeLock) navigator.wakeLock.request("screen").then(l => { lock = l; }).catch(() => {}); } catch (e) {}
}
function closeCard() {
  $("#show").hidden = true;
  try { speechSynthesis.cancel(); } catch (e) {}
  if (lock) { lock.release().catch(() => {}); lock = null; }
}
function renderCards() {
  const chips = $("#catChips"); chips.replaceChildren();
  CATS.forEach(c => {
    const b = el("button", { className: "chip" + (c.id === curCat ? " on" : ""), textContent: c.name });
    b.onclick = () => { curCat = c.id; renderCards(); }; chips.append(b);
  });
  const all = allCards(), grid = $("#cardGrid"); grid.replaceChildren();
  const keys = curCat === "mine" ? [...S.cards.mine.map(x => "u:" + x.id), ...S.cards.fav.filter(k => !k.startsWith("u:"))] : CATS.find(c => c.id === curCat).cards.map((_, i) => `${curCat}:${i}`);
  if (!keys.length) grid.append(el("p", { className: "hint", textContent: "Rien ici. Crée une carte ci-dessous, ou touche ★ sur une carte pour la garder ici." }));
  keys.forEach(k => {
    const c = all[k]; if (!c) return;
    const main = el("button", { className: "tilebtn" }, el("span", { textContent: c.emoji }), el("b", { textContent: c.text }));
    main.style.setProperty("--c1", c.c[0]); main.style.setProperty("--c2", c.c[1]);
    main.onclick = () => openCard(c);
    const wrap = el("div", { className: "tile" }, main);
    if (!c.custom) {
      const st = el("button", { className: "star" + (S.cards.fav.includes(k) ? " on" : ""), textContent: "★", ariaLabel: "Garder dans Mes cartes" });
      st.onclick = () => { S.cards.fav = S.cards.fav.includes(k) ? S.cards.fav.filter(x => x !== k) : [...S.cards.fav, k]; save(); renderCards(); };
      wrap.append(st);
    }
    grid.append(wrap);
  });
  $("#cardForm").hidden = curCat !== "mine";
}
function pickIdea() {
  const l = IDEAS[ideaState]; let i;
  do { i = Math.floor(Math.random() * l.length); } while (l.length > 1 && i === ideaIdx);
  ideaIdx = i; $("#ideaText").textContent = l[i]; $("#idea").hidden = false;
}
function renderStates() {
  const box = $("#states"); box.replaceChildren();
  STATES.forEach(([k, label]) => {
    const b = el("button", { className: "chip" + (k === ideaState ? " on" : ""), textContent: label });
    b.onclick = () => { ideaState = k; renderStates(); pickIdea(); }; box.append(b);
  });
}
function renderMinis() {
  const box = $("#areas"); box.replaceChildren();
  Object.keys(MINIS).forEach(a => {
    const b = el("button", { className: "chip" + (a === area ? " on" : ""), textContent: a });
    b.onclick = () => { area = a; renderMinis(); }; box.append(b);
  });
  const ul = $("#minis"); ul.replaceChildren();
  MINIS[area].forEach((t, i) => {
    const id = area + i, done = S.mini.done.includes(id);
    const b = el("button", { textContent: done ? "✓" : "Fait", disabled: done, ariaLabel: "Marquer fait : " + t });
    b.onclick = () => { S.mini.done.push(id); S.stats.tasks++; reward(10, "task"); renderMinis(); };
    ul.append(el("li", { className: done ? "done" : "" }, el("span", { textContent: t }), b));
  });
}
function renderPatterns() {
  const box = $("#patterns"); box.replaceChildren();
  PATTERNS.forEach((p, i) => {
    const b = el("button", { className: "chip" + (i === bPat ? " on" : ""), textContent: p.name });
    b.onclick = () => { bPat = i; renderPatterns(); }; box.append(b);
  });
}
function initExtra() {
  document.querySelectorAll(".seg").forEach(box => SEGS[box.dataset.group].forEach(([id, label]) => {
    const b = el("button", { textContent: label }); b.dataset.go = id; b.onclick = () => show(id); box.append(b);
  }));
  renderCards(); renderStates(); renderMinis(); renderPatterns(); applyMotion();
  document.querySelectorAll("[data-sos]").forEach(b => b.onclick = () => openCard({ emoji: "🆘", text: SOS[+b.dataset.sos][1], c: ["#be123c", "#7f1d1d"] }));
  $("#showClose").onclick = closeCard;
  $("#showFlip").onclick = () => $("#show").classList.toggle("flip");
  $("#showSpeak").onclick = () => { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance($("#showText").textContent); u.lang = "fr-FR"; speechSynthesis.speak(u); } catch (e) {} };
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#show").hidden) closeCard(); });
  $("#cardForm").onsubmit = e => {
    e.preventDefault(); const v = $("#cardText").value.trim(); if (!v) return;
    S.cards.mine.push({ id: uid(), text: v }); $("#cardText").value = ""; save(); renderCards();
  };
  $("#ideaNext").onclick = pickIdea;
  $("#ideaDone").onclick = () => { reward(5, "care"); $("#idea").hidden = true; ideaState = ""; renderStates(); };
}

/* ---------- Démarrage ---------- */
{ const h = new Date().getHours();
  $("#hello").textContent = h < 5 || h >= 18 ? "Bonsoir" : "Bonjour";
  $("#date").textContent = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" }); }
rollover(); initExtra(); renderAll(); renderReminders(); renderMoods(); fDraw(); showBanner(); save();
setInterval(tick, 20000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) { tick(); rollover(); renderAll(); } });
if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").then(async reg => {
    try { if ("periodicSync" in reg) await reg.periodicSync.register("rappels", { minInterval: 15 * 60 * 1000 }); } catch (e) {}
  });
}
