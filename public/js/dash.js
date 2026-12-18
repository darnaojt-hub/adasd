/* ---------- stats ---------- */
function streakInfo() {
  const days = new Set(acts().filter(a => (a.min || 0) + (a.cards || 0) + (a.quiz || 0) + (a.asks || 0) > 0).map(a => a.day));
  let cur = 0, d = new Date(); if (!days.has(dayKey(d))) d = addDays(d, -1);
  while (days.has(dayKey(d))) { cur++; d = addDays(d, -1); }
  let best = 0, run = 0, prev = null;
  for (const k of [...days].sort()) { const t = parseDay(k).getTime(); run = prev != null && Math.round((t - prev) / DAY) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = t; }
  return { cur, best, today: days.has(today()) };
}
function totals() {
  const a = acts(); const sum = k => a.reduce((s, x) => s + (x[k] || 0), 0);
  const qs = quizzes(); const cards = allCards().map(x => x.card); const st = deckStats(cards);
  return { min: sum('min'), cards: sum('cards'), pomo: sum('pomo'), asks: sum('asks'), quizzes: qs.length, qavg: qs.length ? Math.round(qs.reduce((s, q) => s + quizPct(q), 0) / qs.length) : null, perfect: qs.some(q => q.total >= 5 && q.score === q.total), exams: qs.filter(q => q.exam).length, st, nCards: cards.length };
}
function weakTopics() {
  const m = new Map();
  const add = (t, sub, wrong, total) => { t = String(t || '').trim(); if (!t) return; const k = t.toLowerCase(); const e = m.get(k) || { topic: t, sub, wrong: 0, total: 0 }; e.wrong += wrong; e.total += total; if (!e.sub) e.sub = sub; m.set(k, e); };
  for (const q of quizzes()) q.questions.forEach((x, i) => add(x.topic, q.sub, q.answers?.[i]?.ok ? 0 : 1, 1));
  for (const x of allCards()) if (x.card.topic && (x.card.right || x.card.wrong)) add(x.card.topic, x.deck.sub, x.card.wrong || 0, (x.card.right || 0) + (x.card.wrong || 0));
  return [...m.values()].filter(e => e.total >= 2 && e.wrong / e.total >= 0.34).sort((a, b) => b.wrong / b.total - a.wrong / a.total || b.wrong - a.wrong).slice(0, 8);
}
function weakList(ws) {
  return `<div class="list">${ws.map(w => `<div class="wrow"><div class="grow"><div class="row between"><b>${esc(w.topic)}</b><span class="tiny muted">${w.total - w.wrong} of ${w.total} right · ${esc(subName(w.sub))}</span></div><div class="bar"><i style="width:${pct(w.total - w.wrong, w.total)}%;background:${pct(w.total - w.wrong, w.total) < 50 ? 'var(--bad)' : '#ff9d5c'}"></i></div></div><button class="btn sm ghost" data-act="practicetopic" data-t="${esc(w.topic)}">${ic('chat', 16)}Explain</button></div>`).join('')}</div>`;
}
const BADGES = [
  ['First note', 'Write or upload a note', 'note', t => notes().length >= 1],
  ['Deck builder', 'Create a flashcard deck', 'cards', t => decks().length >= 1],
  ['Card collector', 'Own 100 flashcards', 'layers', t => t.nCards >= 100],
  ['Reviewer', 'Review 100 cards', 'reset', t => t.cards >= 100],
  ['Memory master', 'Master 50 cards', 'bulb', t => t.st.mast >= 50],
  ['Quiz taker', 'Finish 5 quizzes', 'quiz', t => t.quizzes >= 5],
  ['Perfect score', 'Ace a quiz of 5+ questions', 'trophy', t => t.perfect],
  ['On fire', 'Reach a 7-day streak', 'flame', t => streakInfo().best >= 7],
  ['Focused', 'Finish 10 Pomodoro sessions', 'clock', t => t.pomo >= 10],
  ['Marathon', 'Study 10 hours in total', 'medal', t => t.min >= 600],
  ['Curious mind', 'Ask the tutor 20 questions', 'chat', t => t.asks >= 20],
  ['Exam ready', 'Finish a practice exam', 'flag', t => t.exams >= 1],
];
const MOTTOS = ['Know your drugs, and you’ll help your future patients.', 'Small steps every day add up to big results.', 'You don’t have to be great to start, but you have to start to be great.', 'Learning is a superpower. Use it daily.', 'Focus on progress, not perfection.', 'Every expert was once a beginner.', 'Study now, shine later.', 'One more card, one more step closer to your goal.', 'Discipline is choosing what you want most over what you want now.', 'Your brain grows every time you practice.', 'The best time to review is right before you forget.'];
const motto = () => MOTTOS[(new Date().getDate() + new Date().getMonth()) % MOTTOS.length];
function examInfo() {
  const st = settings(); if (!st.examDate) return null;
  const d = parseDay(st.examDate); const left = Math.round((d.getTime() - startOfDay()) / DAY);
  return { name: st.examName || 'Exam', date: d, left, subs: (st.examSubs || []).map(getDoc).filter(Boolean) };
}
function studyPlan() {
  const ex = examInfo(); const future = ex && ex.left >= 0;
  const n = future ? clamp(ex.left, 1, 14) : 7;
  const subs = (future && ex.subs.length ? ex.subs : subjects()).map(s => ({ s, x: subjectStats(s.id) })).sort((a, b) => a.x.progress - b.x.progress);
  const weak = weakTopics();
  const days = [];
  for (let i = 0; i < n; i++) {
    const date = addDays(new Date(), i); const tasks = [];
    const f = subs.length ? subs[i % subs.length] : null;
    if (allCards().length) tasks.push({ t: 'Review due flashcards', k: 'cards' });
    if (f) {
      const d = f.x.decks.slice().sort((a, b) => deckStats(a.cards || []).mastery - deckStats(b.cards || []).mastery)[0];
      const noDeck = f.x.notes.find(nn => !decks().some(dd => dd.note === nn.id));
      tasks.push(d ? { t: `Smart study: ${d.title}`, k: 'bulb', sub: f.s.id } : noDeck ? { t: `Make flashcards from “${noDeck.title || 'a note'}”`, k: 'spark', sub: f.s.id } : { t: `Add notes for ${f.s.name}`, k: 'note', sub: f.s.id });
    }
    if (weak.length) tasks.push({ t: `Practice weak topic: ${weak[i % weak.length].topic}`, k: 'target' });
    if (future && (ex.left - i) % 3 === 0 && i < n - 1) tasks.push({ t: 'Take a timed practice exam', k: 'flag' });
    if (future && i === n - 1) tasks.push({ t: ex.left - i <= 1 ? 'Light review, then rest early' : 'Full practice exam', k: 'clock' });
    days.push({ date, focus: f?.s, tasks });
  }
  return { days, exam: future ? ex : null };
}
function recommendations() {
  const out = []; const due = dueRefs().length; const sk = streakInfo();
  if (due) out.push({ icon: 'play', t: `Review ${plural(due, 'card')} due today`, s: 'Spaced repetition works best when you keep up.', act: 'reviewall' });
  if (sk.cur > 0 && !sk.today) out.push({ icon: 'flame', t: `Keep your ${sk.cur}-day streak alive`, s: 'Study for a few minutes today.', act: 'startpomo' });
  const w = weakTopics()[0]; if (w) out.push({ icon: 'target', t: `Strengthen “${w.topic}”`, s: `You got ${w.total - w.wrong} of ${w.total} right so far.`, act: 'practicetopic', data: w.topic });
  const hard = allCards().filter(x => isHard(x.card)).length; if (hard) out.push({ icon: 'bulb', t: `${plural(hard, 'card keeps', 'cards keep')} tripping you up`, s: 'Practice your difficult cards in Smart Study.', act: 'learnhardall' });
  const raw = notes().find(n => (n.body || '').length > 200 && !decks().some(d => d.note === n.id)); if (raw) out.push({ icon: 'spark', t: `Turn “${raw.title || 'your note'}” into flashcards`, s: 'Active recall beats rereading.', act: 'gencards', data: raw.id });
  const nosum = notes().find(n => (n.body || '').length > 400 && !n.summary); if (nosum && aiReady()) out.push({ icon: 'layers', t: `Summarize “${nosum.title || 'a note'}”`, s: 'Get the key points and highlighted terms.', act: 'opennote', data: nosum.id });
  if (!notes().length) out.push({ icon: 'pill', t: 'Make your first drug card', s: 'Or type notes, or upload a lecture PDF, DOCX or TXT file.', act: 'drugcard' });
  if (!subjects().length) out.push({ icon: 'book', t: 'Set up your pharmacy subjects', s: 'Keep Pharmacology, Pharmaceutics and the rest organized.', act: 'go', data: 'subjects' });
  return out.slice(0, 5);
}

