/* ---------- notes ---------- */
const DRUG_FIELDS = ['Generic name', 'Brand names', 'Drug class', 'Mechanism of action', 'Indications', 'Usual adult dose', 'Adverse effects', 'Contraindications', 'Drug interactions', 'Counselling points'];
let noteFilter = '', noteQuery = '';
function noteMatches(n) {
  if (noteFilter && n.sub !== noteFilter) return false;
  if (!noteQuery) return true;
  const q = noteQuery.toLowerCase();
  return (n.title || '').toLowerCase().includes(q) || (n.body || '').toLowerCase().includes(q) || (n.summary || '').toLowerCase().includes(q);
}
function snippet(n) {
  const b = String(n.body || '').replace(/\s+/g, ' ').trim();
  if (noteQuery) { const i = b.toLowerCase().indexOf(noteQuery.toLowerCase()); if (i > 40) return '…' + b.slice(i - 30, i + 110); }
  return b.slice(0, 140) || 'Empty note';
}
const noteRow = n => `<button class="item note" data-act="opennote" data-id="${esc(n.id)}"><span class="swatch" style="background:${esc(subColor(n.sub))}">${n.src ? ic('upload', 18) : ic('note', 18)}</span><div class="grow"><div class="t">${esc(n.title || 'Untitled note')}</div><div class="s">${esc(snippet(n))}</div><div class="row" style="gap:6px;margin-top:5px"><span class="tiny muted">${esc(subName(n.sub))} · ${ago(n.updated || n.created)}</span>${n.src ? '<span class="pill">File</span>' : ''}${n.summary ? '<span class="pill mast">Summarized</span>' : ''}${decks().some(d => d.note === n.id) ? '<span class="pill rev">Flashcards</span>' : ''}</div></div></button>`;
function noteListHtml() {
  const ns = notes().filter(noteMatches);
  return ns.length ? ns.map(noteRow).join('') : `<div class="card empty"><p>${noteQuery ? `No notes match “${esc(noteQuery)}”.` : 'No notes in this subject yet.'}</p></div>`;
}
VIEWS.notes = () => {
  if (R.sub?.note) return noteView(R.sub.note);
  const has = notes().length;
  return `<div class="wrap fade">
  <div class="sec-h"><div><h2>Notes</h2><p class="muted">Write, upload and summarize your lessons. Every note can become flashcards, a quiz or a reviewer.</p></div>
   <div class="row"><button class="btn ghost" data-act="upmat">${ic('upload')}Upload file</button>${S.imgAI && aiReady() ? `<button class="btn ghost" data-act="scan">${ic('camera')}Scan photo</button>` : ''}<button class="btn ghost" data-act="drugcard">${ic('pill')}Drug card</button><button class="btn" data-act="newnote">${ic('plus')}New note</button></div></div>
  ${has ? `<div class="row"><label class="searchbox grow">${ic('search', 18)}<input type="search" id="nsearch" data-in="nsearch" placeholder="Search your notes" value="${esc(noteQuery)}" aria-label="Search notes"></label></div>
  ${subjects().length ? `<div class="row chips"><button class="chip ${!noteFilter ? 'on' : ''}" data-act="notefilter" data-s="">All</button>${subjects().map(s => `<button class="chip ${noteFilter === s.id ? 'on' : ''}" data-act="notefilter" data-s="${esc(s.id)}"><span class="dot" style="background:${esc(s.color)}"></span>${esc(s.name)}</button>`).join('')}</div>` : ''}
  <div class="list" id="nlist">${noteListHtml()}</div>`
      : `<div class="card empty">${owl(96)}<h3>Start with your first note</h3><p>Type or paste a lecture, upload a PDF, Word or text file, or start a drug card. Then let AI summarize it and turn it into flashcards.</p><div class="row" style="justify-content:center"><button class="btn ghost" data-act="drugcard">${ic('pill')}Drug card</button><button class="btn" data-act="newnote">${ic('plus')}New note</button><button class="btn ghost" data-act="upmat">${ic('upload')}Upload PDF, DOCX or TXT</button></div></div>`}
  </div>`;
};
INPUT.nsearch = el => { noteQuery = el.value.trim(); const l = $('#nlist'); if (l) l.innerHTML = noteListHtml(); };

