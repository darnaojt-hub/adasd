/* ---------- spaced repetition ---------- */
const isNewCard = c => !c.last;
const isDue = (c, now = Date.now()) => !isNewCard(c) && (c.due || 0) <= now;
const cardStatus = c => isNewCard(c) ? 'new' : (c.ivl || 0) >= 21 ? 'mast' : (c.ivl || 0) >= 3 ? 'rev' : 'learn';
const STATUS = { new: 'New', learn: 'Learning', rev: 'Reviewing', mast: 'Mastered' };
const isHard = c => (c.lapses || 0) >= 2 || (c.reps > 1 && (c.ease || 2.5) < 2.05) || ((c.wrong || 0) >= 2 && (c.wrong || 0) > (c.right || 0));
function deckStats(cards) {
  const st = { total: cards.length, new: 0, learn: 0, rev: 0, mast: 0, due: 0, hard: 0 };
  for (const c of cards) { st[cardStatus(c)]++; if (isDue(c)) st.due++; if (isHard(c)) st.hard++; }
  st.mastery = st.total ? Math.round((st.mast + st.rev * 0.6 + st.learn * 0.25) / st.total * 100) : 0;
  return st;
}
function nextIvl(c, g) {
  const ivl = c.ivl || 0, ease = c.ease || 2.5;
  if (g === 0) return 0;
  if (g === 1) return Math.max(1, Math.round(ivl * 1.2));
  if (g === 2) return ivl < 1 ? 1 : ivl < 3 ? 3 : Math.round(ivl * ease);
  return ivl < 1 ? 4 : Math.round(ivl * ease * 1.3);
}
const ivlLabel = (c, g) => { const n = nextIvl(c, g); return n === 0 ? '<1m' : n < 30 ? n + 'd' : n < 365 ? Math.round(n / 30) + 'mo' : (n / 365).toFixed(1) + 'y'; };
function schedule(c, g) {
  const wasNew = isNewCard(c);
  c.ease = c.ease || 2.5;
  if (g === 0) { if (!wasNew) c.lapses = (c.lapses || 0) + 1; c.ivl = 0; c.ease = Math.max(1.3, c.ease - 0.2); c.due = Date.now() + 60000; c.wrong = (c.wrong || 0) + 1; }
  else { c.ivl = nextIvl(c, g); c.ease = clamp(c.ease + (g === 1 ? -0.15 : g === 3 ? 0.15 : 0), 1.3, 3.2); c.due = startOfDay() + c.ivl * DAY; c.right = (c.right || 0) + 1; }
  c.reps = (c.reps || 0) + 1; c.last = Date.now();
  if (wasNew) logAct({ nw: 1 });
  logAct({ cards: 1, ok: g > 0 ? 1 : 0, tot: 1 });
}
const allCards = () => decks().flatMap(d => (d.cards || []).map(c => ({ d: d.id, c: c.id, card: c, deck: d })));
const refCard = r => getDoc(r.d)?.cards?.find(c => c.id === r.c);
function newLeftToday() { return Math.max(0, settings().newPerDay - (getDoc('act_' + today())?.nw || 0)); }
function dueRefs(deckIds) {
  const pool = allCards().filter(x => !deckIds || deckIds.includes(x.d));
  const due = pool.filter(x => isDue(x.card)).sort((a, b) => (a.card.due || 0) - (b.card.due || 0));
  const fresh = pool.filter(x => isNewCard(x.card)).slice(0, newLeftToday());
  return [...due, ...fresh].map(({ d, c }) => ({ d, c }));
}
function saveCard(r, mut) { const d = getDoc(r.d); if (!d) return; const c = d.cards.find(x => x.id === r.c); if (!c) return; mut(c); putQuiet(d); }