/* ---------- pomodoro ---------- */
const fmtClock = ms => { const s = Math.ceil(ms / 1000); return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };
const P = { mode: 'work', running: false, endAt: 0, rem: 0, count: 0, ...ls.get('sg-pomo', {}) };
const durFor = m => settings()[m] * 60000;
P.left = () => P.running ? Math.max(0, P.endAt - Date.now()) : (P.rem || durFor(P.mode));
const savePomo = () => ls.set('sg-pomo', { mode: P.mode, running: P.running, endAt: P.endAt, rem: P.rem, count: P.count });
let actx = null;
function beep() { try { if (!actx) return; const t = actx.currentTime; [0, 0.25, 0.5].forEach((d, i) => { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = i === 2 ? 880 : 660; g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.25, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.22); o.connect(g).connect(actx.destination); o.start(t + d); o.stop(t + d + 0.25); }); } catch { } }
function logPartial() { if (P.mode !== 'work') return; const used = (durFor('work') - P.left()) / 60000; if (used >= 1 && P.running) logAct({ min: Math.floor(used) }); }
function pomoDone() {
  beep();
  if (P.mode === 'work') { logAct({ min: settings().work, pomo: 1 }); P.count++; P.mode = P.count % settings().longEvery === 0 ? 'long' : 'short'; toast('Focus session complete! Time for a break.'); }
  else { P.mode = 'work'; toast('Break is over. Ready to focus?'); }
  P.running = false; P.rem = 0; savePomo(); paintPomo(true);
}
function pomoCard() {
  const total = durFor(P.mode), left = P.left();
  const todayPomo = getDoc('act_' + today())?.pomo || 0;
  return `<div class="card pomo" id="pomo"><div class="row between"><h3>${ic('clock', 18)} Focus timer</h3><button class="ib" data-act="pomoset" aria-label="Timer settings">${ic('gear', 18)}</button></div>
  <div class="seg pseg">${[['work', 'Focus'], ['short', 'Short break'], ['long', 'Long break']].map(([k, l]) => `<button class="${P.mode === k ? 'on' : ''}" data-act="pomomode" data-m="${k}">${l}</button>`).join('')}</div>
  <div class="pring"><div id="pomoring">${ring(pct(total - left, total), 190, 12)}</div><div class="pclock"><b id="pomoclock">${fmtClock(left)}</b><span>${P.mode === 'work' ? 'Stay focused' : 'Rest your eyes'}</span></div></div>
  <div class="row" style="justify-content:center"><button class="btn" data-act="pomotoggle" style="min-width:130px">${P.running ? ic('pause') + 'Pause' : ic('play') + (left < total ? 'Resume' : 'Start')}</button><button class="btn ghost" data-act="pomoreset" aria-label="Reset">${ic('reset')}Reset</button></div>
  <p class="tiny muted" style="text-align:center">${plural(todayPomo, 'focus session')} today · ${settings().work}/${settings().short}/${settings().long} min</p></div>`;
}
function paintPomo(full) {
  const el = $('#pomo'); if (!el) return;
  if (full) { el.outerHTML = pomoCard(); return; }
  const total = durFor(P.mode), left = P.left();
  const c = $('#pomoclock'); if (c) c.textContent = fmtClock(left);
  const r = $('#pomoring'); if (r) r.innerHTML = ring(pct(total - left, total), 190, 12);
}
setInterval(() => {
  if (P.running) { if (P.left() <= 0) pomoDone(); else paintPomo(false); document.title = fmtClock(P.left()) + ' · StudyGenius'; }
  else if (document.title !== 'StudyGenius') document.title = 'StudyGenius';
  const s = R.sub; if (s?.session === 'quiz' && s.deadline && !s.finished) { const left = s.deadline - Date.now(); const t = $('#qtimer'); if (t) { t.textContent = fmtClock(Math.max(0, left)); t.classList.toggle('low', left < 60000); } if (left <= 0) { toast('Time is up!'); finishQuiz(s); } }
}, 1000);
Object.assign(ACT, {
  pomotoggle: () => {
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); actx.resume?.(); } catch { }
    if (P.running) { P.rem = P.left(); P.running = false; } else { P.endAt = Date.now() + P.left(); P.running = true; }
    savePomo(); paintPomo(true);
  },
  pomoreset: () => { logPartial(); P.running = false; P.rem = 0; savePomo(); paintPomo(true); },
  pomomode: d => { logPartial(); P.mode = d.m; P.running = false; P.rem = 0; savePomo(); paintPomo(true); },
  startpomo: () => { go('home'); setTimeout(() => { if (!P.running) ACT.pomotoggle(); $('#pomo')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 60); },
  pomoset: () => openModal(`<h2>Focus timer</h2><div class="two">${[['work', 'Focus (minutes)'], ['short', 'Short break'], ['long', 'Long break'], ['longEvery', 'Long break after every']].map(([k, l]) => `<label class="f">${l}<input type="number" id="ps_${k}" min="1" max="${k === 'longEvery' ? 10 : 120}" value="${settings()[k]}"></label>`).join('')}</div>
    <div class="row between"><button class="btn ghost sm" data-act="pomodefaults">Use 25 / 5 / 15</button><div class="row"><button class="btn ghost" data-act="closemodal">Cancel</button><button class="btn" data-act="savepomoset">Save</button></div></div>`),
  pomodefaults: () => { [['work', 25], ['short', 5], ['long', 15], ['longEvery', 4]].forEach(([k, v]) => { $('#ps_' + k).value = v; }); },
  savepomoset: () => { const st = settings(); const v = k => clamp(Math.round(+$('#ps_' + k).value || DEFAULTS[k]), 1, k === 'longEvery' ? 10 : 120); put({ ...st, work: v('work'), short: v('short'), long: v('long'), longEvery: v('longEvery') }); if (!P.running) P.rem = 0; savePomo(); closeModal(); render(true); },
  practicetopic: d => { T.chat = null; T.ctx = ''; T.draft = `I keep getting questions about “${d.t || d.data}” wrong. Explain it simply with an example, then give me 3 practice questions with answers at the end.`; go('tutor'); },
  learnhardall: () => startLearn(null, 'Difficult cards', 'hard', null),
  gencards: d => openGenerate({ src: 'note', noteId: d.data }),
  rec: (d, el) => { const r = recommendations()[+d.i]; if (!r) return; if (r.act === 'go') go(r.data); else if (r.act === 'opennote') go('notes', { note: r.data, tab: 'study' }); else ACT[r.act]?.({ data: r.data, t: r.data, tab: r.data }, el); },
  plantask: d => { const k = d.k; if (k === 'cards') ACT.reviewall(); else if (k === 'bulb' && d.sub) { const x = subjectStats(d.sub); startLearn(x.decks.map(dd => dd.id), subName(d.sub) + ' · Smart study', 'smart', null); } else if (k === 'spark') openGenerate({ sub: d.sub || '' }); else if (k === 'note') go('subjects', { subject: d.sub }); else if (k === 'target') ACT.practicetopic({ t: d.t.replace(/^Practice weak topic: /, '') }); else if (k === 'flag' || k === 'clock') { QSET.exam = true; ACT.newquiz(); } },
  firstsubs: d => { const ex = subjects().find(x => x.name.toLowerCase() === d.n.toLowerCase()); if (ex) { remove(ex.id); render(true); return; } const s = addSubject(d.n); if (s) render(true); },
});

