// Onglet Admin : sous-onglets. Chaque sous-onglet est un fichier de ce dossier.
import { S } from '../../core/state.js';
import { isIncomplete } from '../../domain/games.js';
import { renderAfficheAdmin, initAfficheAdmin } from './affiche.js';
import { renderCalendar, initCalendar } from './calendar.js';
import { renderFix } from './fix.js';
import { renderGamesAdmin, initGamesAdmin } from './games.js';
import { renderMembers, initMembers } from './members.js';
import { renderCategories, initCategories } from './categories.js';
import { renderReports, initReports } from './reports.js';
import { renderStats } from './stats.js';
import { renderSecurity, initSecurity } from './security.js';

import { BACKEND } from '../../config.js';

const ALL_SUBS = [
  ['affiche', () => "Jeux à l'affiche", renderAfficheAdmin],
  ['cal', () => 'Calendrier', renderCalendar],
  ['jeux', () => 'Jeux', renderGamesAdmin],
  ['categories', () => 'Catégories', renderCategories],
  ['membres', () => `Membres <span class="cnt">${S.members.length}</span>`, renderMembers],
  ['fix', () => `Fiches à compléter <span class="cnt">${S.games.filter(isIncomplete).length}</span>`, renderFix],
  ['rep', () => `Signalements <span class="cnt">${S.club.reports.length}</span>`, renderReports],
  ['stats', () => 'Statistiques', renderStats],
  ['sec', () => 'Sécurité', renderSecurity],
];
const SUBS = ALL_SUBS.filter(x => !['jeux', 'categories', 'membres'].includes(x[0]) || BACKEND === 'supabase');     // la gestion des jeux n'existe qu'avec la base de données
export function renderAdmin(el) {
  if (!S.admin) return;                                  // garde-fou : l'onglet n'existe que pour les admins
  const cur = SUBS.find(x => x[0] === S.sub.admin) || SUBS[0];
  el.innerHTML = `<div class="ss-subnav">${SUBS.map(([k, label]) => `<button class="${k === cur[0] ? 'on' : ''}" data-act="sub" data-tab="admin" data-sub="${k}">${label()}</button>`).join('')}</div><div id="adminBody"></div>`;
  cur[2](document.getElementById('adminBody'));
}
export function initAdmin() { initAfficheAdmin(); initCalendar(); initReports(); initSecurity(); initGamesAdmin(); initMembers(); initCategories(); }