/* ---------- offline card extraction (no AI) ---------- */
function extractCards(text) {
  const out = [], seen = new Set();
  const drug = (String(text).match(/^\s*generic name\s*:\s*(.+)$/im) || [])[1]?.trim();
  const fields = typeof DRUG_FIELDS !== 'undefined' ? DRUG_FIELDS.map(f => f.toLowerCase()) : [];
  const add = (t, d, verb) => {
    t = t.replace(/^[\s"'“”]+|[\s"'“”]+$/g, ''); d = d.trim().replace(/\s+/g, ' ');
    if (/^drug card$/i.test(t)) return;
    if (drug && fields.includes(t.toLowerCase())) { if (t.toLowerCase() === 'generic name') return; t = `${drug}: ${t.toLowerCase()}`; }
    const k = norm(t); if (!k || seen.has(k) || k.split(' ').length > 9 || d.length < 3) return; seen.add(k);
    const q = !verb ? t : /refers to|means/.test(verb) ? `What does “${t}” mean?` : `What ${/are|were/.test(verb) ? 'are' : 'is'} ${t}?`;
    out.push({ q, a: d.charAt(0).toUpperCase() + d.slice(1) });
  };
  for (let line of String(text).split(/\n+/)) {
    line = line.replace(/^\s*(?:[-*•▪◦·]|\d+[.)])\s*/, '').trim();
    if (line.length < 5 || line.length > 500) continue;
    const m = line.match(/^([^:–—=]{2,70}?)\s*(?::|\s[–—-]\s|=)\s*(.{3,})$/);
    if (m && !/https?$/i.test(m[1])) { add(m[1], m[2]); continue; }
    for (const s of line.match(/[^.!?]+[.!?]?/g) || []) {
      const m2 = s.trim().match(/^([A-Z][^,.;:()]{1,60}?)\s+(is defined as|is called|refers to|means|is|are|was|were)\s+(.{8,})$/);
      if (m2) add(m2[1], m2[3].replace(/[.!?]$/, ''), m2[2]);
    }
  }
  return out.slice(0, 80);
}

/* ---------- question building from flashcards (Smart Study + offline quizzes) ---------- */
const STOP = new Set('about above after again against because before being below between both could doing during each further having other their there these those through under until which while would should shall whose where when what with from into than that them then they this your also only very more most such some'.split(' '));
const words = s => String(s).trim().split(/\s+/).filter(Boolean);
function buildQuestions(refs, types, pool) {
  const ok = { mcq: pool.length >= 4, tf: pool.length >= 2 };
  const items = []; let t = 0;
  for (const r of refs) {
    const c = refCard(r); if (!c) continue;
    const feas = types.filter(ty => {
      if (ty === 'mcq' || ty === 'tf') return ok[ty];
      if (ty === 'ident') return words(c.q).length <= 7 || words(c.a).length <= 5;
      if (ty === 'fill') return words(c.a).length >= 4 && words(c.a).some(w => w.replace(/[^\p{L}\p{N}-]/gu, '').length >= 5);
      return true;
    });
    const ty = feas.length ? feas[t++ % feas.length] : 'flash';
    const others = shuffle(pool.filter(o => o.id !== c.id && norm(o.a) !== norm(c.a)));
    const base = { ref: r, topic: c.topic || '' };
    if (ty === 'mcq') items.push({ ...base, type: 'mcq', q: c.q, choices: shuffle([c.a, ...others.slice(0, 3).map(o => o.a)]), answer: c.a, explanation: `The answer is: ${c.a}` });
    else if (ty === 'tf') { const truth = Math.random() < 0.5; const shown = truth ? c.a : others[0].a; items.push({ ...base, type: 'tf', q: c.q, shown, choices: ['True', 'False'], answer: truth ? 'True' : 'False', explanation: truth ? `Yes, that is correct: ${c.a}` : `That answer belongs to another card. The correct answer is: ${c.a}` }); }
    else if (ty === 'ident') { if (words(c.q).length <= 7) items.push({ ...base, type: 'ident', q: `Identify the term: ${c.a}`, answer: c.q.replace(/^what (is|are|does) |\?$|“|”| mean\??$/gi, '').trim(), explanation: `This describes “${c.q}”.` }); else items.push({ ...base, type: 'ident', q: c.q, answer: c.a, explanation: `The answer is: ${c.a}` }); }
    else if (ty === 'fill') {
      const ws = words(c.a); const cand = ws.map((w, i) => [w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''), i]).filter(([w]) => w.length >= 5 && !STOP.has(w.toLowerCase())).sort((a, b) => b[0].length - a[0].length).slice(0, 3);
      const [w, i] = cand[Math.floor(Math.random() * cand.length)];
      const blanked = ws.map((x, j) => j === i ? x.replace(w, '____') : x).join(' ');
      items.push({ ...base, type: 'fill', q: `${c.q}\n${blanked}`, answer: w, explanation: `Full answer: ${c.a}` });
    }
    else items.push({ ...base, type: 'flash', q: c.q, answer: c.a, explanation: '' });
  }
  return items;
}
function pickForStudy(deckIds, n = 12, mode = 'smart') {
  const pool = allCards().filter(x => !deckIds || deckIds.includes(x.d));
  let list;
  if (mode === 'hard') list = pool.filter(x => isHard(x.card));
  else {
    const score = x => (isDue(x.card) ? 0 : isHard(x.card) ? 1 : isNewCard(x.card) ? 2 : 3) * 10 + (x.card.ease || 2.5);
    list = [...pool].sort((a, b) => score(a) - score(b));
  }
  return { refs: shuffle(list.slice(0, n).map(({ d, c }) => ({ d, c }))), pool: pool.map(x => x.card) };
}

