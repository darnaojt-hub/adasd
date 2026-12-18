/* ---------- quizzes ---------- */
const QTYPES = [['mcq', 'Multiple choice'], ['tf', 'True or false'], ['ident', 'Identification'], ['fill', 'Fill in the blank']];
const QSET = { n: 10, diff: 'medium', types: ['mcq', 'tf', 'ident', 'fill'], exam: false };
const DIFF_DESC = {
  easy: 'straightforward recall of key terms, definitions and facts; obvious wording.',
  medium: 'understanding and application: explain, compare, apply concepts to simple situations; plausible distractors.',
  hard: 'analysis and multi-step reasoning, subtle distinctions, close distractors and less obvious details, still answerable from the material.',
};
const TYPE_DESC = {
  mcq: '"mcq" (multiple choice: exactly 4 options in "choices"; "answer" is the exact text of the correct option)',
  tf: '"tf" (true or false: "q" is a statement; "answer" is "True" or "False")',
  ident: '"ident" (identification: describe a term, person, place, process or concept; "answer" is its name in 1-4 words)',
  fill: '"fill" (fill in the blank: one sentence with "____" in place of a key word or short phrase; "answer" is the missing text)',
};
function cleanQuestions(arr, types) {
  return (Array.isArray(arr) ? arr : []).map(q => {
    if (!q || !q.q || q.answer == null) return null;
    let type = String(q.type || '').toLowerCase();
    if (type.startsWith('mult')) type = 'mcq'; if (type.startsWith('true')) type = 'tf'; if (type.startsWith('iden')) type = 'ident'; if (type.startsWith('fill')) type = 'fill';
    if (!QTYPES.some(t => t[0] === type)) return null;
    const o = { type, q: String(q.q).trim(), answer: String(q.answer).trim(), explanation: String(q.explanation || '').trim(), topic: String(q.topic || '').trim().slice(0, 40) };
    if (type === 'mcq') {
      const strip = c => String(c).trim().replace(/^[A-E][).:]\s+/, '');
      let ch = (Array.isArray(q.choices) ? q.choices : []).map(strip).filter(Boolean);
      const L = o.answer.match(/^([A-Ea-e])[).:]?$/);
      if (L && ch['ABCDE'.indexOf(L[1].toUpperCase())]) o.answer = ch['ABCDE'.indexOf(L[1].toUpperCase())];
      else { o.answer = strip(o.answer); const hit = ch.find(c => norm(c) === norm(o.answer)); if (hit) o.answer = hit; else { ch = ch.slice(0, 3); ch.push(o.answer); } }
      ch = [...new Set(ch)]; if (ch.length < 2) return null;
      o.choices = shuffle(ch.slice(0, 5)); if (!o.choices.includes(o.answer)) o.choices[o.choices.length - 1] = o.answer;
    }
    if (type === 'tf') { o.answer = /^(t|true|yes|tama)/i.test(o.answer) ? 'True' : 'False'; o.choices = ['True', 'False']; }
    if (type === 'fill' && !/_{2,}/.test(o.q)) o.q += ' ____';
    return o;
  }).filter(Boolean);
}
function startQuiz(quiz, back) {
  const minutes = quiz.exam ? Math.max(3, Math.round(quiz.questions.length * (quiz.diff === 'hard' ? 1.5 : quiz.diff === 'easy' ? 0.75 : 1))) : 0;
  setSub({ session: 'quiz', quiz, i: 0, ans: null, answers: [], start: Date.now(), deadline: minutes ? Date.now() + minutes * 60000 : 0, back: back || null });
}
function quizNext(s) {
  s.i++; s.ans = null;
  if (s.i >= s.quiz.questions.length) return finishQuiz(s);
  render(true);
}
function finishQuiz(s) {
  if (s.finished) return; s.finished = true;
  const q = s.quiz; const n = q.questions.length;
  const answers = q.questions.map((_, i) => s.answers[i] || { given: '', ok: false, skipped: true });
  const score = answers.filter(a => a.ok).length;
  const min = sessionMinutes(s.start); s.logged = true;
  const doc = put({ k: 'quiz', id: 'quiz_' + uid(), title: q.title, sub: q.sub || '', diff: q.diff, exam: !!q.exam, src: q.src || '', note: q.note || '', deck: q.deck || '', questions: q.questions, answers: answers.map(a => ({ given: String(a.given || '').slice(0, 300), ok: !!a.ok, over: !!a.over })), score, total: n, date: Date.now(), min });
  logAct({ quiz: 1, ok: score, tot: n, min });
  q.questions.forEach((qq, i) => { if (qq.ref && !answers[i].ok) saveCard(qq.ref, c => { c.wrong = (c.wrong || 0) + 1; }); });
  R.sub = { result: doc.id, fresh: true };
  render(true);
}
function quizPct(q) { return pct(q.score, q.total); }
function viewQuiz(s) {
  const q = s.quiz, n = q.questions.length;
  const it = q.questions[s.i];
  const timer = s.deadline ? `<span class="pill timer" id="qtimer">${fmtClock(Math.max(0, s.deadline - Date.now()))}</span>` : '';
  if (q.exam) {
    return `<div class="wrap sess">${sessionTop({ ...s, title: q.title + ' · Exam mode' }, n, timer)}${questionBody(it, null)}
    <div class="row between"><button class="btn ghost" data-act="examskip">Skip</button><button class="btn line" data-act="examfinish">${ic('flag', 18)}Finish exam</button></div>
    <p class="tiny muted" style="text-align:center">Exam mode: answers and explanations are shown when you finish.</p></div>`;
  }
  return `<div class="wrap sess">${sessionTop({ ...s, title: q.title }, n, `<span class="pill">${s.answers.filter(a => a?.ok).length} correct</span>`)}${questionBody(it, s.ans)}${feedback(it, s.ans, s.i >= n - 1 ? 'See results' : 'Next question', s.ans && !s.ans.ok ? `<button class="btn ghost" data-act="tutorwhy" data-i="${s.i}">${ic('chat', 18)}Ask tutor why</button>` : '')}</div>`;
}
function resultView(id) {
  const q = getDoc(id); if (!q) return `<div class="wrap"><div class="card empty"><h3>Quiz not found</h3><button class="btn" data-act="back">Back</button></div></div>`;
  const p = quizPct(q);
  const msg = p >= 90 ? 'Outstanding! You really know this.' : p >= 75 ? 'Great job. A little review and you’ll ace it.' : p >= 50 ? 'Good effort. Focus on the ones you missed below.' : 'Keep going. Review the explanations and try again.';
  const topics = {}; q.questions.forEach((x, i) => { if (!x.topic) return; const t = topics[x.topic] || (topics[x.topic] = { ok: 0, n: 0 }); t.n++; if (q.answers[i]?.ok) t.ok++; });
  const weak = Object.entries(topics).filter(([, t]) => t.ok < t.n).sort((a, b) => a[1].ok / a[1].n - b[1].ok / b[1].n).slice(0, 5);
  return `<div class="wrap fade">
  <div class="row"><button class="ib" data-act="back" aria-label="Back">${ic('back')}</button><div class="grow"><div class="tiny muted">${esc(subName(q.sub))} · ${esc(q.diff || '')}${q.exam ? ' · exam mode' : ''} · ${fmtDate(q.date)}</div><h2 style="font-size:clamp(22px,3vw,30px)">${esc(q.title)}</h2></div><button class="ib" data-act="delquiz" data-id="${esc(q.id)}" aria-label="Delete quiz">${ic('trash')}</button></div>
  <div class="reshero"><div class="score-ring">${ring(p, 132, 13)}<b>${p}%</b></div><div class="stack grow"><h3 style="font-size:22px">${esc(msg)}</h3>
   <div class="kpis k4">${[['Correct', q.score], ['Wrong', q.total - q.score], ['Questions', q.total], ['Minutes', q.min || '<1']].map(([l, v]) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`).join('')}</div>
   ${weak.length ? `<div class="small"><b>Review these topics:</b> ${weak.map(([t, v]) => `<span class="pill hard">${esc(t)} ${v.ok}/${v.n}</span>`).join(' ')}</div>` : ''}
   <div class="row"><button class="btn" data-act="retake" data-id="${esc(q.id)}">${ic('reset')}Retake</button>${q.total - q.score ? `<button class="btn ghost" data-act="retakewrong" data-id="${esc(q.id)}">${ic('target')}Retake wrong ones</button>` : ''}<button class="btn ghost" data-act="newquiz">${ic('plus')}New quiz</button></div></div></div>
  <h3>Answers</h3>
  <div class="list">${q.questions.map((x, i) => { const a = q.answers[i] || {}; return `<div class="ares ${a.ok ? 'good' : 'bad'}"><div class="row between"><span class="tiny muted">${i + 1}. ${esc((QTYPES.find(t => t[0] === x.type) || [, ''])[1])}${x.topic ? ' · ' + esc(x.topic) : ''}</span><span class="pill ${a.ok ? 'mast' : 'hard'}">${a.ok ? 'Correct' : a.skipped ? 'Skipped' : 'Wrong'}</span></div>
   <p class="qq" style="font-size:16px">${esc(x.q)}${x.type === 'tf' && x.shown ? ` <br><span class="muted">Answer given: ${esc(x.shown)}</span>` : ''}</p>
   ${!a.ok && a.given ? `<p class="small">Your answer: <s>${esc(a.given)}</s></p>` : ''}<p class="small">Correct answer: <b>${esc(x.answer)}</b></p>${x.explanation ? `<p class="small muted">${esc(x.explanation)}</p>` : ''}
   ${!a.ok ? `<button class="btn sm ghost" data-act="tutorwhyres" data-id="${esc(q.id)}" data-i="${i}">${ic('chat', 16)}Ask the tutor to explain</button>` : ''}</div>`; }).join('')}</div></div>`;
}
function setupView() {
  const G = SRC && SRC.page ? SRC : (SRC = newSource({ allowDeck: true, page: true, ...(R.sub.pre || {}), redraw: () => render(true) }));
  if (!G.sub && R.sub.pre?.sub) G.sub = R.sub.pre.sub;
  const deckSrc = G.src === 'deck';
  return `<div class="wrap fade narrow">
  <div class="row"><button class="ib" data-act="quizback" aria-label="Back">${ic('back')}</button><h2 style="font-size:clamp(22px,3vw,30px)">Create a quiz</h2></div>
  <div class="card stack"><h3>1. Study material</h3>${srcPicker(G)}</div>
  <div class="card stack"><h3>2. Quiz settings</h3>
   <div class="two">${subSelect('gsub', G.sub || srcSubject(G))}<label class="f">Number of questions<div class="seg">${[5, 10, 20, 50].map(n => `<button type="button" class="${QSET.n === n ? 'on' : ''}" data-act="qn" data-n="${n}">${n}</button>`).join('')}</div></label></div>
   <label class="f">Difficulty<div class="seg">${['easy', 'medium', 'hard'].map(d => `<button type="button" class="${QSET.diff === d ? 'on' : ''}" data-act="qdiff" data-d="${d}">${d[0].toUpperCase() + d.slice(1)}</button>`).join('')}</div></label>
   <div class="f">Question types<div class="typegrid">${QTYPES.map(([k, l]) => `<label class="check"><input type="checkbox" data-ch="qtype" value="${k}" ${QSET.types.includes(k) ? 'checked' : ''}>${l}</label>`).join('')}</div></div>
   <label class="check examtoggle"><input type="checkbox" id="qexam" data-ch="qexam" ${QSET.exam ? 'checked' : ''}><span><b>Exam preparation mode</b><br><span class="small muted">Timed, no hints. Answers and explanations appear at the end.</span></span></label>
  </div>
  <div id="qstat" class="small"></div>
  <div class="row" style="justify-content:flex-end">${deckSrc ? `<button class="btn ${aiReady() ? 'ghost' : ''}" data-act="quizoffline">${ic('cards')}Build from my flashcards${aiReady() ? '' : ' (offline)'}</button>` : ''}${aiReady() ? `<button class="btn" data-act="quizai">${ic('spark')}Generate quiz with AI</button>` : !deckSrc ? `<p class="small muted">AI is off in demo mode. Choose “Flashcards” as the material to build an offline quiz.</p>` : ''}</div>
  </div>`;
}
let quizFilter = '';
VIEWS.quizzes = () => {
  if (R.sub?.session) return sessionView();
  if (R.sub?.setup) return setupView();
  if (R.sub?.result) return resultView(R.sub.result);
  const qs = quizzes(); const shown = qs.filter(q => !quizFilter || q.sub === quizFilter);
  const avg = qs.length ? Math.round(qs.reduce((a, q) => a + quizPct(q), 0) / qs.length) : 0;
  return `<div class="wrap fade">
  <div class="sec-h"><div><h2>Quizzes</h2><p class="muted">Generate a quiz from any material, take it, and learn from every mistake.</p></div><button class="btn" data-act="newquiz">${ic('spark')}New quiz</button></div>
  ${qs.length ? `<div class="kpis">${[['Quizzes taken', qs.length], ['Average score', avg + '%'], ['Best score', Math.max(...qs.map(quizPct)) + '%'], ['Questions answered', qs.reduce((a, q) => a + q.total, 0)]].map(([l, v]) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`).join('')}</div>
  <div class="card"><div class="row between"><h3>Recent scores</h3><span class="tiny muted">oldest to newest</span></div><div class="qbars">${qs.slice(0, 12).reverse().map(q => `<div class="qb" title="${esc(q.title)}: ${quizPct(q)}%"><i style="height:${Math.max(4, quizPct(q))}%;background:${quizPct(q) >= 75 ? 'var(--grad)' : quizPct(q) >= 50 ? '#ff9d5c' : 'var(--bad)'}"></i><span>${quizPct(q)}</span></div>`).join('')}</div></div>` : ''}
  ${subjects().length && qs.length ? `<div class="row chips"><button class="chip ${!quizFilter ? 'on' : ''}" data-act="quizfilter" data-s="">All</button>${subjects().map(s => `<button class="chip ${quizFilter === s.id ? 'on' : ''}" data-act="quizfilter" data-s="${esc(s.id)}"><span class="dot" style="background:${esc(s.color)}"></span>${esc(s.name)}</button>`).join('')}</div>` : ''}
  ${shown.length ? `<div class="list">${shown.map(quizRow).join('')}</div>` : `<div class="card empty">${owl(96)}<h3>${qs.length ? 'No quizzes in this subject' : 'No quizzes yet'}</h3><p>Choose a note, a file or your flashcards, then pick 5 to 50 questions in the types you want.</p><button class="btn" data-act="newquiz">${ic('spark')}Create your first quiz</button></div>`}
  </div>`;
};
const quizRow = q => `<button class="item" data-act="openquiz" data-id="${esc(q.id)}"><div class="mini-ring">${ring(quizPct(q), 46, 5)}<b>${quizPct(q)}</b></div><div class="grow"><div class="t">${esc(q.title)}</div><div class="s">${esc(subName(q.sub))} · ${q.total} questions · ${esc(q.diff || '')}${q.exam ? ' · exam' : ''} · ${ago(q.date)}</div></div>${ic('next', 18)}</button>`;

