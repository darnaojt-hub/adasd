'use strict';
/* ---------- welcome page with log in / sign up ---------- */
let authMode = 'signup';
const FEATURES = [
  ['cards', 'AI flashcards', 'Turn lecture PDFs, Word files and drug cards into flashcards in seconds.'],
  ['quiz', 'Board-exam style quizzes', 'Multiple choice, true or false, identification and fill in the blank.'],
  ['chat', 'Owlie, your pharmacy tutor', 'Mechanisms, side effects, interactions and step-by-step calculations.'],
  ['flame', 'Streaks & exam plans', 'Spaced repetition, a focus timer, badges and a board exam schedule.'],
];
function showAuth(msg = '') {
  $('#splash')?.remove();
  $('#app').hidden = true;
  const box = $('#auth'); box.hidden = false;
  if (/login|signup/.test(location.hash)) authMode = location.hash.slice(1);
  const su = authMode === 'signup';
  box.innerHTML = `<div class="auth-wrap">
  <section class="auth-hero">
   <div class="logo">${owl(40)}<span>StudyGenius</span></div>
   <div class="auth-art" aria-hidden="true">
    <span class="blob b1"></span><span class="blob b2"></span>
    <div class="owl-float">${owl(170)}</div>
    <div class="sticker s1"><small>Question</small>Antidote for paracetamol overdose?</div>
    <div class="sticker s2"><small>Answer</small>N-acetylcysteine (NAC)</div>
    <div class="sticker s3">${ic('flame', 18)}<b>7</b> day streak</div>
   </div>
   <h1>Pharmacy school, made easier</h1>
   <p class="lead">Turn your lectures and reviewers into flashcards, board-exam style quizzes and a personal AI pharmacy tutor. Made for pharmacy college students.</p>
   <ul class="feats">${FEATURES.map(([i, t, d]) => `<li><span class="fi">${ic(i, 20)}</span><div><b>${t}</b><small>${d}</small></div></li>`).join('')}</ul>
  </section>
  <section class="auth-card card">
   <div class="seg full" role="tablist">
    <button type="button" role="tab" aria-selected="${su}" class="${su ? 'on' : ''}" data-act="authmode" data-m="signup">Sign up</button>
    <button type="button" role="tab" aria-selected="${!su}" class="${!su ? 'on' : ''}" data-act="authmode" data-m="login">Log in</button></div>
   <div><h2>${su ? 'Create your account' : 'Welcome back!'}</h2><p class="muted small">${su ? 'Your notes, cards and progress are saved to your account.' : 'Log in to pick up where you left off.'}</p></div>
   ${msg ? `<p class="ferr" role="alert">${esc(msg)}</p>` : ''}
   <form id="authform" class="stack" novalidate>
    ${su ? `<label class="f">Your name<input type="text" id="aname" autocomplete="name" maxlength="40" required placeholder="e.g. Rieven"><span class="ferr" id="err-name"></span></label>` : ''}
    <label class="f">Email<input type="email" id="aemail" autocomplete="email" inputmode="email" required placeholder="you@example.com"><span class="ferr" id="err-email"></span></label>
    <label class="f">Password<span class="pwbox"><input type="password" id="apass" autocomplete="${su ? 'new-password' : 'current-password'}" required minlength="${su ? 8 : 1}"><button type="button" class="ib" data-act="pwtoggle" aria-label="Show password">${ic('eye', 18)}</button></span>${su ? '<span class="hint">At least 8 characters.</span>' : ''}<span class="ferr" id="err-password"></span></label>
    <button class="btn big" type="submit" id="asubmit">${su ? 'Create account' : 'Log in'}</button>
   </form>
   <p class="small muted" style="text-align:center">${su ? 'Already have an account?' : 'New to StudyGenius?'} <a href="#${su ? 'login' : 'signup'}" data-act="authmode" data-m="${su ? 'login' : 'signup'}">${su ? 'Log in' : 'Create one'}</a></p>
  </section></div>`;
  $('#authform').addEventListener('submit', doAuth);
  setTimeout(() => (su ? $('#aname') : $('#aemail'))?.focus(), 50);
}
async function doAuth(e) {
  e.preventDefault();
  const su = authMode === 'signup';
  document.querySelectorAll('#authform .ferr').forEach(x => { x.textContent = ''; });
  const body = { email: $('#aemail').value.trim(), password: $('#apass').value };
  if (su) body.name = $('#aname').value.trim();
  const fieldErr = (f, m) => { const el = $('#err-' + f); if (el) el.textContent = m; ($('#a' + (f === 'password' ? 'pass' : f)))?.focus(); };
  if (su && !body.name) return fieldErr('name', 'Enter your name.');
  if (!/^\S+@\S+\.\S+$/.test(body.email)) return fieldErr('email', 'Enter a valid email address.');
  if (su && body.password.length < 8) return fieldErr('password', 'Use at least 8 characters.');
  if (!body.password) return fieldErr('password', 'Enter your password.');
  const btn = $('#asubmit'); btn.disabled = true; btn.innerHTML = `<span class="spin"></span>${su ? 'Creating account…' : 'Logging in…'}`;
  try {
    const { user } = await api(su ? '/auth/register' : '/auth/login', { method: 'POST', body });
    if (/login|signup/.test(location.hash)) history.replaceState(null, '', location.pathname + '#home');
    R.tab = 'home';
    await enterApp(user);
    if (su) toast(`Welcome to StudyGenius, ${user.name.split(' ')[0]}!`);
  } catch (er) {
    btn.disabled = false; btn.textContent = su ? 'Create account' : 'Log in';
    if (er.field && $('#err-' + er.field)) fieldErr(er.field, er.message); else fieldErr('password', er.message || 'Something went wrong. Try again.');
  }
}
Object.assign(ACT, {
  authmode: d => { authMode = d.m; try { history.replaceState(null, '', '#' + d.m); } catch { } showAuth(); },
  pwtoggle: (d, el) => { const i = $('#apass'); const show = i.type === 'password'; i.type = show ? 'text' : 'password'; el.setAttribute('aria-label', show ? 'Hide password' : 'Show password'); el.classList.toggle('onb', show); },
});