function highlightTerms(root, terms) {
  const list = (terms || []).map(t => String(t.term || t).trim()).filter(t => t.length > 1).sort((a, b) => b.length - a.length).slice(0, 30);
  if (!root || !list.length) return;
  const re = new RegExp('(' + list.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')', 'gi');
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const nodes = [];
  while (walker.nextNode()) { const n = walker.currentNode; if (n.parentElement.closest('mark,code,pre')) continue; re.lastIndex = 0; if (re.test(n.data)) nodes.push(n); }
  for (const n of nodes) {
    const frag = document.createDocumentFragment(); let last = 0; const s = n.data; re.lastIndex = 0; let m;
    while ((m = re.exec(s))) { frag.append(s.slice(last, m.index)); const mk = document.createElement('mark'); mk.textContent = m[0]; frag.append(mk); last = m.index + m[0].length; }
    frag.append(s.slice(last)); n.replaceWith(frag);
  }
}
function noteView(id) {
  const n = getDoc(id);
  if (!n) return `<div class="wrap"><div class="card empty"><h3>This note was deleted</h3><button class="btn" data-act="back">Back to notes</button></div></div>`;
  const tab = R.sub.tab || (n.body ? 'study' : 'write');
  const wc = (n.body || '').trim().split(/\s+/).filter(Boolean).length;
  const linkedDecks = decks().filter(d => d.note === n.id);
  if (tab === 'study') AFTER.push(() => highlightTerms($('#nread'), n.terms));
  const tools = `<div class="ntools">
   <button class="btn sm" data-act="summarize" ${aiReady() ? '' : 'disabled'}>${ic('spark', 16)}${n.summary ? 'Re-summarize' : 'Summarize & highlight'}</button>
   <button class="btn sm ghost" data-act="notecards">${ic('cards', 16)}Make flashcards</button>
   <button class="btn sm ghost" data-act="notequiz">${ic('quiz', 16)}Make a quiz</button>
   <button class="btn sm ghost" data-act="reviewer" ${aiReady() ? '' : 'disabled'}>${ic('layers', 16)}Create reviewer</button>
   <button class="btn sm ghost" data-act="noteask">${ic('chat', 16)}Ask tutor</button>
   <button class="btn sm ghost" data-act="delnote" aria-label="Delete note">${ic('trash', 16)}</button></div>`;
  return `<div class="wrap fade notepage">
  <div class="row"><button class="ib" data-act="back" aria-label="Back to notes">${ic('back')}</button><input type="text" class="ntitle grow" id="ntitle" data-in="nsave" value="${esc(n.title || '')}" placeholder="Note title" aria-label="Note title">
   <select id="nsub" data-ch="nsub" class="nsub" aria-label="Subject"><option value="">General</option>${subjects().map(s => `<option value="${esc(s.id)}" ${n.sub === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></div>
  <div class="row between"><div class="seg"><button class="${tab === 'write' ? 'on' : ''}" data-act="ntab" data-t="write">${ic('edit', 16)} Write</button><button class="${tab === 'study' ? 'on' : ''}" data-act="ntab" data-t="study">${ic('eye', 16)} Study view</button></div>
   <span class="tiny muted" id="nsaved">${n.src ? `From ${esc(n.src)} · ` : ''}${wc.toLocaleString()} words${linkedDecks.length ? ` · ${plural(linkedDecks.length, 'deck')}` : ''}</span></div>
  ${tools}
  ${tab === 'write' ? `<textarea id="nbody" class="nbody" data-in="nsave" placeholder="Type or paste your lecture notes here…&#10;&#10;Tip: lines like “Metoprolol: beta-1 selective blocker” become flashcards even without AI.">${esc(n.body || '')}</textarea>`
      : `<div class="studygrid">
     <div class="stack">${n.summary ? `<div class="card sumcard"><div class="row between"><h3>${ic('spark', 18)} Summary</h3><span class="tiny muted">AI · ${ago(n.summarizedAt || n.updated)}</span></div><p>${esc(n.summary)}</p></div>
       ${(n.keyPoints || []).length ? `<div class="card"><h3>Key points</h3><ul class="kp">${n.keyPoints.map(k => `<li>${esc(k)}</li>`).join('')}</ul></div>` : ''}`
        : `<div class="card empty" style="padding:24px"><div class="art">${ic('spark', 30)}</div><h3>Get the key ideas fast</h3><p>${aiReady() ? 'Summarize this note to get a short summary, key points and highlighted key terms.' : 'Summaries need AI, which is off in demo mode.'}</p>${aiReady() ? `<button class="btn" data-act="summarize">${ic('spark')}Summarize & highlight</button>` : ''}</div>`}
       ${(n.terms || []).length ? `<div class="card"><h3>Key terms</h3><dl class="terms">${n.terms.map(t => `<dt>${esc(t.term)}</dt><dd>${esc(t.def || '')}</dd>`).join('')}</dl></div>` : ''}</div>
     <article class="card md reader" id="nread">${n.body ? md(n.body) : '<p class="muted">This note is empty. Switch to Write to add text.</p>'}</article></div>`}
  </div>`;
}
let saveT = null;
addEventListener('pagehide', () => { if (saveT) saveNoteNow(); });
INPUT.nsave = () => {
  clearTimeout(saveT); const st = $('#nsaved'); if (st) st.textContent = 'Saving…';
  saveT = setTimeout(saveNoteNow, 700);
};
function saveNoteNow() {
  clearTimeout(saveT); saveT = null;
  const id = R.sub?.note; const n = id && getDoc(id); if (!n) return;
  const title = $('#ntitle')?.value ?? n.title, body = $('#nbody') ? $('#nbody').value : n.body;
  if (title === n.title && body === n.body) { const st = $('#nsaved'); if (st) st.textContent = 'Saved'; return; }
  if ((body || '').length > MAXTEXT + 20000) { toast('This note is very long. Split it into two notes so it can be saved.'); return; }
  putQuiet({ ...n, title, body, updated: Date.now() });
  const st = $('#nsaved'); if (st) st.textContent = 'Saved';
}
CHANGE.nsub = el => { const n = getDoc(R.sub.note); if (n) put({ ...n, sub: el.value }); };
function leaveNote() {
  if (saveT) saveNoteNow();
  const n = R.sub?.note && getDoc(R.sub.note);
  const blankCard = n && n.title.trim() === 'Drug card:' && String(n.body).trim() === DRUG_FIELDS.map(f => f + ':').join('\n');
  if (n && (blankCard || (!String(n.body || '').trim() && (!n.title || n.title === 'Untitled note') && !n.src))) remove(n.id);
}
async function summarizeNote(n) {
  if (!String(n.body || '').trim() || n.body.trim().length < 80) { toast('Add a bit more text to summarize.'); return; }
  const ctl = new AbortController();
  busyModal('Owlie is summarizing your note and finding key terms…', () => ctl.abort());
  try {
    const r = await ask(`Study the NOTE below and reply with only JSON in this shape:
{"summary":"a clear 3-6 sentence summary in plain language","keyPoints":["5 to 10 short key points"],"terms":[{"term":"an important word or phrase exactly as it appears in the note","def":"a short, simple definition"}]}
Include up to 15 of the most important terms. Use only what the note says.

NOTE TITLE: ${n.title || 'Untitled'}
NOTE:
"""
${String(n.body).slice(0, 60000)}
"""`, { signal: ctl.signal, cache: false }, true);
    const cur = getDoc(n.id) || n;
    put({ ...cur, summary: String(r?.summary || '').trim(), keyPoints: (r?.keyPoints || []).map(String).slice(0, 12), terms: (r?.terms || []).filter(t => t && t.term).map(t => ({ term: String(t.term).slice(0, 80), def: String(t.def || '').slice(0, 300) })).slice(0, 18), summarizedAt: Date.now() });
    closeModal(); R.sub.tab = 'study'; render(true); toast('Summary ready. Key terms are highlighted.');
  } catch (e) { closeModal(); toast(aiErr(e)); }
}
async function makeReviewer(n) {
  if (String(n.body || '').trim().length < 80) { toast('Add a bit more text first.'); return; }
  const ctl = new AbortController();
  const box = busyModal('Owlie is writing your reviewer…', () => ctl.abort());
  try {
    const r = await ask(`Create an exam reviewer (study guide) from the NOTE below for a pharmacy college student. For drugs, keep class, mechanism, uses, adverse effects and interactions together. Use Markdown with these sections:
## Overview (2-3 sentences)
## Key concepts (each **term** with a short explanation)
## Important facts, formulas or dates
## Common mistakes to avoid
## Quick self-check (8 questions), then the answers under "### Answers"
Be concise and accurate. Use only what the note says.

NOTE TITLE: ${n.title || 'Untitled'}
NOTE:
"""
${String(n.body).slice(0, 60000)}
"""`, { signal: ctl.signal, cache: false, onText: ({ text }) => box.stream(text) });
    const nn = put({ k: 'note', id: 'note_' + uid(), title: 'Reviewer: ' + (n.title || 'note').slice(0, 60), body: r.text, sub: n.sub || '', from: n.id, created: Date.now() });
    closeModal(); toast('Reviewer saved to your notes'); setSub({ note: nn.id, tab: 'study' });
  } catch (e) { closeModal(); toast(aiErr(e)); }
}
function scanPhotos(sub) {
  pickImages(async files => {
    const ctl = new AbortController();
    const box = busyModal(`Reading ${plural(files.length, 'photo')} with AI…`, () => ctl.abort());
    try {
      const max = 5;
      const r = await ask('These are photos of a student’s study notes, handouts or textbook pages. Transcribe all of the text faithfully in reading order, keeping headings, lists, tables (as simple lines) and formulas. Do not add commentary. Reply with only the transcription.', { signal: ctl.signal, cache: false, images: files.slice(0, max), onText: ({ text }) => box.stream(text) });
      const n = put({ k: 'note', id: 'note_' + uid(), title: 'Scanned notes ' + fmtDate(Date.now()), body: r.text, src: plural(files.length, 'photo'), sub: sub || '', created: Date.now() });
      closeModal(); toast('Your photos are now a note'); go('notes', { note: n.id, tab: 'write' });
    } catch (e) { closeModal(); toast(e?.code === 'image_rejected' ? 'That image could not be read. Try a JPEG or PNG photo.' : aiErr(e)); }
  });
}
Object.assign(ACT, {
  drugcard: () => { const n = put({ k: 'note', id: 'note_' + uid(), title: 'Drug card: ', body: DRUG_FIELDS.map(f => f + ': ').join('\n'), sub: noteFilter || R.sub?.subject || subjects().find(s => /pharmacology/i.test(s.name))?.id || '', created: Date.now() }); go('notes', { note: n.id, tab: 'write' }); setTimeout(() => { const t = $('#ntitle'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }, 50); toast('Fill in the drug name and each line. Lines become flashcards.'); },
  newnote: () => { const n = put({ k: 'note', id: 'note_' + uid(), title: '', body: '', sub: noteFilter || R.sub?.subject || '', created: Date.now() }); go('notes', { note: n.id, tab: 'write' }); setTimeout(() => $('#ntitle')?.focus(), 50); },
  opennote: d => setSub({ note: d.id }),
  notefilter: d => { noteFilter = d.s; render(true); },
  upmat: () => uploadMaterial(noteFilter || R.sub?.subject || ''),
  scan: () => scanPhotos(noteFilter || R.sub?.subject || ''),
  ntab: d => { saveNoteNow(); R.sub.tab = d.t; render(true); },
  summarize: () => { saveNoteNow(); summarizeNote(getDoc(R.sub.note)); },
  reviewer: () => { saveNoteNow(); makeReviewer(getDoc(R.sub.note)); },
  notecards: () => { saveNoteNow(); openGenerate({ src: 'note', noteId: R.sub.note }); },
  notequiz: () => { saveNoteNow(); SRC = null; go('quizzes', { setup: true, pre: { src: 'note', noteId: R.sub.note } }); },
  noteask: () => { saveNoteNow(); T.ctx = R.sub.note; T.chat = null; T.draft = ''; go('tutor'); },
  delnote: async () => { const n = getDoc(R.sub.note); if (await confirmBox('Delete this note?', `“${n.title || 'Untitled note'}” will be removed for good. Flashcards and quizzes made from it stay.`)) { clearTimeout(saveT); saveT = null; remove(n.id); setSub(null); toast('Note deleted'); } },
});
