// Bandeau « Les jeux du jour » : affiché dans le bandeau bleu, au-dessus des filtres, quand un admin l'a publié.
import { S, gameByKey } from '../core/state.js';
import { $, esc, keyOf } from '../core/dom.js';
import { cover, wishBtn, chipList } from '../components/games.js';

export function renderAffiche() {
  const el = $('#affiche'), a = S.affiche;
  const items = a && a.actif && Array.isArray(a.jeux) ? a.jeux.map(j => ({ g: gameByKey(keyOf(j.title)), msg: j.msg })).filter(x => x.g).slice(0, 4) : [];
  const show = S.tab === 'catalogue' && items.length > 0;
  el.hidden = !show; $('#band').classList.toggle('has-aff', show);
  if (!show) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="aff-wrap"><div class="aff-head"><span class="aff-pill">À l'affiche</span><h2>${esc(a.titre || 'Les jeux du jour !')}</h2>${a.soustitre ? `<span class="aff-sub">${esc(a.soustitre)}</span>` : ''}</div>
    <div class="aff-cards">${items.map(({ g, msg }) => `<article class="aff-card">${cover(g)}<div class="aff-body"><div class="gtitle"><h3>${esc(g.title)}</h3><div class="gact">${wishBtn(g, true)}</div></div>
      <div class="chips">${chipList([['fa-users', '', g.players + ' j.'], ['fa-clock', '', g.duree]])}</div>${msg ? `<p class="aff-msg">« ${esc(msg)} »</p>` : ''}</div></article>`).join('')}</div></div>`;
}
