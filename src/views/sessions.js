// Onglet Sessions : prochaine soirée, liste des dates, détail d'une soirée avec ses tables.
import { S, gameByKey } from '../core/state.js';
import { esc } from '../core/dom.js';
import { dateParts, sortSessions, placesLeft, MODES } from '../domain/sessions.js';
import { gauge, dateBox, avatar, avatars, person, typePill, pill, icon } from '../components/ui.js';
import { thumb } from '../components/games.js';
import { clubIsDemo } from '../api/index.js';

export const demoNote = () => S.clubError ? `<p class="ss-demo err">${icon('triangle-exclamation')} ${esc(S.clubError)}</p>` : clubIsDemo ? `<p class="ss-demo">${icon('flask')} Données d'exemple : les sessions et les tables ne sont pas encore enregistrées dans le Google Sheet.</p>` : '';
const tablesOf = sid => S.club.tables.filter(t => t.sid === sid);

export function rsvpHtml(s) {
  const inn = s.attendees.includes(S.user), maybe = s.maybe.includes(S.user), full = s.attendees.length >= s.cap && !inn;
  if (inn) return `${pill(icon('check') + ' Tu participes', 'ok')}<button class="btn full" data-act="rsvp" data-v="${s.id}:out">Me désinscrire</button>`;
  return `<button class="btn primary full" data-act="rsvp" data-v="${s.id}:in"${full ? ' disabled' : ''}>${icon('check')} ${full ? 'Complet' : 'Je participe'}</button>
    <button class="btn full ${maybe ? 'blue' : ''}" data-act="rsvp" data-v="${s.id}:maybe">${maybe ? 'Peut-être (choisi)' : 'Peut-être'}</button>`;
}

function listHtml() {
  const all = sortSessions(S.club.sessions);
  if (!all.length) return '<div class="card empty-card"><i class="fa-solid fa-calendar ic-amber big"></i><h3>Aucune session programmée</h3><p class="muted">Le bureau n\'a pas encore publié de date.</p></div>';
  const n = all[0], nt = tablesOf(n.id), free = nt.reduce((a, t) => a + Math.max(0, placesLeft(t)), 0), p = dateParts(n.date);
  const hero = `<div class="card ss-hero"><div class="ss-hero-main">${dateBox(n.date, false, true)}
    <div class="ss-col"><span class="ss-line">${pill('Prochaine session', 'y')}${typePill(n.type)}</span><h2>${esc(n.title)}</h2>
    <span class="ss-meta"><span>${icon('clock')} ${p.long}, ${esc(n.h1)} – ${esc(n.h2)}</span><span>${icon('location-dot')} ${esc(n.lieu)}</span></span>
    <span class="ss-line wrap">${gauge(n.attendees.length, n.cap, 230)}${avatars(n.attendees)}</span>
    <button class="btn sm" data-act="session-open" data-sid="${n.id}" style="align-self:flex-start">${nt.length} table${nt.length > 1 ? 's' : ''} ouverte${nt.length > 1 ? 's' : ''} · ${free} place${free > 1 ? 's' : ''} libre${free > 1 ? 's' : ''}</button></div></div>
    <div class="ss-col ss-side">${rsvpHtml(n)}<button class="btn soft sm" data-act="ics" data-id="${n.id}">${icon('download')} Exporter vers mon agenda</button></div></div>`;
  const rows = all.slice(1).map(s => `<button class="ss-row" data-act="session-open" data-sid="${s.id}">${dateBox(s.date, true)}
    <span class="ss-mid"><span class="ss-line"><b>${esc(s.title)}</b>${typePill(s.type)}</span><span class="muted">${esc(s.h1)} – ${esc(s.h2)} · ${esc(s.lieu)}</span></span>${gauge(s.attendees.length, s.cap, 190)}
    <span class="ss-state">${s.attendees.includes(S.user) ? pill(icon('check') + ' Inscrit', 'ok') : '<span class="btn sm primary">Voir</span>'}</span></button>`).join('');
  return hero + `<div class="ss-stack"><span class="ss-label">À venir</span>${rows || '<p class="muted">Pas d\'autre date pour l\'instant.</p>'}</div>`;
}

