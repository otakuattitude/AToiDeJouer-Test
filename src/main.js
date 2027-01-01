// Point d'entrée : charge les données, branche les contrôleurs, dessine l'onglet actif.
import { S } from './core/state.js';
import { $, $$, esc, pref } from './core/dom.js';
import { setRenderer, initActions, refreshModal, registerActions } from './core/ui.js';
import { catalogue, club } from './api/index.js';
import { initTooltip } from './components/tooltip.js';
import { applyImages } from './controllers/catalogueData.js';
import { initAuth, renderProfiles, askWho, adminPassword } from './controllers/auth.js';
import { initGames } from './controllers/games.js';
import { initClub, loadClub } from './controllers/club.js';
import { renderCatalogue, initCatalogue } from './views/catalogue.js';
import { renderAffiche } from './views/affiche.js';
import { renderForYou, initForYou } from './views/forYou.js';
import { renderSessions } from './views/sessions.js';
import { renderProfile } from './views/profile.js';
import { IS_PROD } from './env.js';
import { initTableForm } from './views/tableForm.js';
import { openFiche } from './views/fiche.js';
import { renderAdmin, initAdmin } from './views/admin/index.js';

const TABS = {
  catalogue: renderCatalogue, sessions: renderSessions, foryou: renderForYou, profile: renderProfile, admin: renderAdmin,
};
const needsUser = t => t === 'profile';

function render() {
  if (needsUser(S.tab) && !S.user) S.tab = 'catalogue';
  if (S.tab === 'admin' && !S.admin) S.tab = 'catalogue';
  $$('.tab').forEach(b => {
    const t = b.dataset.tab;
    b.classList.toggle('active', t === S.tab);
    if (b.hasAttribute('data-admin')) b.hidden = !S.admin;
    if (b.hasAttribute('data-member')) b.hidden = !S.user;
  });
  $('#adminBadge').hidden = !S.admin;
  const view = $('#view');
  if (S.loadError) { view.innerHTML = S.loadError; return; }
  TABS[S.tab](view);
  renderAffiche();
  refreshModal();
}

const ERRORS = {
  NONJSON: "Le script Google a renvoyé une page à la place des données (autorisation à renouveler ou mauvaise version déployée).",
  NOGAMES: "Le Google Sheet répond, mais l'onglet « jeux » est introuvable ou vide.",
  NOUSERS: "Le Google Sheet répond, mais l'onglet « users » est introuvable ou vide.",
  NOBASE: "La base de données répond, mais les fonctions du site n'y sont pas encore installées (fichiers supabase/01 et 02 à lancer dans le SQL Editor).",
  NETWORK: "Impossible de joindre la base de données. Vérifiez la connexion.",
};
const errorCard = err => `<div class="card empty-card"><i class="fa-solid fa-triangle-exclamation ic-rose big"></i><h3>Données indisponibles</h3>
  <p class="muted">${esc(ERRORS[err.message] || 'Connexion impossible aux données. Vérifiez la connexion puis réessayez.')}</p><button class="btn primary" data-act="retry">Réessayer</button></div>`;

async function load() {
  S.loadError = '';
  $('#view').innerHTML = '<p class="muted" style="text-align:center;padding:2rem">Chargement…</p>';
  try {
    Object.assign(S, await catalogue.loadCatalogue());
  } catch (err) { S.loadError = errorCard(err); }
  if (!S.loadError) await loadClub();
  renderProfiles();
  if (!S.chosen && !S.loadError) askWho();
  render();
  route();
  applyImages();
}

/** Liens directs : #jeu-<clé> ouvre la fiche (stickers NFC / QR), #session-<id> ouvre la soirée (annonce WhatsApp). */
function route() {
  const h = decodeURIComponent(location.hash.slice(1)), m = /^(jeu|session)-(.+)$/.exec(h);
  if (!m || S.loadError) return;
  if (m[1] === 'jeu' && S.games.some(g => g.key === m[2])) { S.tab = 'catalogue'; render(); openFiche(m[2]); }
  else if (m[1] === 'session' && S.club.sessions.some(x => x.id === +m[2])) { S.tab = 'sessions'; S.sid = +m[2]; render(); }
  else return;
  history.replaceState(null, '', location.pathname + location.search);
}
function setTheme(t) { document.documentElement.setAttribute('data-theme', t); $('#themeSelect').value = t; pref.set('ludo_theme', t); }

function init() {
  if (!IS_PROD) document.body.insertAdjacentHTML('afterbegin', '<div class="envtag" role="note">ENVIRONNEMENT DE TEST : les données ne sont pas celles du vrai site</div>');
  setTheme(pref.get('ludo_theme', 'light'));
  $('#themeSelect').onchange = e => setTheme(e.target.value);
  if (club.setAuth) club.setAuth(() => ({ username: S.user, password: adminPassword() }));
  setRenderer(render);
  registerActions({
    tab: el => { S.tab = el.dataset.tab; S.sid = null; render(); window.scrollTo(0, 0); },
    retry: load,
  });
  initActions(); initAuth(); initGames(); initClub(); initCatalogue(render); initForYou(); initTableForm(); initAdmin(); initTooltip();
  addEventListener('hashchange', route);
  load();
}
init();