/* ---------- sessions ---------- */
function endSession() {
  if (R.tab === 'notes' && R.sub?.note) leaveNote();
  const s = R.sub;
  if (s?.session && s.start && !s.logged) { s.logged = true; const m = sessionMinutes(s.start); if (m > 0) logAct({ min: m }); }
}
function startReview(refs, title, back) {
  if (!refs.length) { toast('Nothing to review right now. Nice work!'); return; }
  setSub({ session: 'review', title, refs: refs.map(r => ({ ...r })), i: 0, flip: false, start: Date.now(), counts: [0, 0, 0, 0], tries: {}, back });
}
function startBrowse(deckId, shuffled) {
  const d = getDoc(deckId); if (!d?.cards?.length) { toast('This deck has no cards yet.'); return; }
  const ids = d.cards.map(c => c.id);
  setSub({ session: 'browse', deck: deckId, order: shuffled ? shuffle(ids) : ids, i: 0, flip: false, shuffled: !!shuffled, start: Date.now(), back: { deck: deckId } });
}
function startLearn(deckIds, title, mode, back) {
  const { refs, pool } = pickForStudy(deckIds, 12, mode);
  if (!refs.length) { toast(mode === 'hard' ? 'No difficult cards. You are on top of it!' : 'Add some cards first.'); return; }
  const items = buildQuestions(refs, ['mcq', 'tf', 'ident', 'fill', 'flash'], pool);
  setSub({ session: 'learn', title, items, i: 0, ans: null, score: 0, start: Date.now(), missed: [], back });
}

function sessionTop(s, n, extra = '') {
  return `<div class="sess-top"><button class="ib" data-act="sessback" aria-label="Leave session">${ic('x')}</button>
  <div class="grow"><div class="row between tiny muted"><span>${esc(s.title || '')}</span><span>${Math.min(s.i + 1, n)} / ${n}</span></div><div class="bar" style="margin-top:6px"><i style="width:${pct(s.i, n)}%"></i></div></div>${extra}</div>`;
}
function viewReview(s) {
  const n = s.refs.length;
  if (s.i >= n) return doneScreen(s, `Reviewed ${plural(s.counts.reduce((a, b) => a + b, 0), 'card')}`, `<div class="kpis" style="width:100%">${['Again', 'Hard', 'Good', 'Easy'].map((l, i) => `<div class="kpi"><b>${s.counts[i]}</b><span>${l}</span></div>`).join('')}</div>`);
  const c = refCard(s.refs[s.i]);
  if (!c) { s.i++; return viewReview(s); }
  const st = cardStatus(c);
  return `<div class="wrap sess">${sessionTop(s, n)}
  ${flipCard(c, s.flip, `<span class="pill ${st}">${STATUS[st]}</span>${isHard(c) ? ' <span class="pill hard">Difficult</span>' : ''}`)}
  ${s.flip ? `<div class="grades">${[['Again', 'bad'], ['Hard', 'hot'], ['Good', 'ok'], ['Easy', 'pri']].map(([l, k], g) => `<button class="grade g-${k}" data-act="grade" data-g="${g}"><b>${l}</b><span>${ivlLabel(c, g)}</span><kbd>${g + 1}</kbd></button>`).join('')}</div>`
      : `<button class="btn big" data-act="flip">${ic('eye')}Show answer <kbd>Space</kbd></button>`}
  </div>`;
}
function flipCard(c, flipped, meta = '') {
  return `<div class="flip ${flipped ? 'on' : ''}" data-act="flip" role="button" tabindex="0" aria-label="Flashcard, tap to flip">
  <div class="in"><div class="face f"><div class="meta">${meta}</div><div class="qa">${esc(c.q)}</div><div class="hint">Tap to flip</div></div>
  <div class="face b"><div class="meta">Answer</div><div class="qa">${esc(c.a)}</div></div></div></div>`;
}
function viewBrowse(s) {
  const d = getDoc(s.deck); if (!d) return '';
  const order = s.order.filter(id => d.cards.some(c => c.id === id)); const n = order.length;
  const c = d.cards.find(x => x.id === order[Math.min(s.i, n - 1)]); if (!c) return '';
  return `<div class="wrap sess">${sessionTop({ ...s, title: d.title }, n, `<button class="ib ${s.shuffled ? 'onb' : ''}" data-act="bshuffle" aria-label="Shuffle">${ic('shuffle')}</button>`)}
  ${flipCard(c, s.flip, `<span class="pill ${cardStatus(c)}">${STATUS[cardStatus(c)]}</span>`)}
  <div class="row" style="justify-content:center"><button class="btn ghost" data-act="bprev" ${s.i <= 0 ? 'disabled' : ''}>${ic('back')}Previous</button><button class="btn" data-act="bnext">${s.i >= n - 1 ? 'Finish' : 'Next'}${ic('next')}</button></div>
  <p class="tiny muted" style="text-align:center">Keys: Space flips, arrows move. Browsing doesn’t change your review schedule.</p></div>`;
}
function doneScreen(s, headline, body) {
  const m = sessionMinutes(s.start);
  return `<div class="wrap sess"><div class="card done fade"><div class="confetti owl-float">${owl(120, 'happy')}</div><h2>${esc(headline)}</h2><p class="muted">${esc(cheer())}${m ? ` You studied for ${plural(m, 'minute')}.` : ''}</p>${body}
  <div class="row" style="justify-content:center"><button class="btn" data-act="sessback">Done</button></div></div></div>`;
}
const CHEERS = ['Every review makes the next one easier.', 'Small steps every day add up to big results.', 'Your future self will thank you for this.', 'Consistency beats cramming. Keep it going!', 'You are building memories that last.'];
const cheer = () => CHEERS[Math.floor(Math.random() * CHEERS.length)];