/* ---------- home ---------- */
function greet() { const h = new Date().getHours(); return h < 5 ? 'Up late' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; }
VIEWS.home = () => {
  const st = settings(); const t = totals(); const sk = streakInfo();
  const todayAct = getDoc('act_' + today()) || {}; const minToday = todayAct.min || 0;
  const due = dueRefs().length; const name = displayName().split(' ')[0];
  const fresh = !notes().length && !decks().length && !quizzes().length;
  const have = n => subjects().some(s => s.name.toLowerCase() === n.toLowerCase());
  const ex = examInfo(); const plan = studyPlan(); const recs = recommendations();
  const hero = fresh
    ? `<section class="hero"><div class="hero-l"><p class="hi">${greet()}${name ? ', ' + esc(name) : ''}</p><h2>Welcome to StudyGenius</h2><p class="lead">Your AI study buddy for pharmacy school. Three steps to studying smarter:</p>
      <ol class="steps"><li><b>Pick your subjects</b><div class="row" style="margin-top:8px">${SUGGESTED.map(n => `<button class="chip glass ${have(n) ? 'picked' : ''}" data-act="firstsubs" data-n="${esc(n)}" ${have(n) ? 'aria-pressed="true"' : ''}>${ic(have(n) ? 'check' : 'plus', 15)}${esc(n)}</button>`).join('')}${subjects().filter(x => !SUGGESTED.some(n => n.toLowerCase() === x.name.toLowerCase())).map(x => `<span class="chip glass picked">${ic('check', 15)}${esc(x.name)}</span>`).join('')}<button class="chip glass" data-act="newsub">${ic('edit', 15)}Other…</button></div></li><li><b>Add a lecture</b>: type notes, start a drug card, or upload a PDF, DOCX or TXT file.</li><li><b>Make flashcards and board-exam style quizzes</b>, then let spaced repetition do the rest.</li></ol>
      <div class="row"><button class="btn white" data-act="newnote">${ic('plus')}Write a note</button><button class="btn glassb" data-act="upmat">${ic('upload')}Upload a file</button></div></div>
      <div class="hero-art" aria-hidden="true"><div class="bubble b1"><small>Owlie says</small>Hoo! Ready to master your drugs today?</div><div class="owl-float">${owl(180)}</div><div class="bubble b2"><small>Tip</small>Upload your lecture PDF and I’ll make the flashcards.</div></div></section>`
    : `<section class="hero"><div class="hero-l"><p class="hi">${owl(40, 'happy')}${greet()}${name ? ', ' + esc(name) : ''}</p><h2>${due ? `${plural(due, 'card is', 'cards are')} ready for review` : 'You’re all caught up'}</h2><p class="lead">${esc(motto())}</p>
      <div class="row">${due ? `<button class="btn white" data-act="reviewall">${ic('play')}Start review</button>` : `<button class="btn white" data-act="opengen">${ic('spark')}Make flashcards</button>`}<button class="btn glassb" data-act="newquiz">${ic('quiz')}Quick quiz</button></div></div>
      <div class="hero-stats"><div class="hs ring-stat"><div class="mini-ring big">${ring(pct(minToday, st.goalMin), 104, 10, '#fff')}<b>${Math.round(minToday)}<small>/${st.goalMin}m</small></b></div><span>Today’s goal</span></div>
      <div class="hs"><b>${ic('flame', 22)} ${sk.cur}</b><span>day streak${sk.best > sk.cur ? ` · best ${sk.best}` : ''}</span></div><div class="hs"><b>${ic('cards', 22)} ${todayAct.cards || 0}</b><span>cards today</span></div></div></section>`;
  return `<div class="wrap fade">${hero}
  ${ex && ex.left >= 0 ? `<div class="examcard"><div class="big">${ex.left}</div><div class="grow"><b>${ex.left === 0 ? 'Exam day' : plural(ex.left, 'day')} until ${esc(ex.name)}</b><div class="small">${ex.date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}${ex.subs.length ? ' · ' + ex.subs.map(s => esc(s.name)).join(', ') : ''}</div></div><button class="btn sm" data-act="examquiz">${ic('flag', 16)}Practice exam</button></div>` : ''}
  <div class="homegrid">
   ${pomoCard()}
   <div class="card stack"><div class="row between"><h3>${ic('cal', 18)} Today’s plan</h3><button class="btn sm ghost" data-act="go" data-tab="progress">Full schedule</button></div>
    ${plan.days[0]?.tasks.length ? `<div class="list">${plan.days[0].tasks.map(tk => `<button class="item task" data-act="plantask" data-k="${tk.k}" data-sub="${esc(tk.sub || '')}" data-t="${esc(tk.t)}"><span class="tico">${ic(tk.k, 18)}</span><span class="grow t">${esc(tk.t)}</span>${ic('next', 16)}</button>`).join('')}</div>` : '<p class="small muted">Add subjects and notes, and your daily plan will appear here.</p>'}
    <div class="quick4">${[['newnote', 'note', 'New note'], ['upmat', 'upload', 'Upload file'], ['opengen', 'spark', 'Flashcards'], ['asktutor', 'chat', 'Ask tutor']].map(([a, i, l]) => `<button class="qact" data-act="${a}">${ic(i, 22)}<span>${l}</span></button>`).join('')}</div></div>
  </div>
  <div class="cols2">
   <div class="card stack"><h3>${ic('bulb', 18)} Recommended for you</h3>${recs.length ? `<div class="list">${recs.map((r, i) => `<button class="item" data-act="rec" data-i="${i}"><span class="tico">${ic(r.icon, 18)}</span><div class="grow"><div class="t">${esc(r.t)}</div><div class="s">${esc(r.s)}</div></div>${ic('next', 16)}</button>`).join('')}</div>` : '<p class="small muted">Nothing urgent. Great time to learn something new!</p>'}</div>
   <div class="card stack"><div class="row between"><h3>${ic('book', 18)} Subjects</h3><button class="btn sm ghost" data-act="go" data-tab="subjects">All subjects</button></div>
    ${subjects().length ? `<div class="list">${subjects().slice(0, 6).map(s => { const x = subjectStats(s.id); return `<button class="item" data-act="gosub" data-id="${esc(s.id)}"><span class="swatch" style="background:${esc(s.color)}">${esc(s.name[0].toUpperCase())}</span><div class="grow"><div class="row between"><span class="t">${esc(s.name)}</span><span class="tiny muted">${x.progress}%</span></div><div class="bar" style="margin-top:6px"><i style="width:${x.progress}%;background:${esc(s.color)}"></i></div></div></button>`; }).join('')}</div>` : `<p class="small muted">No subjects yet.</p><button class="btn sm" data-act="go" data-tab="subjects">${ic('plus', 16)}Add subjects</button>`}</div>
  </div>
  <div class="card"><div class="row between"><h3>${ic('chart', 18)} This week</h3><span class="small muted">${fmtMin(weekDays().reduce((a, d) => a + d.min, 0))} studied · total ${fmtMin(t.min)}</span></div>${weekChart()}</div>
  </div>`;
};
Object.assign(ACT, {
  asktutor: () => { T.chat = null; go('tutor'); },
  gosub: d => go('subjects', { subject: d.id }),
  examquiz: () => { QSET.exam = true; ACT.newquiz(); },
});
function weekDays() { return Array.from({ length: 7 }, (_, i) => { const d = addDays(new Date(), i - 6); const a = getDoc('act_' + dayKey(d)) || {}; return { d, min: a.min || 0, cards: a.cards || 0 }; }); }
function weekChart() {
  const w = weekDays(); const goal = settings().goalMin; const max = Math.max(goal * 1.2, ...w.map(x => x.min), 1);
  return `<div class="week"><div class="wplot"><div class="goal" style="bottom:${goal / max * 100}%"><span>goal ${goal}m</span></div>${w.map(x => `<div class="wcol"><i style="height:${x.min ? Math.max(4, x.min / max * 100) : 0}%" class="${x.min >= goal ? 'met' : ''}"></i></div>`).join('')}</div>
  <div class="wlab">${w.map((x, i) => `<div class="${i === 6 ? 'today' : ''}"><b>${x.min ? Math.round(x.min) + 'm' : '–'}</b><span>${i === 6 ? 'Today' : x.d.toLocaleDateString(undefined, { weekday: 'short' })}</span></div>`).join('')}</div></div>`;
}

