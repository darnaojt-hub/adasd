/* ---------- subjects ---------- */
const SUB_COLORS = ['#7c3aed', '#c0267a', '#0f8a6a', '#c2560f', '#2f6fd6', '#a21caf', '#0b7f93', '#8a5a00'];
const SUGGESTED = ['Pharmacology', 'Pharmaceutical Chemistry', 'Pharmacognosy', 'Pharmaceutics', 'Pharmaceutical Calculations', 'Clinical Pharmacy', 'Pharmacy Law & Ethics', 'Microbiology'];
function subjectStats(id) {
  const ns = notes().filter(n => n.sub === id), ds = decks().filter(d => d.sub === id);
  const cards = ds.flatMap(d => d.cards || []); const st = deckStats(cards);
  const qs = quizzes().filter(q => q.sub === id);
  const qavg = qs.length ? Math.round(qs.reduce((a, q) => a + quizPct(q), 0) / qs.length) : null;
  const progress = cards.length && qavg != null ? Math.round(st.mastery * 0.6 + qavg * 0.4) : cards.length ? st.mastery : qavg ?? 0;
  return { notes: ns, decks: ds, cards, st, quizzes: qs, qavg, progress, due: dueRefs(ds.map(d => d.id)).length };
}
function addSubject(name, color) {
  const n = name.trim(); if (!n) return null;
  if (subjects().some(s => s.name.toLowerCase() === n.toLowerCase())) { toast(`You already have ${n}.`); return null; }
  return put({ k: 'sub', id: 'sub_' + uid(), name: n.slice(0, 40), color: color || SUB_COLORS[subjects().length % SUB_COLORS.length], created: Date.now() });
}
VIEWS.subjects = () => {
  if (R.sub?.subject) return subjectView(R.sub.subject);
  const subs = subjects();
  const missing = SUGGESTED.filter(n => !subs.some(s => s.name.toLowerCase() === n.toLowerCase()));
  return `<div class="wrap fade">
  <div class="sec-h"><div><h2>My Subjects</h2><p class="muted">Each subject keeps its own notes, materials, flashcards, quizzes and progress.</p></div><button class="btn" data-act="newsub">${ic('plus')}New subject</button></div>
  ${subs.length ? `<div class="grid">${subs.map(s => { const x = subjectStats(s.id); return `<button class="subcard card" data-act="opensub" data-id="${esc(s.id)}" style="--sc:${esc(s.color)}"><div class="row between"><span class="swatch" style="background:${esc(s.color)}">${esc(s.name[0].toUpperCase())}</span>${x.due ? `<span class="pill rev">${x.due} due</span>` : ''}</div><h3>${esc(s.name)}</h3>
    <div class="tiny muted">${plural(x.notes.length, 'note')} · ${plural(x.cards.length, 'card')} · ${plural(x.quizzes.length, 'quiz', 'quizzes')}</div><div class="row between tiny"><span>Progress</span><b>${x.progress}%</b></div><div class="bar"><i style="width:${x.progress}%;background:${esc(s.color)}"></i></div></button>`; }).join('')}</div>` : ''}
  ${missing.length ? `<div class="card stack"><h3>${subs.length ? 'Add another subject' : 'Pick your subjects to get started'}</h3><p class="small muted">Tap to add. You can rename, recolor or remove them any time.</p><div class="row">${missing.map(n => `<button class="chip" data-act="quicksub" data-n="${esc(n)}">${ic('plus', 16)}${esc(n)}</button>`).join('')}<button class="chip" data-act="newsub">${ic('edit', 16)}Custom subject…</button></div></div>` : ''}
  </div>`;
};
function subjectView(id) {
  const s = getDoc(id);
  if (!s) return `<div class="wrap"><div class="card empty"><h3>This subject was deleted</h3><button class="btn" data-act="back">Back</button></div></div>`;
  const x = subjectStats(id);
  const weak = weakTopics().filter(w => w.sub === id).slice(0, 5);
  return `<div class="wrap fade" style="--sc:${esc(s.color)}">
  <div class="subhero" style="background:linear-gradient(135deg,${esc(s.color)},color-mix(in srgb,${esc(s.color)} 55%,#2f7bff))">
   <div class="row"><button class="ib light" data-act="back" aria-label="Back">${ic('back')}</button><div class="grow"><div class="tiny" style="opacity:.85">Subject</div><h2>${esc(s.name)}</h2></div><button class="ib light" data-act="editsub" aria-label="Edit subject">${ic('edit')}</button></div>
   <div class="kpis k4">${[['Progress', x.progress + '%'], ['Cards memorized', x.st.mastery + '%'], ['Quiz average', x.qavg == null ? '–' : x.qavg + '%'], ['Due today', x.due]].map(([l, v]) => `<div class="kpi glass"><b>${v}</b><span>${l}</span></div>`).join('')}</div>
   <div class="row">${x.due ? `<button class="btn white" data-act="subreview">${ic('play')}Review ${x.due} due</button>` : ''}${x.cards.length > 1 ? `<button class="btn white" data-act="sublearn">${ic('bulb')}Smart study</button>` : ''}<button class="btn white" data-act="newquiz">${ic('quiz')}Quiz me</button></div>
  </div>
  <div class="cols2">
   <div class="card stack"><div class="row between"><h3>Notes & materials</h3><div class="row"><button class="btn sm ghost" data-act="upmat">${ic('upload', 16)}Upload</button><button class="btn sm" data-act="newnote">${ic('plus', 16)}Note</button></div></div>
    ${x.notes.length ? `<div class="list">${x.notes.slice(0, 8).map(noteRow).join('')}</div>${x.notes.length > 8 ? `<button class="btn sm ghost" data-act="subnotes">See all ${x.notes.length} notes</button>` : ''}` : '<p class="small muted">No notes yet. Add a lesson or upload a PDF, DOCX or TXT file.</p>'}</div>
   <div class="card stack"><div class="row between"><h3>Flashcards</h3><button class="btn sm" data-act="opengen">${ic('spark', 16)}Make cards</button></div>
    ${x.decks.length ? `<div class="list">${x.decks.map(d => { const st = deckStats(d.cards || []); return `<button class="item" data-act="gotodeck" data-id="${esc(d.id)}"><div class="grow"><div class="t">${esc(d.title)}</div><div class="s">${plural(st.total, 'card')} · ${st.mastery}% memorized${st.due ? ` · ${st.due} due` : ''}</div>${stackBar(st)}</div>${ic('next', 18)}</button>`; }).join('')}</div>` : '<p class="small muted">No decks yet. Make flashcards from a note in this subject.</p>'}</div>
   <div class="card stack"><div class="row between"><h3>Quiz history</h3><button class="btn sm ghost" data-act="newquiz">${ic('plus', 16)}New quiz</button></div>
    ${x.quizzes.length ? `<div class="list">${x.quizzes.slice(0, 6).map(q => quizRow(q).replace('data-act="openquiz"', 'data-act="gotoquiz"')).join('')}</div>` : '<p class="small muted">No quizzes yet for this subject.</p>'}</div>
   <div class="card stack"><h3>Topics to work on</h3>${weak.length ? weakList(weak) : '<p class="small muted">Take a quiz or study flashcards here and your weak topics will appear.</p>'}</div>
  </div></div>`;
}
function subModal(s) {
  const col = s?.color || SUB_COLORS[subjects().length % SUB_COLORS.length];
  openModal(`<h2>${s ? 'Edit subject' : 'New subject'}</h2><label class="f">Name<input type="text" id="sname" value="${esc(s?.name || '')}" placeholder="e.g. Pharmacology" autofocus></label>
  <div class="f">Color<div class="row" id="scolors">${SUB_COLORS.map(c => `<button type="button" class="colorbtn ${c === col ? 'on' : ''}" style="background:${c}" data-act="pickcolor" data-c="${c}" aria-label="Color ${c}"></button>`).join('')}</div></div>
  <div class="row between">${s ? `<button class="btn danger" data-act="delsub">${ic('trash', 18)}Delete</button>` : '<span></span>'}<div class="row"><button class="btn ghost" data-act="closemodal">Cancel</button><button class="btn" data-act="savesub">${s ? 'Save' : 'Add subject'}</button></div></div>`);
  $('#scolors').dataset.c = col;
}
Object.assign(ACT, {
  newsub: () => subModal(null),
  quicksub: d => { const s = addSubject(d.n); if (s) { toast(`${s.name} added`); render(true); } },
  opensub: d => setSub({ subject: d.id }),
  editsub: () => subModal(getDoc(R.sub.subject)),
  pickcolor: d => { document.querySelectorAll('.colorbtn').forEach(b => b.classList.toggle('on', b.dataset.c === d.c)); $('#scolors').dataset.c = d.c; },
  savesub: () => {
    const name = $('#sname').value.trim(); if (!name) { $('#sname').focus(); return; } const color = $('#scolors').dataset.c;
    const ex = R.tab === 'subjects' && R.sub?.subject && getDoc(R.sub.subject);
    if (ex) { put({ ...ex, name: name.slice(0, 40), color }); closeModal(); }
    else { const s = addSubject(name, color); if (s) { closeModal(); if (R.tab !== 'subjects') render(true); } }
  },
  delsub: async () => {
    const s = getDoc(R.sub.subject); closeModal();
    if (!(await confirmBox(`Delete ${s.name}?`, 'Its notes, flashcards and quizzes are kept and moved to General.'))) return;
    for (const d of [...S.docs.values()]) if (d.sub === s.id && ['note', 'deck', 'quiz'].includes(d.k)) put({ ...d, sub: '' });
    remove(s.id); setSub(null); toast('Subject deleted');
  },
  gotodeck: d => go('flashcards', { deck: d.id }),
  gotoquiz: d => go('quizzes', { result: d.id }),
  subnotes: () => { noteFilter = R.sub.subject; go('notes'); },
  subreview: () => { const x = subjectStats(R.sub.subject); startReview(dueRefs(x.decks.map(d => d.id)), subName(R.sub.subject), { subject: R.sub.subject }); },
  sublearn: () => { const x = subjectStats(R.sub.subject); startLearn(x.decks.map(d => d.id), subName(R.sub.subject) + ' · Smart study', 'smart', { subject: R.sub.subject }); },
});