Object.assign(ACT, {
  newquiz: () => { SRC = null; const pre = R.sub?.subject ? { sub: R.sub.subject } : {}; go('quizzes', { setup: true, pre }); },
  quizback: () => { SRC = null; setSub(null); },
  quizfilter: d => { quizFilter = d.s; render(true); },
  openquiz: d => setSub({ result: d.id }),
  qn: d => { readSrc(SRC); QSET.n = +d.n; render(true); },
  qdiff: d => { readSrc(SRC); QSET.diff = d.d; render(true); },
  delquiz: async d => { if (await confirmBox('Delete this quiz result?', 'It will be removed from your history and progress.')) { remove(d.id); setSub(null); } },
  retake: d => { const q = getDoc(d.id); startQuiz({ ...q, questions: shuffle(q.questions).map(x => x.type === 'mcq' ? { ...x, choices: shuffle(x.choices) } : x) }, { result: q.id }); },
  retakewrong: d => { const q = getDoc(d.id); startQuiz({ ...q, title: q.title + ' · missed', questions: q.questions.filter((_, i) => !q.answers[i]?.ok) }, { result: q.id }); },
  examskip: () => quizNext(R.sub),
  examfinish: async () => { const s = R.sub; const left = s.quiz.questions.length - s.answers.filter(Boolean).length; if (left > 0 && !(await confirmBox('Finish the exam?', `${plural(left, 'question is', 'questions are')} still unanswered and will count as wrong.`, 'Finish', false))) return; finishQuiz(s); },
  tutorwhy: d => { const s = R.sub; tutorAbout(s.quiz.questions[+d.i], s.answers[+d.i]); },
  tutorwhyres: d => { const q = getDoc(d.id); tutorAbout(q.questions[+d.i], q.answers[+d.i]); },
  quizoffline: () => {
    readSrc(SRC); const d = getDoc(SRC.deckId); if (!d || (d.cards || []).length < 2) { $('#qstat').textContent = 'Pick a deck with at least 2 cards.'; return; }
    const types = QSET.types.length ? QSET.types : ['mcq'];
    const refs = shuffle(d.cards).slice(0, QSET.n).map(c => ({ d: d.id, c: c.id }));
    const qs = buildQuestions(refs, types, d.cards).filter(x => x.type !== 'flash');
    if (!qs.length) { $('#qstat').textContent = 'These cards are too long for the chosen question types. Add Multiple choice and try again.'; return; }
    if (refs.length < QSET.n) toast(`This deck has ${plural(d.cards.length, 'card')}, so the quiz has ${qs.length} questions.`);
    const quiz = { title: d.title + ' quiz', sub: G_sub(d.sub), diff: QSET.diff, exam: QSET.exam, src: 'offline', deck: d.id, questions: qs };
    SRC = null; startQuiz(quiz, null);
  },
  quizai: async () => {
    readSrc(SRC); const G = SRC; const text = srcText(G);
    const st = $('#qstat');
    if (!QSET.types.length) { st.innerHTML = '<span style="color:var(--bad)">Choose at least one question type.</span>'; return; }
    if (text.trim().length < 60) { st.innerHTML = '<span style="color:var(--bad)">Add more material first (a few sentences at least).</span>'; return; }
    const prompt = `You are an expert pharmacy professor writing a ${QSET.diff}, board-exam style quiz for a pharmacy college student.
Write exactly ${QSET.n} questions from the MATERIAL below. Use only these question types, mixed evenly: ${QSET.types.map(t => TYPE_DESC[t]).join('; ')}.
Difficulty "${QSET.diff}": ${DIFF_DESC[QSET.diff]}
Every question needs "explanation" (1-2 sentences on why the answer is right${QSET.types.includes('mcq') ? ', and for multiple choice why the tempting wrong option is wrong' : ''}) and "topic" (1-3 words). Use only facts from the material, spread the questions across all of it, never repeat a question, and keep True and False answers roughly balanced.
Reply with only JSON in this shape: {"title":"short quiz title","questions":[{"type":"mcq","q":"...","choices":["...","...","...","..."],"answer":"...","explanation":"...","topic":"..."}]}

MATERIAL:
"""
${text.slice(0, 60000)}
"""`;
    const ctl = new AbortController();
    busyModal(`Owlie is writing ${QSET.n} ${QSET.diff} questions…`, () => ctl.abort());
    try {
      const r = await ask(prompt, { signal: ctl.signal, cache: false }, true);
      const qs = cleanQuestions(r?.questions, QSET.types).slice(0, QSET.n);
      if (!qs.length) throw { code: 'invalid_json' };
      closeModal();
      const noteId = srcSaveFile(G);
      const quiz = { title: String(r.title || 'Practice quiz').slice(0, 80), sub: srcSubject(G), diff: QSET.diff, exam: QSET.exam, src: 'ai', note: noteId, deck: G.src === 'deck' ? G.deckId : '', questions: qs };
      SRC = null; startQuiz(quiz, null);
    } catch (e) { closeModal(); const s2 = $('#qstat'); if (s2) s2.innerHTML = `<span style="color:var(--bad)">${esc(aiErr(e))}</span>`; }
  },
});
const G_sub = s => (SRC && SRC.sub) || s || '';
CHANGE.qtype = el => { readSrc(SRC); QSET.types = [...document.querySelectorAll('[data-ch=qtype]:checked')].map(x => x.value); };
CHANGE.qexam = el => { QSET.exam = el.checked; };