function questionBody(it, ans, idPrefix = 'qa') {
  const show = !!ans;
  let body = '';
  if (it.type === 'tf') body = `<p class="tfq">${esc(it.q)}</p><div class="tfshown"><span class="tiny muted">Answer given</span><div>${esc(it.shown || '')}</div></div><p class="tiny muted">Is this answer correct?</p>`;
  else if (it.type === 'fill' || (it.type !== 'tf' && it.q.includes('\n'))) { const [q, ...rest] = it.q.split('\n'); body = `<p class="qq">${esc(q)}</p>${rest.length ? `<p class="blank">${esc(rest.join(' ')).replace(/_{3,}/g, '<span class="gap">____</span>')}</p>` : ''}`; }
  else body = `<p class="qq">${esc(it.q)}</p>`;
  const typeLbl = { mcq: 'Multiple choice', tf: 'True or false', ident: 'Identification', fill: 'Fill in the blank', flash: 'Flashcard' }[it.type] || '';
  let ctl = '';
  if (it.type === 'mcq' || it.type === 'tf') ctl = `<div class="choices ${it.type}">${it.choices.map((ch, i) => {
    const cls = !show ? '' : ch === it.answer ? 'right' : ch === ans.given ? 'wrong' : 'dim';
    return `<button class="choice ${cls}" data-act="pick" data-i="${i}" ${show ? 'disabled' : ''}><kbd>${it.type === 'tf' ? (i ? 'F' : 'T') : 'ABCD'[i]}</kbd><span>${esc(ch)}</span></button>`;
  }).join('')}</div>`;
  else if (it.type === 'flash') ctl = show ? `<div class="flashans"><span class="tiny muted">Answer</span><div>${esc(it.answer)}</div></div>`
    : `<div class="row"><button class="btn ghost grow" data-act="reveal">${ic('eye')}Show answer</button></div>`;
  else ctl = `<form class="row typein"><input type="text" id="${idPrefix}in" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Type your answer" value="${esc(ans?.given || '')}" ${show ? 'disabled' : 'autofocus'} enterkeyhint="done"><button class="btn" data-act="check" ${show ? 'disabled' : ''}>Check</button></form>`;
  return `<div class="qcard card fade"><div class="row between"><span class="pill">${typeLbl}</span>${it.topic ? `<span class="tiny muted">${esc(it.topic)}</span>` : ''}</div>${body}${ctl}</div>`;
}
function feedback(it, ans, nextLbl = 'Continue', extra = '') {
  if (!ans) return '';
  if (it.type === 'flash' && ans.ok == null) return `<div class="row" style="justify-content:center"><button class="btn danger" data-act="selfgrade" data-ok="0">${ic('x')}Didn’t know</button><button class="btn" data-act="selfgrade" data-ok="1">${ic('check')}Knew it</button></div>`;
  return `<div class="fb ${ans.ok ? 'good' : 'bad'} fade"><div class="row between"><b>${ans.ok ? 'Correct!' : 'Not quite.'}</b>${!ans.ok && (it.type === 'ident' || it.type === 'fill') && !ans.over ? `<button class="btn sm ghost" data-act="override">I was right</button>` : ''}</div>
  ${!ans.ok ? `<p>Correct answer: <b>${esc(it.answer)}</b></p>` : ''}${it.explanation ? `<p class="small">${esc(it.explanation)}</p>` : ''}
  <div class="row" style="justify-content:flex-end">${extra}<button class="btn" data-act="qnext" autofocus>${nextLbl}${ic('next')}</button></div></div>`;
}
function viewLearn(s) {
  const n = s.items.length;
  if (s.i >= n) return doneScreen(s, `You scored ${s.score} of ${n}`, `<div class="score-ring">${ring(pct(s.score, n), 120, 12)}<b>${pct(s.score, n)}%</b></div>
    ${s.missed.length ? `<div class="list" style="width:100%;text-align:left">${s.missed.map(m => `<div class="item" style="cursor:default"><div class="grow"><div class="t">${esc(m.q)}</div><div class="s" style="white-space:normal">${esc(m.a)}</div></div></div>`).join('')}</div>
    <button class="btn line" data-act="learnmissed">${ic('reset')}Study the ${plural(s.missed.length, 'one')} I missed</button>` : '<p>Perfect round!</p>'}`);
  const it = s.items[s.i];
  return `<div class="wrap sess">${sessionTop(s, n, `<span class="pill">${s.score} correct</span>`)}${questionBody(it, s.ans)}${feedback(it, s.ans)}</div>`;
}
function answerItem(s, given, forcedOk) {
  const it = (s.items || s.quiz.questions)[s.i];
  const ok = forcedOk ?? (it.type === 'mcq' || it.type === 'tf' ? given === it.answer : isClose(given, it.answer));
  return { given, ok };
}
function gradeLearn(s, ok) {
  const it = s.items[s.i];
  if (ok) s.score++; else s.missed.push({ q: it.type === 'tf' ? it.q : it.q.split('\n')[0], a: refCard(it.ref)?.a || it.answer, ref: it.ref });
  saveCard(it.ref, c => { if (!ok) schedule(c, 0); else if (isNewCard(c) || isDue(c)) schedule(c, 2); else { c.right = (c.right || 0) + 1; logAct({ cards: 1, ok: 1, tot: 1 }); } });
}
function ring(p, size = 64, w = 7, color = 'url(#rg)') {
  const r = (size - w) / 2, C = 2 * Math.PI * r;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7c3aed"/><stop offset="1" stop-color="#e0479e"/></linearGradient></defs><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="currentColor" stroke-opacity=".14" stroke-width="${w}"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - clamp(p, 0, 100) / 100)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`;
}
function sessionView() {
  const s = R.sub;
  if (s.session === 'review') return viewReview(s);
  if (s.session === 'browse') return viewBrowse(s);
  if (s.session === 'learn') return viewLearn(s);
  if (s.session === 'quiz') return viewQuiz(s);
  return '';
}

