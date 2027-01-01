// Admin > Fiches à compléter : liste calculée sur le vrai catalogue (champs manquants).
import { S } from '../../core/state.js';
import { esc } from '../../core/dom.js';
import { isIncomplete, missingFields } from '../../domain/games.js';

export function renderFix(el) {
  const bad = S.games.filter(isIncomplete);
  el.innerHTML = `<div class="card ss-stack"><span class="ss-label">Fiches incomplètes</span>${bad.length ? bad.map(g => { const m = missingFields(g); return `<div class="ss-item"><b>${esc(g.title)}</b><span class="muted">${m.join(', ')} manquant${m.length > 1 ? 's' : ''}</span></div>`; }).join('') : '<p class="muted">Toutes les fiches ont leurs joueurs et leur durée.</p>'}
    <p class="muted small">Pour compléter une fiche : onglet « Jeux » de l'admin, bouton Modifier (le Google Sheet n'est plus utilisé sur le site de test).</p></div>`;
}
