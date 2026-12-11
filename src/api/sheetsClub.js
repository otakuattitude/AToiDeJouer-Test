// Vie du club enregistrée dans le Google Sheet (apps-script/Club.gs). Même contrat que demoClub.js.
// Le serveur applique les règles (places, liste d'attente, verrou) : ici on ne fait que traduire les formes de données.
import { get, post } from './http.js';
import { noAcc, keyOf } from '../core/dom.js';

const names = a => (Array.isArray(a) ? a : []).map(noAcc);      // mêmes prénoms que la liste des membres (sans accents)

/** Transforme la réponse de GET ?sheet=club en { sessions, tables, explainers, reports }. Pure : testée dans tests/reco.test.mjs. */
export function parseClub(raw) {
  if (!raw || !Array.isArray(raw.sessions)) throw new Error('NOCLUB');
  const explainers = {};
  (raw.explainers || []).forEach(e => { const k = keyOf(e.gameTitle), who = noAcc(e.who); if (k && who) (explainers[k] = explainers[k] || []).push(who); });
  return {
    sessions: raw.sessions.map(s => ({ ...s, attendees: names(s.attendees), maybe: names(s.maybe) })),
    tables: (raw.tables || []).map(t => ({ ...t, gameKey: keyOf(t.gameTitle), who: noAcc(t.who), players: names(t.players), wait: names(t.wait) })),
    explainers,
    reports: (raw.reports || []).map(r => ({ ...r, gameKey: keyOf(r.gameTitle), who: noAcc(r.who) })),
  };
}

export const sheetsClub = {
  isDemo: false,
  load: async () => parseClub(await get('club')),
  setAttendance: (sid, user, status) => post({ action: 'clubSetAttendance', username: user, sid, status }),
  createTable: d => post({ action: 'clubCreateTable', username: d.who, sid: d.sid, gameTitle: d.gameTitle, heure: d.heure, total: d.total, note: d.note, mode: d.mode, box: d.box }),
  joinTable: (tid, user) => post({ action: 'clubJoinTable', username: user, tid }),
  leaveTable: (tid, user) => post({ action: 'clubLeaveTable', username: user, tid }),
  toggleWait: (tid, user) => post({ action: 'clubToggleWait', username: user, tid }),
  toggleExplainer: (gameKey, user, gameTitle) => post({ action: 'clubToggleExplainer', username: user, gameTitle }),
  addReport: r => post({ action: 'clubAddReport', username: r.who, gameTitle: r.gameTitle, txt: r.txt }),
  // réservées au bureau : auth = { username, password } (mot de passe gardé en mémoire, revérifié par le serveur)
  createSession: (d, auth) => post({ action: 'clubCreateSession', ...d, ...auth }),
  deleteSession: (id, auth) => post({ action: 'clubDeleteSession', ...auth, id }),
  resolveReport: (id, auth) => post({ action: 'clubResolveReport', ...auth, id }),
};