Object.assign(ACT, {
  noop: () => { },
  flip: () => { const s = R.sub; if (!s) return; if (s.session === 'review' && s.flip) return; s.flip = !s.flip; const f = document.querySelector('.flip'); if (f && s.session === 'browse') { f.classList.toggle('on', s.flip); return; } render(true); },
  grade: d => {
    const s = R.sub; const g = +d.g; const r = s.refs[s.i];
    saveCard(r, c => schedule(c, g)); s.counts[g]++;
    if (g === 0) { const k = r.d + r.c; s.tries[k] = (s.tries[k] || 0) + 1; if (s.tries[k] < 3) s.refs.push({ ...r }); }
    s.i++; s.flip = false; render(true);
  },
  sessback: () => { const b = R.sub?.back; endSession(); setSub(b || null); },
  bprev: () => { const s = R.sub; s.i = Math.max(0, s.i - 1); s.flip = false; render(true); },
  bnext: () => { const s = R.sub; if (s.i >= s.order.length - 1) { ACT.sessback(); return; } s.i++; s.flip = false; render(true); },
  bshuffle: () => { const s = R.sub; s.shuffled = !s.shuffled; const d = getDoc(s.deck); s.order = s.shuffled ? shuffle(s.order) : d.cards.map(c => c.id); s.i = 0; s.flip = false; render(true); toast(s.shuffled ? 'Cards shuffled' : 'Original order'); },
  pick: d => { const s = R.sub; if (s.ans) return; const it = (s.items || s.quiz.questions)[s.i]; const a = answerItem(s, it.choices[+d.i]); onAnswer(s, a); },
  check: () => { const s = R.sub; if (s.ans) return; const v = $('#qain')?.value || ''; if (!v.trim()) { $('#qain')?.focus(); return; } onAnswer(s, answerItem(s, v.trim())); },
  reveal: () => { const s = R.sub; s.ans = { given: '', ok: null }; render(true); },
  selfgrade: d => { const s = R.sub; s.ans.ok = d.ok === '1'; gradeLearn(s, s.ans.ok); render(true); },
  override: () => { const s = R.sub; if (!s.ans || s.ans.ok) return; s.ans.ok = true; s.ans.over = true; if (s.session === 'learn') { s.score++; s.missed.pop(); const it = s.items[s.i]; saveCard(it.ref, c => { c.lapses = Math.max(0, (c.lapses || 0) - 1); c.wrong = Math.max(0, (c.wrong || 0) - 1); schedule(c, 2); }); } else if (s.session === 'quiz') { s.answers[s.i] = s.ans; } render(true); },
  qnext: () => { const s = R.sub; if (s.session === 'quiz') return quizNext(s); s.i++; s.ans = null; render(true); },
  learnmissed: () => { const s = R.sub; const refs = s.missed.map(m => m.ref); const pool = allCards().filter(x => refs.some(r => r.d === x.d)).map(x => x.card); endSession(); setSub({ session: 'learn', title: s.title + ' · missed', items: buildQuestions(refs, ['mcq', 'ident', 'fill', 'flash'], pool), i: 0, ans: null, score: 0, start: Date.now(), missed: [], back: s.back }); },
});
function onAnswer(s, a) {
  if (s.session === 'quiz' && s.quiz.exam) { s.answers[s.i] = a; quizNext(s); return; }
  s.ans = a;
  if (s.session === 'learn') gradeLearn(s, a.ok);
  if (s.session === 'quiz') s.answers[s.i] = a;
  render(true);
}
KEYS.push(e => {
  const s = R.sub; if (!s?.session) return false;
  const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName);
  if (typing) { if (e.key === 'Enter' && !s.ans) { ACT.check(); return true; } return false; }
  if (s.session === 'review') {
    if ((e.key === ' ' || e.key === 'Enter') && !s.flip) { ACT.flip(); return true; }
    if (s.flip && /^[1-4]$/.test(e.key)) { ACT.grade({ g: +e.key - 1 }); return true; }
  }
  if (s.session === 'browse') {
    if (e.key === ' ' || e.key === 'Enter') { ACT.flip(); return true; }
    if (e.key === 'ArrowRight') { ACT.bnext(); return true; } if (e.key === 'ArrowLeft') { ACT.bprev(); return true; }
  }
  if (s.session === 'learn' || s.session === 'quiz') {
    const it = (s.items || s.quiz?.questions || [])[s.i]; if (!it) return false;
    if (s.ans && s.ans.ok != null && e.key === 'Enter') { ACT.qnext(); return true; }
    if (!s.ans && (it.type === 'mcq' || it.type === 'tf')) {
      const k = e.key.toLowerCase(); const idx = it.type === 'tf' ? { t: 0, f: 1 }[k] : 'abcd'.indexOf(k) >= 0 ? 'abcd'.indexOf(k) : /^[1-4]$/.test(k) ? +k - 1 : undefined;
      if (idx != null && idx >= 0 && it.choices[idx] != null) { ACT.pick({ i: idx }); return true; }
    }
  }
  return false;
});
