// Vie du club sur le Google Sheet (apps-script/Club.gs). Même contrat que demoClub.js : les écrans ne voient aucune différence.
import { API_URL } from '../config.js';

let authFn = () => ({});                                  // fournit { username, password } pour les actions admin (branché dans main.js)
const post = async body => (await fetch(API_URL, { method: 'POST', body: JSON.stringify(body) })).json();
const admin = () => { const a = authFn(); return { username: a.username || '', password: a.password || '' }; };

export const sheetsClub = {
  isDemo: false,
  setAuth(fn) { authFn = fn; },
  async load() {
    const t = await (await fetch(`${API_URL}?sheet=club`)).text();
    let c; try { c = JSON.parse(t); } catch { throw new Error('NONJSON'); }
    if (!c || !Array.isArray(c.sessions)) throw new Error('NOCLUB');       // script pas encore redéployé avec Club.gs
    return { sessions: c.sessions, tables: c.tables || [], explainers: c.explainers || {}, reports: c.reports || [] };
  },
  setAttendance: (sid, user, status) => post({ action: 'clubAttend', username: user, sid, status }),
  createSession: d => post({ action: 'clubCreateSession', ...admin(), ...d }),
  deleteSession: sid => post({ action: 'clubDeleteSession', ...admin(), sid }),
  createTable: d => post({ action: 'clubCreateTable', username: d.who, ...d }),
  joinTable: (tid, user) => post({ action: 'clubJoinTable', username: user, tid }),
  leaveTable: (tid, user) => post({ action: 'clubLeaveTable', username: user, tid }),
  toggleWait: (tid, user) => post({ action: 'clubToggleWait', username: user, tid }),
  toggleExplainer: (gameKey, user) => post({ action: 'clubToggleExplainer', username: user, gameKey }),
  addReport: r => post({ action: 'clubAddReport', username: r.who, gameKey: r.gameKey, gameTitle: r.gameTitle, txt: r.txt }),
  resolveReport: id => post({ action: 'clubResolveReport', ...admin(), id }),
};
