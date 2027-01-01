// Onglet « Pour moi » : recommandations personnalisées et liste de souhaits.
import { S } from '../core/state.js';
import { esc } from '../core/dom.js';
import { registerActions, requestRender } from '../core/ui.js';
import { recommend } from '../domain/reco.js';
import { gamesHtml, ficheBtn } from '../components/games.js';

const loginCard = (t, m) => `<div class="card empty-card"><i class="fa-solid fa-user-lock ic-amber big"></i><h3>${t}</h3><p class="muted">${m}</p><button class="btn primary" data-act="login-prompt">Choisir mon profil</button></div>`;
const recCard = p => { const g = p.game; return `<article class="card rec" data-tip="${esc(g.key)}"><div><div class="gtitle"><div><h4>${esc(g.title)}</h4>
  <span class="pill-amber">${p.kind === 'popular' ? 'Apprécié dans l\'asso' : 'Coup de cœur potentiel'}</span></div>${ficheBtn(g)}</div>
  <p class="muted">${p.kind === 'popular' ? `Noté ${p.avg.toFixed(1)} ★ par ${p.n} membre${p.n > 1 ? 's' : ''}.` : (p.because ? `Parce que tu as aimé <b>${esc(p.because)}</b>` : 'Proche de tes goûts') + (g.amb.length ? ` — ${esc(g.amb.join(' / '))}` : '') + '.'}</p></div>
  <div class="recfoot"><span class="muted">Durée : ${esc(g.duree)}</span><em>${p.kind === 'popular' ? 'Populaire' : 'Recommandé pour toi'}</em></div></article>`; };

function reco() {
  if (!S.user) return loginCard('Recommandations personnalisées', 'Choisis un profil et note quelques jeux : les suggestions seront calculées pour toi.');
  const res = recommend(S.games, S.ratings, S.user);
  const intro = res.liked ? `Sélection basée sur tes ${res.liked} jeu${res.liked > 1 ? 'x' : ''} noté${res.liked > 1 ? 's' : ''} 4 ou 5 étoiles.` : 'Sélection sur-mesure basée sur tes jeux notés 4 ou 5 étoiles.';
  return `<div class="banner"><h2><i class="fa-solid fa-wand-magic-sparkles"></i> Recommandations personnalisées pour <span class="u">${esc(S.user)}</span></h2><p class="muted">${intro}</p></div>` +
    (res.picks.length ? `<div class="recgrid">${res.picks.map(recCard).join('')}</div>` :
      `<div class="card empty-card"><i class="fa-solid fa-star ic-amber big"></i><h3>${res.rated ? 'Pas encore de coup de cœur' : 'Pas assez de notes'}</h3>
      <p class="muted">${res.rated ? 'Mets 4 ou 5 étoiles aux jeux que tu aimes : les suggestions apparaîtront ici.' : 'Note quelques jeux dans le catalogue pour que l\'algorithme comprenne tes goûts !'}</p></div>`);
}
function wishlist() {
  if (!S.user) return loginCard('Ta liste de souhaits', 'Choisis un profil pour garder les jeux qui te tentent.');
  const w = S.wishes[S.user] || {}, list = S.games.filter(g => w[g.key]);
  return `<div class="banner wishbanner"><h2><i class="fa-solid fa-heart"></i> Liste de souhaits de <span class="u">${esc(S.user)}</span></h2><p class="muted">Les jeux qui te tentent : clique sur le cœur d'un jeu du catalogue pour l'ajouter ici.</p></div>` +
    (list.length ? gamesHtml(list, S.view) : '<div class="card empty-card"><i class="fa-solid fa-heart ic-rose big"></i><h3>Ta liste est vide</h3><p class="muted">Clique sur le cœur d\'un jeu du catalogue pour le retrouver ici.</p></div>');
}
export function renderForYou(el) {
  const sub = S.sub.foryou, n = S.user ? S.games.filter(g => (S.wishes[S.user] || {})[g.key]).length : 0;
  el.innerHTML = `<div class="ss-subnav"><button class="${sub === 'reco' ? 'on' : ''}" data-act="sub" data-tab="foryou" data-sub="reco">Recommandations</button>
    <button class="${sub === 'wish' ? 'on' : ''}" data-act="sub" data-tab="foryou" data-sub="wish">Souhaits <span class="cnt">${n}</span></button></div>` + (sub === 'reco' ? reco() : wishlist());
}
export function initForYou() { registerActions({ sub: el => { S.sub[el.dataset.tab] = el.dataset.sub; requestRender(); } }); }
