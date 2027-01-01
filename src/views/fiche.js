// Fiche d'un jeu (fenêtre) : description, note, règles, référents, joueurs intéressés, outils.
import { S, gameByKey } from '../core/state.js';
import { esc } from '../core/dom.js';
import { openModal, toast } from '../core/ui.js';
import { interestedIn } from '../domain/games.js';
import { person, pill, icon } from '../components/ui.js';
import { chips, stars, wishBtn, thumb } from '../components/games.js';
import { sortSessions } from '../domain/sessions.js';

const isUrl = v => /^https?:\/\//i.test(v);
const resource = (ic, title, value, hint, ok = isUrl(value)) => ok
  ? `<a class="ss-res" href="${esc(value)}" target="_blank" rel="noopener">${icon(ic)}<b>${title}</b><span class="muted">${hint}</span></a>`
  : `<div class="ss-res off">${icon(ic)}<b>${title}</b><span class="muted">Pas encore ajouté</span></div>`;

function html(key) {
  const g = gameByKey(key); if (!g) return '';
  const interested = interestedIn(g, S.wishes, S.ratings), exp = S.club.explainers[g.key] || [], next = sortSessions(S.club.sessions)[0];
  const tonight = new Set(next ? next.attendees : []), iAmExp = exp.includes(S.user);
  return `<div class="ss-fiche"><div class="ss-fiche-cover">${thumb(g)}<span class="ambbadge">${esc(g.amb.join(' • ') || 'Général')}</span></div>
    <div class="ss-fiche-body"><div class="ss-bar"><h2 class="ss-fiche-title">${esc(g.title)}</h2><span class="ss-line">${wishBtn(g, true)}<button class="ss-close" data-act="modal-close" aria-label="Fermer">${icon('xmark')}</button></span></div>
    <div class="chips">${chips(g)}</div>
    <p class="muted">${esc(g.desc || 'Pas encore de description.')}</p>
    <div class="ss-line wrap"><span class="muted b">Ma note</span>${stars(g)}</div>
    <div class="ss-line wrap"><button class="btn primary" data-act="table-new" data-key="${esc(g.key)}">${icon('plus')} Proposer une table</button>
    <button class="btn" data-act="master" data-key="${esc(g.key)}">${icon('hand')} ${iAmExp ? 'Je ne suis plus référent de ce jeu' : 'Je suis référent de ce jeu'}</button></div></div>
    <div class="ss-fiche-more"><div class="ss-stack"><span class="ss-label">Règles &amp; aide de jeu</span><div class="ss-resgrid">
      ${resource('circle-play', "Vidéo d'explication", g.video, isUrl(g.video) ? 'Ouvrir la vidéo' : esc(g.video), !!g.video)}
      ${resource('file-pdf', 'Livret de règles', g.pdf, 'PDF officiel')}
      <div class="ss-res">${icon('list-check')}<b>Mémo de mise en place</b>${g.memo.length ? `<ul>${g.memo.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : '<span class="muted">À écrire par un animateur</span>'}</div></div></div>
    <div class="ss-grid2 even"><div class="ss-stack"><span class="ss-label">Référents au club</span>${exp.length ? `<div class="chips">${exp.map((n, i) => person(n, i, tonight.has(n) ? ' ' + pill('Ce soir', 'ok') : '')).join('')}</div>` : '<span class="muted">Personne pour l\'instant.</span>'}</div>
    <div class="ss-stack"><span class="ss-label">Joueurs intéressés · ${interested.length} membre${interested.length > 1 ? 's' : ''}</span>${interested.length ? `<div class="chips">${interested.map((n, i) => person(n, i)).join('')}</div><span class="muted small">Ils ont ce jeu en souhait ou l'ont noté 4 ou 5 étoiles.</span>` : '<span class="muted">Personne pour l\'instant.</span>'}</div></div>
    <div class="ss-line wrap"><button class="btn soft sm" data-act="fiche-link" data-key="${esc(g.key)}">${icon('qrcode')} Lien direct</button><button class="btn soft sm" data-act="report" data-key="${esc(g.key)}">${icon('flag')} Signaler une pièce manquante</button></div></div></div>`;
}
export function openFiche(key) { openModal(() => html(key), { wide: true, label: 'Fiche du jeu' }); }
export function copyGameLink(key) { const url = `${location.origin}${location.pathname}#jeu-${encodeURIComponent(key)}`; navigator.clipboard?.writeText(url).then(() => toast('Lien copié (prêt pour un QR code).'), () => toast(url)); }
