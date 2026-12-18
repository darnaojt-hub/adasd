'use strict';
/* ---------- start ---------- */
{
  const h = location.hash.slice(1);
  R.tab = TABS.some(t => t[0] === h) ? h : 'home';
}
boot();
