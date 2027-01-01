// Affichage des jeux : jaquette, cartes, tuiles et lignes mobiles, tableau. Fonctions pures : elles renvoient du HTML.
import { S } from '../core/state.js';
import { esc, isMobile } from '../core/dom.js';
import { avgOf, mineOf, isWished } from '../domain/games.js';

export const opened = new Set();                       // jeux dont la fiche rapide (mobile) est dépliée
const wished = g => isWished(g, S.user, S.wishes);
const mine = g => mineOf(g, S.user, S.ratings);
const hasImg = g => /^(https?:\/\/|data:image\/)/i.test(g.img);

export const thumb = g => hasImg(g) ? `<img src="${esc(g.img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : '<i class="fa-solid fa-dice" aria-hidden="true"></i>';
export const cover = g => `<div class="cover">${thumb(g)}<span class="ambbadge">${esc(g.amb.join(' • ') || 'Général')}</span></div>`;

export const wishBtn = (g, inline) => `<button class="wish${wished(g) ? ' on' : ''}${S.user ? '' : ' locked'}${inline ? ' inline' : ''}" data-act="wish" data-key="${esc(g.key)}" aria-pressed="${wished(g)}"
  aria-label="${wished(g) ? 'Retirer de' : 'Ajouter à'} ma liste de souhaits : ${esc(g.title)}" title="${wished(g) ? 'Retirer de' : 'Ajouter à'} ma liste de souhaits"><i class="fa-${wished(g) ? 'solid' : 'regular'} fa-heart"></i></button>`;
export const ficheBtn = g => `<button class="fiche desc-btn" data-act="fiche" data-key="${esc(g.key)}" title="Ouvrir la fiche du jeu"><i class="fa-solid fa-comment-dots"></i> Fiche</button>`;

export const stars = g => {
  const a = avgOf(g, S.ratings), m = mine(g);
  return `<span class="stars${S.user ? '' : ' locked'}" role="group" aria-label="${S.user ? 'Ma note' : 'Notation réservée aux membres : choisis un profil'}">` +
    [1, 2, 3, 4, 5].map(n => `<button class="star${n <= m ? ' on' : ''}" data-act="star" data-key="${esc(g.key)}" data-n="${n}" aria-label="${n} étoile${n > 1 ? 's' : ''}"><i class="fa-solid fa-star"></i></button>`).join('') +
    `</span><span class="avg${a.has ? ' has' : ''}">${a.has ? `<i class="fa-solid fa-star"></i> ${a.value.toFixed(1)} (${a.n})` : 'pas de note'}</span>`;
};

const easy = n => /d[eé]butant|famil|facile|initi|enfant/i.test(n || '');
const chipList = rows => rows.filter(c => c[2]).map(c => `<span class="chip${c[1] ? ' ' + c[1] : ''}"><i class="fa-solid ${c[0]}"></i>${esc(c[2])}</span>`).join('');
export const chipsLite = g => chipList([['fa-signal', easy(g.niveau) ? 'c-ok' : '', g.niveau], ['fa-puzzle-piece', '', g.modes.join(', ')], ['fa-box', '', g.formats.join(', ')]]);
export const chips = g => chipList([['fa-clock', '', g.duree], ['fa-users', '', g.players + ' j.']]) + chipsLite(g);
export { chipList };

/* ---------- Écran large : carte ---------- */
export const card = g => `<article class="game" data-tip="${esc(g.key)}"><div>${cover(g)}<div class="gbody"><div class="gtitle"><h3>${esc(g.title)}</h3><div class="gact">${ficheBtn(g)}${wishBtn(g, true)}</div></div><div class="chips">${chips(g)}</div></div></div>
  <div class="gfoot"><span class="muted b">Ma note :</span><div>${stars(g)}</div></div></article>`;

/* ---------- Mobile : tuiles / lignes compactes, avec détail déplié au toucher ---------- */
const mineTag = g => mine(g) ? `<span class="mine">★ ${mine(g)}</span>` : '';
export const details = g => `<div class="infobox"><div class="infoline"><span><i class="fa-solid fa-clock"></i> ${esc(g.duree)}</span><span><i class="fa-solid fa-users"></i> ${esc(g.players)} j.</span></div>${g.desc ? `<p class="desc">${esc(g.desc)}</p>` : ''}</div>
  <div class="chips">${g.amb.map(a => `<span class="chip">${esc(a)}</span>`).join('')}${chipsLite(g)}</div>
  <div class="gfoot"><span class="muted b">Ma note :</span><div>${stars(g)}</div></div>
  <button class="btn blue full" data-act="fiche" data-key="${esc(g.key)}"><i class="fa-solid fa-book-open"></i> Fiche complète</button>`;
const more = g => `<div class="more">${opened.has(g.key) ? details(g) : ''}</div>`;
const openAttrs = (g, cls) => `class="${cls}${opened.has(g.key) ? ' open' : ''}" data-act="open" data-key="${esc(g.key)}" tabindex="0" role="button" aria-expanded="${opened.has(g.key)}" aria-label="${esc(g.title)}"`;
const tile = g => `<article ${openAttrs(g, 'tile')}><div class="tcover">${thumb(g)}<span class="ambbadge">${esc(g.amb.join(' • ') || 'Général')}</span>${wishBtn(g)}${mineTag(g)}</div>
  <div class="tinfo"><b>${esc(g.title)}</b></div>${more(g)}</article>`;
const row = g => `<article ${openAttrs(g, 'row')}><div class="rhead"><div class="rthumb">${thumb(g)}</div>
  <div class="rinfo"><b>${esc(g.title)}</b><small><i class="fa-regular fa-clock"></i> ${esc(g.duree)} · <i class="fa-solid fa-users"></i> ${esc(g.players)}${g.niveau ? ' · ' + esc(g.niveau) : ''}</small></div>${mineTag(g)}${wishBtn(g, true)}</div>${more(g)}</article>`;

/** Déplie / replie la fiche rapide d'une tuile ou d'une ligne, sans redessiner la liste. */
export function toggleOpen(el) {
  const key = el.dataset.key, g = S.games.find(x => x.key === key), on = !opened.has(key);
  if (on) opened.add(key); else opened.delete(key);
  el.classList.toggle('open', on); el.setAttribute('aria-expanded', on);
  el.querySelector('.more').innerHTML = on ? details(g) : '';
}

/** Liste de jeux : grille, tableau, ou tuiles/lignes sur mobile. */
export function gamesHtml(list, view) {
  if (!list.length) return '<p class="empty">Aucun jeu ne correspond à vos critères.</p>';
  if (isMobile()) return view === 'grid' ? `<div class="tiles">${list.map(tile).join('')}</div>` : `<div class="rows">${list.map(row).join('')}</div>`;
  if (view === 'grid') return `<div class="grid">${list.map(card).join('')}</div>`;
  return '<div class="tablewrap"><table><thead><tr><th>Jeu</th><th>Ambiance(s)</th><th>Durée</th><th>Joueurs</th><th>Niveau</th><th>Mode(s)</th><th>Format(s)</th><th>Ma note</th><th>Envie</th></tr></thead><tbody>' +
    list.map(g => `<tr data-tip="${esc(g.key)}"><td><strong>${esc(g.title)}</strong> ${ficheBtn(g)}</td><td data-label="Ambiance" class="b">${esc(g.amb.join(' / '))}</td><td data-label="Durée">${esc(g.duree)}</td><td data-label="Joueurs">${esc(g.players)}</td><td data-label="Niveau">${esc(g.niveau)}</td><td data-label="Mode">${esc(g.modes.join(' / '))}</td><td data-label="Format">${esc(g.formats.join(' / '))}</td><td data-label="Ma note">${stars(g)}</td><td data-label="Envie">${wishBtn(g, true)}</td></tr>`).join('') + '</tbody></table></div>';
}
