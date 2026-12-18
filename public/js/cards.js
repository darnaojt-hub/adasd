/* ---------- file reading (PDF, DOCX, TXT) ---------- */
const CDN = { pdf: '/vendor/pdf.min.js', pdfw: '/vendor/pdf.worker.min.js', mammoth: '/vendor/mammoth.browser.min.js' };
const loaded = {};
const loadScript = src => loaded[src] || (loaded[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { delete loaded[src]; rej(new Error('Could not load the file reader. Check your connection and try again.')); }; document.head.append(s); }));
const MAXTEXT = 180000;
async function readFileText(file, status = () => { }) {
  const name = file.name || 'file', ext = name.split('.').pop().toLowerCase();
  if (file.size > 40 * 1024 * 1024) throw new Error('That file is over 40 MB. Try a smaller file.');
  let text = '';
  if (ext === 'pdf' || file.type === 'application/pdf') {
    status('Loading PDF reader…');
    await loadScript(CDN.pdf);
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = CDN.pdfw;
    const doc = await window.pdfjsLib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
    const parts = [];
    for (let i = 1; i <= doc.numPages; i++) {
      status(`Reading page ${i} of ${doc.numPages}…`);
      const tc = await (await doc.getPage(i)).getTextContent();
      parts.push(tc.items.map(it => it.str + (it.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+\n/g, '\n'));
      if (parts.join('').length > MAXTEXT) break;
    }
    text = parts.join('\n\n');
    if (!text.trim()) throw new Error('This PDF has no selectable text (it may be scanned). Try “Scan photo” with pictures of the pages instead.');
  } else if (ext === 'docx') {
    status('Loading Word reader…');
    await loadScript(CDN.mammoth);
    status('Reading document…');
    text = (await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  } else if (['txt', 'md', 'markdown', 'csv', 'text'].includes(ext) || /^text\//.test(file.type)) {
    text = await file.text();
  } else throw new Error('Please choose a PDF, DOCX or TXT file.');
  text = text.replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
  if (!text) throw new Error('No text was found in that file.');
  const cut = text.length > MAXTEXT;
  return { text: text.slice(0, MAXTEXT), name, cut };
}
let fileCb = null;
function pickFile(cb) { fileCb = cb; const f = $('#filein'); f.value = ''; f.click(); }
$('#filein').addEventListener('change', e => { const f = e.target.files?.[0]; if (f && fileCb) fileCb(f); });
let imgCb = null;
function pickImages(cb) { imgCb = cb; const f = $('#imgin'); f.value = ''; f.click(); }
$('#imgin').addEventListener('change', e => { const f = [...(e.target.files || [])]; if (f.length && imgCb) imgCb(f); });

function newNoteFromText({ text, name, cut }, sub) {
  const n = put({ k: 'note', id: 'note_' + uid(), title: name.replace(/\.[^.]+$/, ''), body: text, src: name, sub: sub || '', created: Date.now() });
  if (cut) toast('That file was long, so only the first part was kept.');
  return n;
}
function uploadMaterial(sub) {
  pickFile(async file => {
    const box = busyModal('Reading your file…');
    try { const r = await readFileText(file, m => box.set(m)); const n = newNoteFromText(r, sub); closeModal(); toast('Material added to your notes'); go('notes', { note: n.id, tab: 'write' }); }
    catch (e) { closeModal(); toast(e.message || 'Could not read that file.'); }
  });
}
function busyModal(msg, onStop) {
  openModal(`<div class="row" style="gap:14px"><span class="spin" style="color:var(--pri)"></span><div class="grow"><h2 style="font-size:18px">Working on it</h2><p class="muted small" id="busymsg">${esc(msg)}</p></div></div>${onStop ? `<div class="row" style="justify-content:flex-end"><button class="btn ghost" data-act="busystop">${ic('stop')}Stop</button></div>` : ''}<div class="md small" id="busystream" style="max-height:40vh;overflow:auto"></div>`);
  busyStop = onStop || null;
  return { set: m => { const e = $('#busymsg'); if (e) e.textContent = m; }, stream: t => { const e = $('#busystream'); if (e) { e.innerHTML = md(t); e.scrollTop = e.scrollHeight; } } };
}
let busyStop = null;
ACT.busystop = () => { busyStop?.(); };

/* ---------- material source picker (shared by flashcards + quizzes) ---------- */
function newSource(extra = {}) { const ns = notes(); return { src: ns.length ? 'note' : 'paste', noteId: ns[0]?.id || '', text: '', fileName: '', saveNote: true, deckId: decks()[0]?.id || '', sub: '', ...extra }; }
function srcPicker(G) {
  const modes = [['note', 'A note'], ['paste', 'Paste text'], ['file', 'Upload file']].concat(G.allowDeck ? [['deck', 'Flashcards']] : []);
  let body = '';
  if (G.src === 'note') body = notes().length ? `<select id="srcnote" aria-label="Note">${notes().map(n => `<option value="${esc(n.id)}" ${G.noteId === n.id ? 'selected' : ''}>${esc(n.title || 'Untitled note')} · ${esc(subName(n.sub))}</option>`).join('')}</select>` : `<p class="muted small">You have no notes yet. Paste text or upload a file instead.</p>`;
  if (G.src === 'paste') body = `<textarea id="srctext" rows="7" placeholder="Paste a lesson, handout or reviewer here…">${esc(G.text)}</textarea>`;
  if (G.src === 'file') body = `<div class="drop"><button class="btn ghost" data-act="srcfile">${ic('upload')}Choose PDF, DOCX or TXT</button><div class="small muted" id="srcfilest">${G.fileName ? `${esc(G.fileName)} · ${G.text.length.toLocaleString()} characters ready` : 'Your file is read on this device.'}</div>${G.fileName ? `<label class="check"><input type="checkbox" id="srcsave" ${G.saveNote ? 'checked' : ''}>Also save it to my notes</label>` : ''}</div>`;
  if (G.src === 'deck') body = decks().length ? `<select id="srcdeck" aria-label="Flashcard deck">${decks().map(d => `<option value="${esc(d.id)}" ${G.deckId === d.id ? 'selected' : ''}>${esc(d.title)} · ${plural(d.cards?.length || 0, 'card')}</option>`).join('')}</select>` : `<p class="muted small">You have no flashcard decks yet.</p>`;
  return `<div class="stack"><div class="seg">${modes.map(([k, l]) => `<button type="button" class="${G.src === k ? 'on' : ''}" data-act="srcmode" data-m="${k}">${l}</button>`).join('')}</div>${body}</div>`;
}
function readSrc(G) {
  const v = id => document.getElementById(id);
  if (v('srcnote')) G.noteId = v('srcnote').value;
  if (v('srctext')) G.text = v('srctext').value;
  if (v('srcsave')) G.saveNote = v('srcsave').checked;
  if (v('srcdeck')) G.deckId = v('srcdeck').value;
  if (v('gsub')) G.sub = v('gsub').value;
}
function srcText(G) {
  if (G.src === 'note') { const n = getDoc(G.noteId); return n ? `${n.title}\n\n${n.body || ''}` : ''; }
  if (G.src === 'deck') { const d = getDoc(G.deckId); return d ? (d.cards || []).map(c => `${c.q} — ${c.a}`).join('\n') : ''; }
  return G.text || '';
}
function srcSubject(G) { if (G.sub) return G.sub; if (G.src === 'note') return getDoc(G.noteId)?.sub || ''; if (G.src === 'deck') return getDoc(G.deckId)?.sub || ''; return ''; }
function srcSaveFile(G) {
  if (G.src === 'file' && G.fileName && G.saveNote && !G.savedNoteId) { const n = newNoteFromText({ text: G.text, name: G.fileName }, srcSubject(G)); G.savedNoteId = n.id; }
  return G.savedNoteId || (G.src === 'note' ? G.noteId : '');
}
const subSelect = (id, val, label = 'Subject') => `<label class="f">${label}<select id="${id}"><option value="">General</option>${subjects().map(s => `<option value="${esc(s.id)}" ${val === s.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>`;
let SRC = null;
Object.assign(ACT, {
  srcmode: d => { readSrc(SRC); SRC.src = d.m; SRC.redraw(); },
  srcfile: () => {
    readSrc(SRC); const G = SRC;
    pickFile(async file => {
      const st = $('#srcfilest'); if (st) st.innerHTML = `<span class="spin"></span> Reading ${esc(file.name)}…`;
      try { const r = await readFileText(file, m => { const e = $('#srcfilest'); if (e) e.textContent = m; }); G.text = r.text; G.fileName = r.name; G.savedNoteId = ''; if (r.cut) toast('Long file: only the first part will be used.'); }
      catch (e) { toast(e.message || 'Could not read that file.'); }
      G.redraw();
    });
  },
});

/* ---------- AI flashcard generation ---------- */
const GEN = { n: 'auto' };
function openGenerate(pre = {}) {
  SRC = newSource({ ...pre, redraw: () => drawGen() });
  if (!SRC.sub && R.sub?.subject) SRC.sub = R.sub.subject;
  drawGen();
}
function drawGen(stat = '') {
  const G = SRC;
  openModal(`<div class="row between"><h2>Make flashcards</h2><button class="ib" data-act="closemodal" aria-label="Close">${ic('x')}</button></div>
  <p class="muted small" style="margin-top:-8px">Pick your study material. ${aiReady() ? 'Owlie (our AI) finds the key concepts and writes question-and-answer cards.' : 'AI is off in demo mode, so the offline tool turns “Term: definition” lines into cards.'}</p>
  ${srcPicker(G)}
  <div class="two">${subSelect('gsub', G.sub || srcSubject(G))}<label class="f">How many cards<div class="seg">${['auto', 10, 20, 30].map(n => `<button type="button" class="${String(GEN.n) === String(n) ? 'on' : ''}" data-act="gencount" data-n="${n}">${n === 'auto' ? 'Auto' : n}</button>`).join('')}</div></label></div>
  <div id="genstat" class="small muted">${stat}</div>
  <div class="row" style="justify-content:flex-end">${aiReady() ? `<button class="btn ghost" data-act="genoffline">Offline (no AI)</button><button class="btn" data-act="genai">${ic('spark')}Generate with AI</button>` : `<button class="btn" data-act="genoffline">${ic('cards')}Make cards offline</button>`}</div>`);
}
async function makeDeckFromCards(cards, G, title, source) {
  const noteId = srcSaveFile(G);
  const deck = put({ k: 'deck', id: 'deck_' + uid(), title: (title || 'New deck').slice(0, 80), sub: srcSubject(G), note: noteId || '', source, created: Date.now(), cards: cards.slice(0, 400) });
  return deck;
}
const cleanCards = arr => (Array.isArray(arr) ? arr : []).filter(c => c && c.q && c.a).map(c => ({ id: uid(), q: String(c.q).trim().slice(0, 600), a: String(c.a).trim().slice(0, 1200), topic: String(c.topic || '').trim().slice(0, 40), created: Date.now() }));
let genCtl = null;
Object.assign(ACT, {
  gencount: d => { readSrc(SRC); GEN.n = d.n; drawGen(); },
  genoffline: () => {
    readSrc(SRC); const text = srcText(SRC);
    const found = extractCards(text);
    if (!found.length) { const e = $('#genstat'); if (e) e.innerHTML = `<span style="color:var(--bad)">No “Term: definition” or “X is …” lines were found. Write lines like <b>Photosynthesis: how plants make food from light</b>, or use AI.</span>`; return; }
    const n = GEN.n === 'auto' ? found.length : +GEN.n;
    const title = (SRC.src === 'note' ? getDoc(SRC.noteId)?.title : SRC.fileName?.replace(/\.[^.]+$/, '')) || 'Offline deck';
    makeDeckFromCards(cleanCards(found.slice(0, n)), SRC, title, 'offline').then(d => { closeModal(); toast(`Made ${plural(d.cards.length, 'card')} offline (no AI). Edit them any time.`); go('flashcards', { deck: d.id }); });
  },
  genai: async () => {
    readSrc(SRC); const G = SRC; const text = srcText(G);
    if (text.trim().length < 60) { const e = $('#genstat'); if (e) e.innerHTML = '<span style="color:var(--bad)">Add a bit more material first (a few sentences at least).</span>'; return; }
    const count = GEN.n === 'auto' ? 'between 8 and 25 flashcards, depending on how much material there is' : `exactly ${GEN.n} flashcards`;
    const prompt = `You are an expert pharmacy professor making study flashcards for a pharmacy college student.
From the MATERIAL below, find the most important concepts, definitions, facts and formulas, and write ${count}. For drugs, cover the class, mechanism of action, indications, key adverse effects, contraindications and interactions where the material gives them. For calculations, ask for the formula or a worked step.
Rules:
- "q": one clear, specific question, or a key term to define (at most 25 words).
- "a": a concise, accurate answer (at most 45 words), using only facts from the material.
- "topic": a 1-3 word topic label.
- No duplicates. Cover the whole material, not just the beginning.
Reply with only JSON in this shape: {"title":"short deck title","cards":[{"q":"...","a":"...","topic":"..."}]}

MATERIAL:
"""
${text.slice(0, 60000)}
"""`;
    genCtl = new AbortController();
    const box = busyModal('Owlie is reading your material and writing flashcards…', () => genCtl?.abort());
    try {
      const r = await ask(prompt, { signal: genCtl.signal, cache: false }, true);
      const cards = cleanCards(r?.cards);
      if (!cards.length) throw { code: 'invalid_json' };
      const d = await makeDeckFromCards(cards, G, r.title || getDoc(G.noteId)?.title, 'ai');
      closeModal(); toast(`Created ${plural(d.cards.length, 'flashcard')}`); go('flashcards', { deck: d.id });
    } catch (e) { drawGen(`<span style="color:var(--bad)">${esc(aiErr(e))}</span>`); }
    genCtl = null;
  },
});

/* ---------- flashcards views ---------- */
function stackBar(st) {
  const seg = [['new', '#b794ff'], ['learn', '#ffa95e'], ['rev', '#ff7ab8'], ['mast', '#2ec4a0']];
  return `<div class="sbar" title="${st.new} new, ${st.learn} learning, ${st.rev} reviewing, ${st.mast} mastered">${seg.map(([k, c]) => st[k] ? `<i style="flex:${st[k]};background:${c}"></i>` : '').join('') || '<i style="flex:1;background:var(--panel2)"></i>'}</div>`;
}
let deckFilter = '';
VIEWS.flashcards = () => {
  if (R.sub?.session) return sessionView();
  if (R.sub?.deck) return deckView(R.sub.deck);
  const ds = decks().filter(d => !deckFilter || d.sub === deckFilter);
  const allSt = deckStats(allCards().map(x => x.card));
  const dueN = dueRefs().length;
  return `<div class="wrap fade">
  <div class="sec-h"><div><h2>Flashcards</h2><p class="muted">${plural(decks().length, 'deck')} · ${plural(allSt.total, 'card')} · ${allSt.mastery}% memorized</p></div>
  <div class="row"><button class="btn ghost" data-act="newdeck">${ic('plus')}New deck</button><button class="btn" data-act="opengen">${ic('spark')}Make flashcards</button></div></div>
  ${dueN ? `<div class="duebar">${owl(64, 'happy')}<div class="grow"><b>${plural(dueN, 'card')} ready to review</b><div class="small">Spaced repetition brings each card back right before you’d forget it.</div></div><button class="btn white" data-act="reviewall">${ic('play')}Review now</button></div>` : ''}
  ${subjects().length ? `<div class="row chips"><button class="chip ${!deckFilter ? 'on' : ''}" data-act="deckfilter" data-s="">All</button>${subjects().map(s => `<button class="chip ${deckFilter === s.id ? 'on' : ''}" data-act="deckfilter" data-s="${esc(s.id)}"><span class="dot" style="background:${esc(s.color)}"></span>${esc(s.name)}</button>`).join('')}</div>` : ''}
  ${ds.length ? `<div class="grid">${ds.map(deckTile).join('')}</div>` : `<div class="card empty">${owl(96)}<h3>${decks().length ? 'No decks in this subject yet' : 'No flashcards yet'}</h3><p>Turn a note, a PDF or pasted text into flashcards in seconds, or build a deck by hand.</p><div class="row" style="justify-content:center"><button class="btn" data-act="opengen">${ic('spark')}Make flashcards</button><button class="btn ghost" data-act="newdeck">${ic('plus')}New empty deck</button></div></div>`}
  </div>`;
};
function deckTile(d) {
  const st = deckStats(d.cards || []);
  return `<button class="deck card" data-act="opendeck" data-id="${esc(d.id)}"><div class="row between tiny"><span class="row" style="gap:6px"><span class="dot" style="background:${esc(subColor(d.sub))}"></span>${esc(subName(d.sub))}</span>${st.due ? `<span class="pill rev">${st.due} due</span>` : st.new ? `<span class="pill new">${st.new} new</span>` : ''}</div>
  <h3>${esc(d.title)}</h3><div class="row between tiny muted"><span>${plural(st.total, 'card')}</span><span>${st.mastery}% memorized</span></div>${stackBar(st)}</button>`;
}
function deckView(id) {
  const d = getDoc(id);
  if (!d) return `<div class="wrap"><div class="card empty"><h3>This deck was deleted</h3><button class="btn" data-act="back">Back</button></div></div>`;
  const cs = d.cards || []; const st = deckStats(cs); const due = dueRefs([id]).length;
  return `<div class="wrap fade">
  <div class="row"><button class="ib" data-act="back" aria-label="Back">${ic('back')}</button><div class="grow"><div class="tiny muted row" style="gap:6px"><span class="dot" style="background:${esc(subColor(d.sub))}"></span>${esc(subName(d.sub))}${d.source === 'ai' ? ' · made with AI' : d.source === 'offline' ? ' · made offline' : ''}</div><h2 style="font-size:clamp(22px,3vw,30px)">${esc(d.title)}</h2></div>
  <button class="ib" data-act="editdeck" aria-label="Edit deck">${ic('edit')}</button></div>
  <div class="deckhero"><div class="dh-ring">${ring(st.mastery, 96, 10)}<b>${st.mastery}%</b><span>memorized</span></div>
   <div class="grow stack"><div class="kpis k4">${[['Cards', st.total], ['Due now', due], ['Mastered', st.mast], ['Difficult', st.hard]].map(([l, v]) => `<div class="kpi"><b>${v}</b><span>${l}</span></div>`).join('')}</div>${stackBar(st)}
   <div class="tiny muted row" style="gap:14px">${[['new', '#b794ff'], ['learn', '#ffa95e'], ['rev', '#ff7ab8'], ['mast', '#2ec4a0']].map(([k, c]) => `<span class="row" style="gap:5px"><span class="dot" style="background:${c}"></span>${STATUS[k]} ${st[k]}</span>`).join('')}</div></div></div>
  <div class="actions">
   <button class="btn" data-act="reviewdeck" ${!cs.length ? 'disabled' : ''}>${ic('play')}${due ? `Review ${due} due` : 'Review'}</button>
   <button class="btn ghost" data-act="learndeck" ${cs.length < 2 ? 'disabled' : ''}>${ic('bulb')}Smart study</button>
   <button class="btn ghost" data-act="browse" ${!cs.length ? 'disabled' : ''}>${ic('cards')}Browse all</button>
   <button class="btn ghost" data-act="browseshuf" ${!cs.length ? 'disabled' : ''}>${ic('shuffle')}Shuffle</button>
   <button class="btn ghost" data-act="quizdeck" ${cs.length < 2 ? 'disabled' : ''}>${ic('quiz')}Quiz me</button>
   ${st.hard ? `<button class="btn ghost" data-act="learnhard">${ic('target')}Difficult (${st.hard})</button>` : ''}
  </div>
  <div class="card stack"><div class="row between"><h3>Add a card</h3><div class="row"><button class="btn sm ghost" data-act="pastecards">${ic('layers', 16)}Paste many</button><button class="btn sm ghost" data-act="copydeck">${ic('copy', 16)}Copy as text</button></div></div>
   <div class="two"><textarea id="newq" rows="2" placeholder="Question or term"></textarea><textarea id="newa" rows="2" placeholder="Answer or definition"></textarea></div>
   <div class="row" style="justify-content:flex-end"><button class="btn sm" data-act="addcard">${ic('plus', 16)}Add card</button></div></div>
  <div class="list" id="cardlist">${cs.length ? cs.map((c, i) => `<div class="crow"><span class="n tiny muted">${i + 1}</span><div class="grow"><div class="t">${esc(c.q)}</div><div class="s">${esc(c.a)}</div><div class="row" style="gap:6px;margin-top:6px"><span class="pill ${cardStatus(c)}">${STATUS[cardStatus(c)]}</span>${isHard(c) ? '<span class="pill hard">Difficult</span>' : ''}${c.topic ? `<span class="pill">${esc(c.topic)}</span>` : ''}${!isNewCard(c) ? `<span class="tiny muted">next ${c.due <= Date.now() ? 'now' : fmtDate(c.due)}</span>` : ''}</div></div>
   <button class="ib" data-act="editcard" data-c="${esc(c.id)}" aria-label="Edit card">${ic('edit', 18)}</button><button class="ib" data-act="delcard" data-c="${esc(c.id)}" aria-label="Delete card">${ic('trash', 18)}</button></div>`).join('') : `<div class="card empty"><p>No cards yet. Add one above, or paste a list.</p></div>`}</div>
  </div>`;
}
function deckModal(d) {
  openModal(`<h2>${d ? 'Edit deck' : 'New deck'}</h2><label class="f">Deck name<input type="text" id="dtitle" value="${esc(d?.title || '')}" placeholder="e.g. Antihypertensives" autofocus></label>${subSelect('dsub', d ? d.sub : (deckFilter || R.sub?.subject || ''))}
  <div class="row between">${d ? `<button class="btn danger" data-act="deldeck">${ic('trash', 18)}Delete deck</button>` : '<span></span>'}<div class="row"><button class="btn ghost" data-act="closemodal">Cancel</button><button class="btn" data-act="savedeck">${d ? 'Save' : 'Create deck'}</button></div></div>`);
}
function parseLines(text) {
  return String(text).split(/\n+/).map(l => l.trim()).filter(Boolean).map(l => { const m = l.match(/^(.+?)\s*(?:\t|\s[-–—]\s|:|\s=\s|;|,(?=\s))\s*(.+)$/); return m ? { q: m[1].trim(), a: m[2].trim() } : null; }).filter(Boolean);
}
Object.assign(ACT, {
  opengen: () => openGenerate(deckFilter ? { sub: deckFilter } : {}),
  newdeck: () => deckModal(null),
  deckfilter: d => { deckFilter = d.s; render(true); },
  opendeck: d => setSub({ deck: d.id }),
  back: () => { const s = R.sub; if (s?.from) setSub(s.from); else setSub(null); },
  editdeck: () => deckModal(getDoc(R.sub.deck)),
  savedeck: () => {
    const title = $('#dtitle').value.trim(); if (!title) { $('#dtitle').focus(); return; }
    const sub = $('#dsub').value; const ex = R.sub?.deck && getDoc(R.sub.deck);
    if (ex && R.tab === 'flashcards') { put({ ...ex, title, sub }); closeModal(); }
    else { const d = put({ k: 'deck', id: 'deck_' + uid(), title, sub, source: 'manual', created: Date.now(), cards: [] }); closeModal(); go('flashcards', { deck: d.id }); }
  },
  deldeck: async () => { const d = getDoc(R.sub.deck); closeModal(); if (await confirmBox('Delete this deck?', `“${d.title}” and its ${plural(d.cards?.length || 0, 'card')} will be removed for good.`)) { remove(d.id); setSub(null); toast('Deck deleted'); } },
  addcard: () => {
    const q = $('#newq').value.trim(), a = $('#newa').value.trim(); if (!q || !a) { (!q ? $('#newq') : $('#newa')).focus(); return; }
    const d = getDoc(R.sub.deck); if ((d.cards || []).length >= 400) { toast('A deck holds up to 400 cards. Start a new deck for more.'); return; }
    put({ ...d, cards: [...(d.cards || []), { id: uid(), q, a, created: Date.now() }] }); render(true); $('#newq')?.focus(); toast('Card added');
  },
  editcard: dd => {
    const d = getDoc(R.sub.deck); const c = d.cards.find(x => x.id === dd.c); if (!c) return;
    openModal(`<h2>Edit card</h2><label class="f">Question or term<textarea id="eq" rows="3" autofocus>${esc(c.q)}</textarea></label><label class="f">Answer<textarea id="ea" rows="4">${esc(c.a)}</textarea></label><label class="f">Topic (optional)<input type="text" id="et" value="${esc(c.topic || '')}"></label>
    <div class="row between"><button class="btn ghost sm" data-act="resetcard" data-c="${esc(c.id)}">${ic('reset', 16)}Reset progress</button><div class="row"><button class="btn ghost" data-act="closemodal">Cancel</button><button class="btn" data-act="savecard" data-c="${esc(c.id)}">Save</button></div></div>`);
  },
  savecard: dd => { const d = getDoc(R.sub.deck); const q = $('#eq').value.trim(), a = $('#ea').value.trim(); if (!q || !a) return; put({ ...d, cards: d.cards.map(c => c.id === dd.c ? { ...c, q, a, topic: $('#et').value.trim() } : c) }); closeModal(); render(true); },
  resetcard: dd => { const d = getDoc(R.sub.deck); put({ ...d, cards: d.cards.map(c => c.id === dd.c ? { id: c.id, q: c.q, a: c.a, topic: c.topic, created: c.created } : c) }); closeModal(); render(true); toast('Progress reset for this card'); },
  delcard: async dd => { const d = getDoc(R.sub.deck); const c = d.cards.find(x => x.id === dd.c); if (await confirmBox('Delete this card?', c.q)) { put({ ...d, cards: d.cards.filter(x => x.id !== dd.c) }); render(true); } },
  pastecards: () => openModal(`<h2>Paste many cards</h2><p class="muted small">One card per line: the term, then a colon, tab or dash, then the answer. Works with lists copied from Quizlet or a spreadsheet.</p><textarea id="pastebox" rows="9" placeholder="Metoprolol: beta-1 selective blocker&#10;Warfarin - vitamin K antagonist anticoagulant" autofocus></textarea><div class="row between"><span class="small muted" id="pastecount"></span><div class="row"><button class="btn ghost" data-act="closemodal">Cancel</button><button class="btn" data-act="importpaste">Add cards</button></div></div>`),
  importpaste: () => { const found = parseLines($('#pastebox').value); if (!found.length) { $('#pastecount').textContent = 'No lines with a separator were found.'; return; } const d = getDoc(R.sub.deck); const add = found.map(c => ({ id: uid(), q: c.q, a: c.a, created: Date.now() })); put({ ...d, cards: [...(d.cards || []), ...add].slice(0, 400) }); closeModal(); render(true); toast(`Added ${plural(add.length, 'card')}`); },
  copydeck: async () => { const d = getDoc(R.sub.deck); const t = (d.cards || []).map(c => `${c.q}\t${c.a}`).join('\n'); try { await navigator.clipboard.writeText(t); toast('Deck copied as text (term, tab, answer)'); } catch { openModal(`<h2>Copy your deck</h2><textarea rows="10" readonly>${esc(t)}</textarea><div class="row" style="justify-content:flex-end"><button class="btn" data-act="closemodal">Done</button></div>`); } },
  reviewdeck: () => { const d = getDoc(R.sub.deck); let refs = dueRefs([d.id]); if (!refs.length) refs = shuffle(d.cards).slice(0, 20).map(c => ({ d: d.id, c: c.id })); startReview(refs, d.title, { deck: d.id }); },
  reviewall: () => startReview(dueRefs(), 'All due cards', null),
  learndeck: () => { const d = getDoc(R.sub.deck); startLearn([d.id], d.title + ' · Smart study', 'smart', { deck: d.id }); },
  learnhard: () => { const d = getDoc(R.sub.deck); startLearn([d.id], d.title + ' · Difficult cards', 'hard', { deck: d.id }); },
  browse: () => startBrowse(R.sub.deck, false),
  browseshuf: () => startBrowse(R.sub.deck, true),
  quizdeck: () => { SRC = null; go('quizzes', { setup: true, pre: { src: 'deck', deckId: R.sub.deck } }); },
});