function tableCard(t) {
  const g = gameByKey(t.gameKey), left = placesLeft(t), mine = t.players.includes(S.user), waiting = t.wait.includes(S.user);
  const slots = t.players.map((n, i) => avatar(n, i)).join('') + Array.from({ length: Math.max(0, left) }, () => '<span class="ss-slot"></span>').join('');
  const acts = mine ? `${pill('Tu es inscrit', 'y')}<button class="btn full" data-act="table-leave" data-id="${t.id}">Me désinscrire</button>`
    : left <= 0 ? `${pill('Complet', 'w')}<button class="btn full" data-act="table-wait" data-id="${t.id}">${waiting ? 'Quitter la liste d\'attente' : 'Liste d\'attente'}${t.wait.length ? ' (' + t.wait.length + ')' : ''}</button>`
    : `${pill(`${left} place${left > 1 ? 's' : ''} libre${left > 1 ? 's' : ''}`, 'ok')}<button class="btn blue full" data-act="table-join" data-id="${t.id}">Rejoindre la table</button>`;
  return `<div class="card ss-table"><span class="ss-cover">${g ? thumb(g) : icon('dice')}</span><div class="ss-info"><span class="ss-line"><b class="big">${esc(t.gameTitle)}</b><span class="muted b">${esc(t.heure)}</span></span>
    <span class="muted">${t.note ? '« ' + esc(t.note) + ' » · ' : ''}proposé par <b class="strong">${esc(t.who)}</b></span>
    <span class="chips"><span class="chip">${icon(t.mode === 'explain' ? 'hand' : 'list')} ${esc(MODES[t.mode])}</span>${g ? `<span class="chip">${icon('clock')} ${esc(g.duree)}</span>` : ''}${t.box ? `<span class="chip">${icon('box')} Boîte apportée</span>` : ''}</span>
    <span class="ss-line">${slots}<span class="muted b">${t.players.length}/${t.total}</span></span></div>
    <div class="ss-act">${acts}<button class="btn soft sm full" data-act="table-wa" data-id="${t.id}">${icon('whatsapp', true)} Annonce WhatsApp</button></div></div>`;
}

function detailHtml() {
  const s = S.club.sessions.find(x => x.id === S.sid);
  if (!s) { S.sid = null; return listHtml(); }
  const ts = tablesOf(s.id);
  return `<div class="card ss-hero"><div class="ss-hero-main">${dateBox(s.date, false, true)}<div class="ss-col"><button class="btn soft sm" data-act="session-back" style="align-self:flex-start">${icon('chevron-left')} Toutes les sessions</button>
    <h2>${esc(s.title)}</h2><span class="muted b">${esc(s.h1)} – ${esc(s.h2)} · ${esc(s.lieu)}</span></div></div>
    <div class="ss-side-row">${gauge(s.attendees.length, s.cap, 210)}<div class="ss-col ss-side">${rsvpHtml(s)}</div></div></div>
    <div class="ss-grid2"><div class="ss-stack"><div class="ss-bar"><span class="ss-label">Tables ce soir-là · ${ts.length}</span><button class="btn primary" data-act="table-new" data-sid="${s.id}">${icon('plus')} Proposer une table</button></div>
    ${ts.length ? ts.map(tableCard).join('') : '<div class="card empty-card"><p class="muted">Aucune table pour l\'instant. Propose la première !</p></div>'}</div>
    <div class="ss-stack"><div class="card ss-col"><span class="ss-label">Inscrits · ${s.attendees.length}</span><div class="chips">${s.attendees.slice(0, 12).map((n, i) => person(n, i)).join('')}</div>${s.attendees.length > 12 ? `<span class="muted b">+ ${s.attendees.length - 12} autres</span>` : ''}</div>
    <div class="card ss-col"><span class="ss-label">Infos pratiques</span><span class="b">${esc(s.note || 'Pas d\'information particulière.')}</span><button class="btn sm full" data-act="ics" data-id="${s.id}">${icon('download')} Exporter vers mon agenda</button></div></div></div>`;
}
export function renderSessions(el) { el.innerHTML = demoNote() + (S.sid ? detailHtml() : listHtml()); }
