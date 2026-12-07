// Onglet Profil : mes soirées, mes tables, mes notes. (Le « Passeport Ludique » viendra ici : voir docs/ROADMAP.md)
import { S, gameByKey } from '../core/state.js';
import { esc } from '../core/dom.js';
import { sortSessions, dateParts } from '../domain/sessions.js';
import { dateBox, icon } from '../components/ui.js';
import { demoNote } from './sessions.js';

export function renderProfile(el) {
  const me = S.user, sessions = sortSessions(S.club.sessions).filter(s => s.attendees.includes(me)), tables = S.club.tables.filter(t => t.players.includes(me));
  const rated = Object.entries(S.ratings[me] || {}).map(([k, v]) => ({ g: gameByKey(k), v })).filter(x => x.g);
  const n = (c, one, many) => `${c} ${c > 1 ? many : one}`;
  el.innerHTML = demoNote() + `<div class="card banner"><div class="ss-line"><span class="avatar big-av">${esc(me[0])}</span><div><h2>${esc(me)}</h2>
    <p class="muted">${n(sessions.length, 'soirée', 'soirées')} · ${n(tables.length, 'table', 'tables')} · ${n(rated.length, 'jeu noté', 'jeux notés')}</p></div></div></div>
    <div class="ss-grid2 even"><div class="card ss-stack"><span class="ss-label">Mes prochaines soirées</span>${sessions.length ? sessions.map(s => `<button class="ss-row flat" data-act="session-open" data-sid="${s.id}">${dateBox(s.date, true)}<span class="ss-mid"><b>${esc(s.title)}</b><span class="muted">${esc(s.h1)} – ${esc(s.h2)}</span></span></button>`).join('') : '<p class="muted">Pas encore inscrit à une soirée.</p>'}</div>
    <div class="card ss-stack"><span class="ss-label">Mes tables</span>${tables.length ? tables.map(t => `<div class="ss-item"><b>${esc(t.gameTitle)}</b><span class="muted">${dateParts(S.club.sessions.find(s => s.id === t.sid).date).short} · ${esc(t.heure)}</span></div>`).join('') : '<p class="muted">Aucune table.</p>'}
    <span class="ss-label">Mes notes</span>${rated.length ? rated.map(x => `<div class="ss-item"><b>${esc(x.g.title)}</b><span class="pill-amber">${icon('star')} ${x.v}</span></div>`).join('') : '<p class="muted">Aucune note.</p>'}</div></div>`;
}