/* ---------- progress ---------- */
VIEWS.progress = () => {
  const t = totals(); const sk = streakInfo(); const subs = subjects(); const ws = weakTopics();
  const hard = allCards().filter(x => isHard(x.card)).slice(0, 8); const plan = studyPlan(); const goals = settings().goals || [];
  const days = Array.from({ length: 84 }, (_, i) => { const d = addDays(new Date(), i - 83); const a = getDoc('act_' + dayKey(d)) || {}; return { d, v: (a.min || 0) + (a.cards || 0) * 0.3 + (a.quiz || 0) * 3 }; });
  const lvl = v => v <= 0 ? 0 : v < 10 ? 1 : v < 25 ? 2 : v < 50 ? 3 : 4;
  const badges = BADGES.map(([n, desc, i, f]) => ({ n, desc, i, got: f(t) }));
  return `<div class="wrap fade">
  <div class="sec-h"><div><h2>Progress</h2><p class="muted">${badges.filter(b => b.got).length} of ${badges.length} badges earned · ${esc(motto())}</p></div></div>
  <div class="kpis">${[['clock', fmtMin(t.min), 'total study time'], ['flame', sk.cur, `day streak · best ${sk.best}`], ['cards', t.cards, 'cards reviewed'], ['quiz', t.qavg == null ? '–' : t.qavg + '%', `quiz average · ${plural(t.quizzes, 'quiz', 'quizzes')}`], ['bulb', t.st.mast, `cards mastered of ${t.nCards}`]].map(([i, v, l]) => `<div class="kpi"><span class="kico">${ic(i, 18)}</span><b>${v}</b><span>${l}</span></div>`).join('')}</div>
  <div class="cols2">
   <div class="card"><div class="row between"><h3>Weekly activity</h3><span class="small muted">minutes per day</span></div>${weekChart()}</div>
   <div class="card stack"><div class="row between"><h3>Last 12 weeks</h3><span class="tiny muted">darker = more study</span></div><div class="heat">${days.map(x => `<i class="l${lvl(x.v)}" title="${x.d.toLocaleDateString()}"></i>`).join('')}</div>
    <div class="row tiny muted" style="gap:6px;justify-content:flex-end">Less ${[0, 1, 2, 3, 4].map(l => `<i class="hk l${l}"></i>`).join('')} More</div></div>
  </div>
  <div class="cols2">
   <div class="card stack"><h3>Subject progress</h3>${subs.length ? subs.map(s => { const x = subjectStats(s.id); return `<button class="sprow" data-act="gosub" data-id="${esc(s.id)}"><div class="row between"><span class="row" style="gap:8px"><span class="dot" style="background:${esc(s.color)}"></span><b>${esc(s.name)}</b></span><span class="small"><b>${x.progress}%</b></span></div><div class="bar"><i style="width:${x.progress}%;background:${esc(s.color)}"></i></div><div class="tiny muted">${x.st.mastery}% of ${plural(x.cards.length, 'card')} memorized · quiz avg ${x.qavg == null ? '–' : x.qavg + '%'}</div></button>`; }).join('') : '<p class="small muted">Add subjects to track progress per class.</p>'}</div>
   <div class="card stack"><div class="row between"><h3>Quiz performance</h3><button class="btn sm ghost" data-act="go" data-tab="quizzes">All quizzes</button></div>${quizzes().length ? `<div class="qbars">${quizzes().slice(0, 12).reverse().map(q => `<div class="qb" title="${esc(q.title)}: ${quizPct(q)}%"><i style="height:${Math.max(4, quizPct(q))}%;background:${quizPct(q) >= 75 ? 'var(--grad)' : quizPct(q) >= 50 ? '#ff9d5c' : 'var(--bad)'}"></i><span>${quizPct(q)}</span></div>`).join('')}</div>` : '<p class="small muted">Take a quiz to see your scores here.</p>'}</div>
  </div>
  <div class="cols2">
   <div class="card stack"><h3>${ic('target', 18)} Weak topics</h3>${ws.length ? weakList(ws) : '<p class="small muted">No weak topics found yet. They appear once you have answered a few questions on a topic.</p>'}</div>
   <div class="card stack"><div class="row between"><h3>${ic('bulb', 18)} Difficult cards</h3>${hard.length ? `<button class="btn sm" data-act="learnhardall">Practice them</button>` : ''}</div>${hard.length ? `<div class="list">${hard.map(x => `<button class="item" data-act="gotodeck" data-id="${esc(x.d)}"><div class="grow"><div class="t">${esc(x.card.q)}</div><div class="s">${esc(x.deck.title)} · missed ${plural(x.card.wrong || x.card.lapses || 0, 'time')}</div></div></button>`).join('')}</div>` : '<p class="small muted">No difficult cards. Cards you keep missing will show up here.</p>'}</div>
  </div>
  <div class="card stack"><div class="row between"><h3>${ic('cal', 18)} ${plan.exam ? `Exam plan: ${esc(plan.exam.name)} in ${plural(plan.exam.left, 'day')}` : 'Your study schedule for the next 7 days'}</h3><button class="btn sm ghost" data-act="examsetup">${ic('flag', 16)}${plan.exam ? 'Edit exam' : 'Set an exam date'}</button></div>
   <p class="small muted">Built automatically from your weakest subjects, due cards and weak topics. It updates as you study.</p>
   <div class="plan">${plan.days.map((d, i) => `<div class="pday ${i === 0 ? 'today' : ''}"><div class="pdh"><b>${i === 0 ? 'Today' : d.date.toLocaleDateString(undefined, { weekday: 'short' })}</b><span>${d.date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>${d.focus ? `<span class="pill" style="background:${esc(d.focus.color)};color:#fff">${esc(d.focus.name)}</span>` : ''}</div><ul>${d.tasks.map(tk => `<li>${esc(tk.t)}</li>`).join('') || '<li class="muted">Free day</li>'}</ul></div>`).join('')}</div></div>
  <div class="cols2">
   <div class="card stack"><h3>${ic('trophy', 18)} Achievements</h3><div class="badges">${badges.map(b => `<div class="badge ${b.got ? 'got' : ''}" title="${esc(b.desc)}"><span>${ic(b.i, 24)}</span><b>${esc(b.n)}</b><small>${esc(b.desc)}</small></div>`).join('')}</div></div>
   <div class="card stack"><h3>${ic('flag', 18)} Learning goals</h3>
    <div class="list">${goals.map(g => `<div class="goal-row ${g.done ? 'done' : ''}"><label class="check grow"><input type="checkbox" data-ch="goaldone" value="${esc(g.id)}" ${g.done ? 'checked' : ''}><span>${esc(g.text)}</span></label><button class="ib" data-act="delgoal" data-id="${esc(g.id)}" aria-label="Remove goal">${ic('x', 16)}</button></div>`).join('') || '<p class="small muted">Set goals like “Master the periodic table” or “Score 90% in Math quizzes”.</p>'}</div>
    <div class="row"><input type="text" id="goalin" placeholder="Add a learning goal" class="grow" maxlength="120"><button class="btn" data-act="addgoal">${ic('plus', 18)}Add</button></div>
    <p class="tiny muted">Daily goal: ${settings().goalMin} minutes and up to ${settings().newPerDay} new cards. Change it in Settings.</p></div>
  </div></div>`;
};
CHANGE.goaldone = el => { const st = settings(); put({ ...st, goals: st.goals.map(g => g.id === el.value ? { ...g, done: el.checked } : g) }); if (el.checked) toast('Goal achieved. Well done!'); };
Object.assign(ACT, {
  addgoal: () => { const v = $('#goalin').value.trim(); if (!v) { $('#goalin').focus(); return; } const st = settings(); put({ ...st, goals: [...(st.goals || []), { id: uid(), text: v, done: false, created: Date.now() }] }); render(true); },
  delgoal: d => { const st = settings(); put({ ...st, goals: st.goals.filter(g => g.id !== d.id) }); render(true); },
  examsetup: () => go('settings'),
});
KEYS.push(e => { if (e.key === 'Enter' && document.activeElement?.id === 'goalin') { ACT.addgoal(); return true; } return false; });

/* ---------- settings & account ---------- */
VIEWS.settings = () => {
  const st = settings(); const n = displayName();
  if (S.admin === undefined) { S.admin = null; api('/admin/status').then(r => { S.admin = r; if (R.tab === 'settings') render(false); }).catch(() => { }); }
  const A = S.admin;
  return `<div class="wrap fade narrow">
  <div class="sec-h"><h2>Settings</h2></div>
  <div class="card stack"><h3>${ic('user', 18)} Account</h3>
   <div class="row"><span class="avatar big">${esc((n || 'S')[0].toUpperCase())}</span><div class="grow"><b>${esc(n || 'Student')}</b><div class="small muted">${esc(S.user?.email || '')} · member since ${S.user?.createdAt ? new Date(S.user.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : 'today'}</div></div><button class="btn ghost" data-act="logout">${ic('back', 18)}Log out</button></div>
   <label class="f">Your name<input type="text" id="setname" value="${esc(n)}" maxlength="40" autocomplete="name"></label>
   <details class="pw"><summary>Change password</summary><div class="stack" style="margin-top:12px">
    <label class="f">Current password<input type="password" id="pwcur" autocomplete="current-password"></label>
    <label class="f">New password<input type="password" id="pwnew" autocomplete="new-password" minlength="8"><span class="hint">At least 8 characters.</span></label>
    <p class="ferr" id="pwerr" role="alert"></p><button class="btn sm" data-act="changepw" style="justify-self:start">Update password</button></div></details></div>
  <div class="card stack"><h3>${ic('eye', 18)} Appearance</h3><div class="seg">${[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']].map(([k, l]) => `<button class="${st.theme === k ? 'on' : ''}" data-act="settheme" data-t="${k}">${l}</button>`).join('')}</div></div>
  <div class="card stack"><h3>${ic('target', 18)} Study goals</h3><div class="two"><label class="f">Daily study goal (minutes)<input type="number" id="setgoal" min="5" max="600" value="${st.goalMin}"></label><label class="f">New flashcards per day<input type="number" id="setnew" min="0" max="200" value="${st.newPerDay}"></label></div>
   <p class="small muted">Focus timer: ${st.work} min focus, ${st.short} min short break, ${st.long} min long break. <a href="#" data-act="pomoset">Change</a></p></div>
  <div class="card stack" id="examsec"><h3>${ic('flag', 18)} Exam & board exam prep</h3><p class="small muted">Set your next exam (a major exam or the pharmacist licensure exam) and StudyGenius builds a day-by-day schedule, shows a countdown on Home and offers timed practice exams.</p>
   <div class="two"><label class="f">Exam name<input type="text" id="setexn" value="${esc(st.examName || '')}" placeholder="e.g. Pharmacology finals" maxlength="60"></label><label class="f">Exam date<input type="date" id="setexd" value="${esc(st.examDate || '')}" min="${today()}"></label></div>
   ${subjects().length ? `<div class="f">Subjects in this exam<div class="typegrid">${subjects().map(s => `<label class="check"><input type="checkbox" class="exsub" value="${esc(s.id)}" ${(st.examSubs || []).includes(s.id) ? 'checked' : ''}>${esc(s.name)}</label>`).join('')}</div></div>` : ''}
   ${st.examDate ? `<button class="btn sm ghost" data-act="clearexam" style="justify-self:start">${ic('x', 16)}Clear exam</button>` : ''}</div>
  <div class="row" style="justify-content:flex-end"><button class="btn" data-act="savesettings">${ic('check')}Save settings</button></div>
  <div class="card stack"><h3>${ic('spark', 18)} AI</h3><p class="small muted">${aiReady() ? `AI features are powered by Google Gemini${S.config?.model ? ` (${esc(S.config.model)})` : ''}.` : (A?.owner ? 'Demo mode: AI is off until you add a Gemini API key below. ' : 'Demo mode: AI is off until the site owner adds a Gemini API key. ') + 'Offline tools (flashcards from “Term: definition” lines, Smart Study and quizzes built from your flashcards) still work.'}</p>
   <div class="row"><span class="aichip ${aiReady() ? 'ready' : 'off'}"><i></i>${aiReady() ? 'AI ready' : 'Demo mode'}</span></div>
   ${A?.owner ? `<div class="stack ownerbox"><label class="f">Gemini API key (site owner only)<span class="pwbox"><input type="password" id="gkey" autocomplete="off" spellcheck="false" autocapitalize="off" placeholder="${A.keySource === 'none' ? 'Paste your key from aistudio.google.com/apikey' : 'Saved key ' + esc(A.keyHint) + '. Paste a new one to replace it'}"></span><span class="hint">Only you can see this box. The key is checked with Google, then stored encrypted on the server. Never share it in chats or messages.</span><span class="ferr" id="gkeyerr" role="alert"></span></label>
    <div class="row"><button class="btn sm" data-act="savegkey" id="gkeybtn">${ic('check', 16)}Save key</button>${A.keySource === 'settings' ? `<button class="btn sm danger" data-act="delgkey">${ic('trash', 16)}Remove key</button>` : ''}</div>
    ${A.keySource === 'server' ? '<p class="tiny muted">A key is also set on the server (GEMINI_API_KEY), and that one is used first.</p>' : ''}</div>` : ''}</div>
  ${A?.owner ? acctCard() : ''}
  <div class="card stack"><h3>${ic('layers', 18)} Your data</h3><p class="small muted">Export a backup of everything (subjects, notes, flashcards, quizzes, progress) as a JSON file, or import one.</p>
   <div class="row"><button class="btn ghost" data-act="exportdata">${ic('down', 18)}Export backup</button><button class="btn ghost" data-act="importdata">${ic('upload', 18)}Import backup</button><button class="btn danger" data-act="wipe">${ic('trash', 18)}Delete all study data</button></div>
   <p class="tiny muted">${S.docs.size} saved items, stored privately in your account.</p></div>
  <div class="card stack dangerzone"><h3>${ic('x', 18)} Delete account</h3><p class="small muted">Permanently deletes your account and all your study data.</p><button class="btn danger" data-act="delaccount" style="justify-self:start">Delete my account</button></div>
  </div>`;
};
function acctCard() {
  if (S.accts === undefined) { S.accts = null; api('/admin/users').then(r => { S.accts = r.users; if (R.tab === 'settings') render(false); }).catch(e => { S.accts = { error: e.message }; if (R.tab === 'settings') render(false); }); }
  const L = S.accts, others = Array.isArray(L) ? L.filter(u => !u.you) : [];
  const day = d => new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  return `<div class="card stack" id="acctsec"><h3>${ic('user', 18)} Accounts on your site</h3><p class="small muted">Only you, the site owner, can see this list.</p>
   ${L === null ? '<p class="small muted"><span class="spin"></span> Loading accounts…</p>' : L.error ? `<p class="ferr">${esc(L.error)}</p>` : `<ul class="acctlist">${L.map(u => `<li><div class="acctinfo"><b>${esc(u.name)}</b>${u.you ? ' <span class="pill">You · owner</span>' : ''}<span class="tiny muted">${esc(u.email)} · joined ${day(u.createdAt)} · ${u.items} study item${u.items === 1 ? '' : 's'}</span></div>${u.you ? '' : `<button class="btn sm ghost" data-act="rmacct" data-id="${esc(u.id)}" aria-label="Remove ${esc(u.email)}">${ic('trash', 16)}Remove</button>`}</li>`).join('')}</ul>
   ${others.length ? `<button class="btn danger" data-act="rmothers" style="justify-self:start">${ic('trash', 18)}Remove all other accounts (${others.length})</button>` : '<p class="small muted">Yours is the only account.</p>'}`}</div>`;
}
function rmModal(title, list, ids) {
  openModal(`<div class="row" style="gap:12px">${owl(56)}<h2>${esc(title)}</h2></div>
    <p class="muted">This permanently deletes ${list.length === 1 ? 'this account' : `these ${list.length} accounts`} and all their flashcards, notes, quizzes and progress. ${list.length === 1 ? 'They' : 'These people'} can sign up again later, but their old data won’t come back. This cannot be undone.</p>
    <ul class="acctlist small">${list.map(u => `<li><div class="acctinfo"><b>${esc(u.name)}</b><span class="tiny muted">${esc(u.email)}</span></div></li>`).join('')}</ul>
    <label class="f">Type your password to confirm<input type="password" id="rmpw" autocomplete="current-password" autofocus></label><p class="ferr" id="rmerr" role="alert"></p>
    <div class="row" style="justify-content:flex-end"><button class="btn ghost" data-act="closemodal">Cancel</button><button class="btn danger" data-act="rmgo" data-ids="${esc(ids)}">Remove</button></div>`);
}
Object.assign(ACT, {
  rmacct: d => { const u = S.accts.find(x => x.id === d.id); if (u) rmModal(`Remove ${u.name}’s account?`, [u], u.id); },
  rmothers: () => { const o = S.accts.filter(u => !u.you); rmModal(`Remove ${o.length} other account${o.length === 1 ? '' : 's'}?`, o, '*'); },
  rmgo: async (d, el) => {
    const err = $('#rmerr'); err.textContent = ''; el.disabled = true;
    try {
      const body = { password: $('#rmpw').value };
      const r = d.ids === '*' ? await api('/admin/users/remove-others', { method: 'POST', body }) : await api(`/admin/users/${encodeURIComponent(d.ids)}/remove`, { method: 'POST', body });
      closeModal(); S.accts = undefined; render(false); toast(`Removed ${r.removed} account${r.removed === 1 ? '' : 's'}`);
    } catch (e) { err.textContent = e.message; el.disabled = false; }
  },
});
Object.assign(ACT, {
  settheme: d => { put({ ...settings(), theme: d.t }); applyTheme(); render(true); },
  savesettings: async () => {
    const st = settings(); const num = (id, a, b, def) => clamp(Math.round(+$(id).value || def), a, b);
    put({ ...st, goalMin: num('#setgoal', 5, 600, 30), newPerDay: num('#setnew', 0, 200, 20), examName: $('#setexn').value.trim(), examDate: $('#setexd').value, examSubs: [...document.querySelectorAll('.exsub:checked')].map(x => x.value) });
    const name = $('#setname').value.trim();
    if (name && name !== S.user.name) { try { S.user = (await api('/auth/me', { method: 'PATCH', body: { name } })).user; } catch (e) { toast(e.message); } }
    render(true); toast('Settings saved');
  },
  clearexam: () => { put({ ...settings(), examName: '', examDate: '', examSubs: [] }); render(true); },
  changepw: async () => {
    const err = $('#pwerr'); err.textContent = '';
    try { await api('/auth/password', { method: 'POST', body: { current: $('#pwcur').value, next: $('#pwnew').value } }); $('#pwcur').value = ''; $('#pwnew').value = ''; toast('Password updated'); }
    catch (e) { err.textContent = e.message; }
  },
  savegkey: async () => {
    const inp = $('#gkey'), err = $('#gkeyerr'), btn = $('#gkeybtn'); err.textContent = '';
    const key = inp.value.trim(); if (!key) { err.textContent = 'Paste your Gemini API key first.'; inp.focus(); return; }
    btn.disabled = true; btn.innerHTML = '<span class="spin"></span>Checking with Google…';
    try {
      const r = await api('/admin/gemini-key', { method: 'POST', body: { key } });
      inp.value = ''; S.admin = { ...S.admin, keySource: r.keySource, keyHint: r.keyHint, ai: r.ai };
      S.config.ai = true; S.config.images = true; S.ai = 'ready'; S.imgAI = true;
      if ($('#banner').dataset.kind === 'demo') setBanner('');
      paintAI(); render(true); toast('AI is on! Owlie is ready.');
    } catch (e) { err.textContent = e.message; btn.disabled = false; btn.innerHTML = 'Save key'; }
  },
  delgkey: async () => {
    if (!(await confirmBox('Remove the AI key?', 'AI features will switch off for everyone on the site until you add a key again.', 'Remove'))) return;
    try { const r = await api('/admin/gemini-key', { method: 'DELETE' }); S.admin = { ...S.admin, keySource: r.keySource, keyHint: '' }; if (!r.ai) { S.config.ai = false; S.ai = 'off'; S.imgAI = false; setBanner('Demo mode: AI features are off because no Gemini API key is set. Offline tools still work.', 'demo'); } paintAI(); render(true); toast('Key removed'); }
    catch (e) { toast(e.message); }
  },
  logout: async () => { try { await api('/auth/logout', { method: 'POST', body: {} }); } catch { } S.mode = 'out'; location.href = '/'; },
  delaccount: () => openModal(`<div class="row" style="gap:12px">${owl(56)}<h2>Delete your account?</h2></div><p class="muted">This permanently deletes your account and all ${S.docs.size} study items. Export a backup first if you might want them later. This cannot be undone.</p>
    <label class="f">Type your password to confirm<input type="password" id="delpw" autocomplete="current-password" autofocus></label><p class="ferr" id="delerr" role="alert"></p>
    <div class="row" style="justify-content:flex-end"><button class="btn ghost" data-act="closemodal">Cancel</button><button class="btn danger" data-act="delaccountgo">Delete account</button></div>`),
  delaccountgo: async () => {
    try { await api('/auth/me', { method: 'DELETE', body: { password: $('#delpw').value } }); S.mode = 'out'; location.href = '/'; }
    catch (e) { $('#delerr').textContent = e.message; }
  },
  exportdata: () => {
    const data = JSON.stringify({ app: 'StudyGenius', version: 1, exported: new Date().toISOString(), docs: [...S.docs.values()] }, null, 1);
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' })); a.download = `StudyGenius backup ${today()}.json`;
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); toast('Backup downloaded');
  },
  importdata: () => { const f = $('#jsonin'); f.value = ''; f.click(); },
  wipe: async () => {
    if (!(await confirmBox('Delete all your study data?', `This removes all ${S.docs.size} items: subjects, notes, flashcards, quizzes, chats and progress. Your account stays. Export a backup first if you might want it back. This cannot be undone.`, 'Delete everything'))) return;
    try { await api('/docs', { method: 'DELETE' }); S.docs = new Map(); T.chat = null; toast('All study data deleted'); go('home'); }
    catch (e) { toast(e.message); }
  },
});
const KINDS = ['settings', 'sub', 'note', 'deck', 'quiz', 'act', 'chat'];
$('#jsonin').addEventListener('change', async e => {
  const f = e.target.files?.[0]; if (!f) return;
  let docs;
  try { const j = JSON.parse(await f.text()); docs = (Array.isArray(j) ? j : j.docs || []).filter(d => d && typeof d === 'object' && KINDS.includes(d.k) && /^[A-Za-z0-9_\-.~:@+]{1,120}$/.test(String(d.id))); if (!docs.length) throw 0; }
  catch { toast('That file is not a StudyGenius backup.'); return; }
  if (!(await confirmBox(`Import ${plural(docs.length, 'item')}?`, 'Items from the backup are added to your account. Items with the same ID are replaced by the backup copy.', 'Import', false))) return;
  try { const r = await api('/docs/import', { method: 'POST', body: { docs } }); await loadDocs(false); toast(`Imported ${plural(r.saved, 'item')}`); }
  catch (er) { toast(er.message); }
});
