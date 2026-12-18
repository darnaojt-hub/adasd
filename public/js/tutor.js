/* ---------- AI tutor ---------- */
const T = { chat: null, busy: false, ctl: null, stream: '', ctx: '', draft: '', err: '', showList: false };
const TUTOR_RULES = `You are Owlie, the friendly StudyGenius tutor: a patient, encouraging personal tutor for pharmacy college students (pharmacology, pharmaceutical chemistry, pharmacognosy, pharmaceutics, pharmaceutical calculations, clinical pharmacy, microbiology, pharmacy law and ethics), including licensure (board) exam review.
Pharmacy focus:
- For a drug, cover what helps a pharmacy student: drug class, mechanism of action, indications, key adverse effects, contraindications, important interactions and patient counselling points. Use generic names first; brand names only as examples.
- For pharmaceutical calculations (doses, concentrations, dilutions, alligation, reconstitution, IV flow rates, isotonicity), show every step with units, then check the answer.
- For chemistry and pharmacognosy, explain structures, functional groups, structure-activity relationships and natural sources clearly.
- Offer a memory aid or mnemonic when it helps.
- This is for studying. When discussing doses for real patients, add one short reminder to confirm with official references (product label, formulary) and a licensed pharmacist.
How to answer:
- Explain in simple, clear language first, then add depth if it helps. Define jargon.
- Use short paragraphs, bullet lists and **bold** for key terms. Use headings only for long answers.
- Give a relatable real-world example when explaining a concept.
- For problems (math, science, accounting, code), solve step by step, number the steps, explain each one, and state the final answer clearly.
- When asked about an answer, explain why it is correct and why the other choices are wrong.
- When asked for practice questions, give them, then the answers at the end under "Answers".
- If study material is provided, base your answers on it and say when something is not covered by it.
- Be accurate. If you are not sure, say so.
- End with one short check-your-understanding question when it helps learning, but not after every message.`;
const QUICK = [
  ['Explain simply', 'Explain this in simple terms, like I’m new to the topic: ', true],
  ['Drug profile', 'Give me a drug profile (class, mechanism of action, uses, adverse effects, contraindications, interactions, counselling points) for '],
  ['Mechanism of action', 'Explain the mechanism of action step by step for '],
  ['Solve a calculation', 'Solve this pharmaceutical calculation step by step with units: '],
  ['Compare drugs', 'Compare these drugs side by side (class, mechanism, uses, key adverse effects): '],
  ['Mnemonic', 'Give me an easy mnemonic to remember ', true],
  ['Practice questions', 'Make 5 board-exam style practice questions (with answers at the end) about ', true],
];
function tutorAbout(q, a) {
  const txt = `Can you explain this question I got wrong?\n\nQuestion: ${q.q}${q.type === 'tf' && q.shown ? `\nStatement to judge: ${q.shown}` : ''}${q.choices && q.type === 'mcq' ? `\nChoices: ${q.choices.join(' | ')}` : ''}\nMy answer: ${a?.given || '(none)'}\nCorrect answer: ${q.answer}\n\nWhy is the correct answer right, and what should I remember next time?`;
  T.chat = null; T.draft = txt; T.err = '';
  go('tutor');
}
function curChat() { return T.chat ? getDoc(T.chat) : null; }
VIEWS.tutor = () => {
  const c = curChat(); const turns = c?.turns || [];
  const ctxNote = getDoc(T.ctx);
  const list = chats();
  AFTER.push(() => { const t = $('#tin'); if (t) { autoGrow(t); } scrollChat(); });
  return `<div class="tutor">
  <aside class="tlist ${T.showList ? 'show' : ''}"><button class="btn" data-act="newchat">${ic('plus')}New chat</button>
   <div class="tiny muted" style="padding:6px 4px 0">Recent chats</div>
   ${list.length ? list.slice(0, 40).map(ch => `<div class="tchat ${T.chat === ch.id ? 'on' : ''}"><button data-act="openchat" data-id="${esc(ch.id)}"><span>${esc(ch.title || 'Chat')}</span><span class="tiny muted">${ago(ch.updated)}</span></button><button class="ib" data-act="delchat" data-id="${esc(ch.id)}" aria-label="Delete chat">${ic('trash', 16)}</button></div>`).join('') : '<p class="tiny muted" style="padding:4px">Your conversations are saved here.</p>'}
  </aside>
  <section class="tmain">
   <div class="tbar"><button class="btn sm ghost tlistbtn" data-act="togglelist">${ic('chat', 16)}Chats</button>
    <label class="ctxsel">${ic('note', 16)}<select id="tctx" data-ch="tctx" aria-label="Study material for the tutor"><option value="">No material: general tutor</option>${notes().map(n => `<option value="${esc(n.id)}" ${T.ctx === n.id ? 'selected' : ''}>Use: ${esc(n.title || 'Untitled')}</option>`).join('')}</select></label></div>
   <div class="msgs" id="msgs">
    ${!turns.length && !T.busy ? `<div class="twelcome"><div class="owl-float">${owl(110)}</div><h2>Hi${displayName() ? ', ' + esc(displayName().split(' ')[0]) : ''}! What are we learning today?</h2>
      <p class="muted">${ctxNote ? `I’ll answer using “${esc(ctxNote.title)}”.` : 'Ask me about drugs, mechanisms, side effects or calculations, or pick a note above so I answer from your own lecture.'}</p>
      <div class="sugg">${(ctxNote ? [`Summarize “${ctxNote.title}” in simple words`, `What are the 5 most important ideas in “${ctxNote.title}”?`, `Quiz me on “${ctxNote.title}” one question at a time`, `What parts of “${ctxNote.title}” do students usually find hardest?`]
        : ['How do beta-blockers lower blood pressure?', 'A suspension is 250 mg/5 mL. How many mL give a 400 mg dose?', 'What is the difference between an agonist and an antagonist?', 'Give me a mnemonic for the cholinergic side effects']).map(s => `<button class="chip" data-act="sugg" data-t="${esc(s)}">${esc(s)}</button>`).join('')}</div></div>` : ''}
    ${turns.map(t => bubble(t.role, t.content)).join('')}
    ${T.busy ? `<div class="msg ai"><div class="tav">${owl(34)}</div><div class="bub md" id="streambub">${T.stream ? md(T.stream) : '<span class="typing"><i></i><i></i><i></i></span>'}</div></div>` : ''}
    ${T.err ? `<div class="msg err"><div class="bub">${esc(T.err)}</div></div>` : ''}
   </div>
   <div class="composer">
    <div class="quick">${QUICK.map(([l], i) => `<button class="chip" data-act="quick" data-i="${i}">${l}</button>`).join('')}</div>
    ${aiReady() ? '' : `<p class="small" style="color:var(--hot)">${S.ai === 'wait' ? 'Connecting to AI…' : 'The tutor needs AI, which is off because this site is in demo mode (no Gemini API key).'}</p>`}
    <div class="cbox"><textarea id="tin" rows="1" placeholder="Ask about a drug, a mechanism, or paste a calculation…" data-in="tin">${esc(T.draft)}</textarea>
     ${T.busy ? `<button class="sendb stop" data-act="tstop" aria-label="Stop">${ic('stop')}</button>` : `<button class="sendb" data-act="tsend" aria-label="Send" ${aiReady() ? '' : 'disabled'}>${ic('send')}</button>`}</div>
   </div>
  </section></div>`;
};
function bubble(role, content) {
  return role === 'user' ? `<div class="msg me"><div class="bub">${esc(content).replace(/\n/g, '<br>')}</div></div>`
    : `<div class="msg ai"><div class="tav">${owl(34)}</div><div class="bub md">${md(content)}<div class="bubact"><button class="btn sm ghost" data-act="copymsg">${ic('copy', 15)}Copy</button><button class="btn sm ghost" data-act="msgnote">${ic('note', 15)}Save as note</button></div></div></div>`;
}
function scrollChat() { const v = $('#view'); if (v && R.tab === 'tutor') v.scrollTop = v.scrollHeight; }
function autoGrow(t) { t.style.height = 'auto'; t.style.height = Math.min(220, t.scrollHeight + 2) + 'px'; }
INPUT.tin = el => { T.draft = el.value; autoGrow(el); };
CHANGE.tctx = el => { T.ctx = el.value; const c = curChat(); if (c) putQuiet({ ...c, ctx: T.ctx }); render(true); };
async function tutorSend(text) {
  text = String(text || '').trim(); if (!text || T.busy) return;
  if (!aiReady()) { T.err = 'The tutor needs AI, which is off because this site is in demo mode.'; render(true); return; }
  let c = curChat();
  if (!c) { c = { k: 'chat', id: 'chat_' + uid(), title: text.replace(/\s+/g, ' ').slice(0, 60), ctx: T.ctx, turns: [], created: Date.now() }; T.chat = c.id; }
  c = { ...c, turns: [...(c.turns || []), { role: 'user', content: text }].slice(-40) };
  put(c);
  T.draft = ''; T.busy = true; T.stream = ''; T.err = ''; T.ctl = new AbortController();
  render(true);
  const note = getDoc(c.ctx || T.ctx);
  const rules = TUTOR_RULES + (note ? `\n\nThe student is studying this material (title: "${note.title}"):\n"""\n${String(note.body || '').slice(0, 30000)}\n"""` : '') + (displayName() ? `\nThe student's name is ${displayName().split(' ')[0]}.` : '');
  const input = c.turns.slice(-16);
  try {
    const r = await ask(input, { system: rules, signal: T.ctl.signal, onText: ({ text: t }) => { T.stream = t; const b = $('#streambub'); if (b) { b.innerHTML = md(t); scrollChat(); } } });
    const cc = getDoc(c.id) || c;
    put({ ...cc, turns: [...cc.turns, { role: 'assistant', content: r.text + (r.truncated ? '\n\n*(Answer was cut short. Ask me to continue.)*' : '') }].slice(-40) });
    logAct({ asks: 1 });
  } catch (e) {
    if (e?.text && e.code !== 'refused') { const cc = getDoc(c.id) || c; put({ ...cc, turns: [...cc.turns, { role: 'assistant', content: e.text + '\n\n*(Stopped before finishing.)*' }].slice(-40) }); }
    if (e?.code !== 'cancelled') T.err = aiErr(e);
  }
  T.busy = false; T.stream = ''; T.ctl = null;
  if (R.tab === 'tutor') render(true);
}
Object.assign(ACT, {
  tsend: () => tutorSend($('#tin')?.value),
  tstop: () => T.ctl?.abort(),
  newchat: () => { T.chat = null; T.err = ''; T.showList = false; render(true); $('#tin')?.focus(); },
  openchat: d => { T.chat = d.id; T.ctx = getDoc(d.id)?.ctx || ''; T.err = ''; T.showList = false; render(true); },
  delchat: async d => { if (await confirmBox('Delete this chat?', 'The conversation will be removed.')) { remove(d.id); if (T.chat === d.id) T.chat = null; render(true); } },
  togglelist: () => { T.showList = !T.showList; render(true); },
  sugg: d => tutorSend(d.t),
  quick: d => {
    const [, pre] = QUICK[+d.i]; const t = $('#tin'); const cur = (t?.value || '').trim(); const note = getDoc(T.ctx);
    if (cur) { tutorSend(pre + cur); return; }
    if (note && QUICK[+d.i][2]) { tutorSend(pre + `my material “${note.title}”.`); return; }
    if (t) { t.value = pre; T.draft = pre; t.focus(); autoGrow(t); }
  },
  copymsg: async (d, el) => { const txt = el.closest('.bub')?.innerText.replace(/Copy\s*Save as note\s*$/, '').trim(); try { await navigator.clipboard.writeText(txt); toast('Copied'); } catch { toast('Copy is not allowed here. Select the text instead.'); } },
  msgnote: (d, el) => {
    const bubs = [...document.querySelectorAll('.msg.ai .bub')]; const i = bubs.indexOf(el.closest('.bub'));
    const ai = (curChat()?.turns || []).filter(t => t.role === 'assistant')[i]; if (!ai) return;
    const n = put({ k: 'note', id: 'note_' + uid(), title: 'Tutor: ' + (curChat().title || 'notes').slice(0, 50), body: ai.content, sub: getDoc(T.ctx)?.sub || '', created: Date.now() });
    toast('Saved to your notes'); void n;
  },
});
KEYS.push(e => {
  if (R.tab !== 'tutor' || document.activeElement?.id !== 'tin') return false;
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(hover:hover)').matches) { ACT.tsend(); return true; }
  return false;
});
