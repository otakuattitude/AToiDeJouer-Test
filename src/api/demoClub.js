// Vie du club (sessions, tables, expliqueurs, signalements) en DONNÉES D'EXEMPLE, gardées en mémoire.
// Ce fichier définit le CONTRAT que devra respecter la version Google Sheet (sheetsClub.js) :
// mêmes fonctions, mêmes formes de données. Les écrans ne dépendent que de ce contrat.
//   load()                              -> { sessions, tables, explainers, reports }
//   setAttendance(sid, user, status)    status : 'in' | 'out' | 'maybe'
//   createSession(data) / deleteSession(id)                                  (admin)
//   createTable(data)  / joinTable(tid, user) / leaveTable(tid, user) / toggleWait(tid, user)
//   toggleExplainer(gameKey, user)
//   addReport({ gameKey, gameTitle, who, txt }) / resolveReport(id)          (resolveReport : admin)
let db = null;
const NAMES = ['Alex', 'Bob', 'Léa', 'Hugo', 'Inès', 'Maël', 'David', 'Tom', 'Sarah', 'Nina', 'Paul', 'Jade', 'Louis', 'Emma', 'Noé', 'Lola', 'Yann', 'Zoé'];
const iso = d => d.toISOString().slice(0, 10);
const nextFriday = (from, add = 0) => { const d = new Date(from); d.setUTCDate(d.getUTCDate() + ((5 - d.getUTCDay() + 7) % 7 || 7) + add); return iso(d); };

function seed(games) {
  const now = new Date(), f1 = nextFriday(now), f2 = nextFriday(now, 7), f3 = nextFriday(now, 28);
  const dayAfter = d => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); return iso(x); };
  const g = i => games[i % games.length] || { key: 'jeu', title: 'Jeu' };
  const [g0, g1, g2] = [g(0), g(1), g(2)];
  db = {
    nextId: 100,
    sessions: [
      { id: 1, date: f1, title: 'Soirée jeux · Apéro Secret', type: 'Soirée classique', lieu: 'MJC Lou Regain, Coudoux', h1: '19h', h2: '22h', cap: 24, note: 'Chacun apporte une boisson ou une bouchée à partager. Ouverture des portes à 18h45.', attendees: NAMES.slice(0, 13), maybe: [] },
      { id: 2, date: f2, title: 'Soirée de Noël', type: 'Soirée classique', lieu: 'MJC Lou Regain, Coudoux', h1: '19h', h2: '22h30', cap: 24, note: '', attendees: NAMES.slice(0, 6), maybe: [] },
      { id: 3, date: dayAfter(f2), title: 'Murder Party : le manoir', type: 'Événement spécial', lieu: 'Salle des fêtes', h1: '20h', h2: 'minuit', cap: 20, note: 'Costumes bienvenus.', attendees: NAMES.slice(0, 18), maybe: [] },
      { id: 4, date: f3, title: 'Campagne Donjons & Dragons', type: 'JDR · D&D', lieu: 'MJC Lou Regain, Coudoux', h1: '19h', h2: '23h', cap: 5, note: '', attendees: NAMES.slice(0, 4), maybe: [] },
    ],
    tables: [
      { id: 1, sid: 1, gameKey: g0.key, gameTitle: g0.title, heure: '19h15', total: 4, players: ['Alex', 'Léa'], wait: [], note: 'Ouvert aux débutants !', who: 'Alex', mode: 'explain', box: true },
      { id: 2, sid: 1, gameKey: g1.key, gameTitle: g1.title, heure: '20h30', total: 4, players: ['Hugo', 'Inès', 'Maël', 'Bob'], wait: [], note: 'On découvre ensemble', who: 'Hugo', mode: 'discover', box: false },
      { id: 3, sid: 1, gameKey: g2.key, gameTitle: g2.title, heure: '19h30', total: 5, players: ['David', 'Léa', 'Tom'], wait: [], note: 'Venez nombreux', who: 'David', mode: 'explain', box: true },
    ],
    explainers: { [g0.key]: ['Alex', 'Léa'], [g1.key]: ['Hugo', 'Inès'], [g2.key]: ['David'] },
    reports: [{ id: 1, gameKey: g1.key, gameTitle: g1.title, who: 'Inès', txt: 'Il manque une carte.' }],
  };
}
const snapshot = () => structuredClone({ sessions: db.sessions, tables: db.tables, explainers: db.explainers, reports: db.reports });
const sess = id => db.sessions.find(s => s.id === id);
const tab = id => db.tables.find(t => t.id === id);
const OK = { result: 'success' };

export const demoClub = {
  isDemo: true,
  async load(games = []) { if (!db) seed(games); return snapshot(); },
  async setAttendance(sid, user, status) {
    const s = sess(sid); if (!s) return { result: 'error' };
    s.maybe = s.maybe.filter(n => n !== user);
    if (status === 'in') { if (s.attendees.length >= s.cap) return { result: 'full' }; if (!s.attendees.includes(user)) s.attendees.push(user); }
    else if (status === 'out') { s.attendees = s.attendees.filter(n => n !== user); db.tables.filter(t => t.sid === sid).forEach(t => { t.players = t.players.filter(n => n !== user); }); }
    else s.maybe.push(user);
    return OK;
  },
  async createSession(d) { db.sessions.push({ id: db.nextId++, note: '', attendees: [], maybe: [], ...d }); return OK; },
  async deleteSession(id) { db.sessions = db.sessions.filter(s => s.id !== id); db.tables = db.tables.filter(t => t.sid !== id); return OK; },
  async createTable(d) {
    const s = sess(d.sid); if (!s) return { result: 'error' };
    if (!s.attendees.includes(d.who) && s.attendees.length < s.cap) s.attendees.push(d.who);
    db.tables.push({ id: db.nextId++, players: [d.who], wait: [], ...d }); return OK;
  },
  async joinTable(tid, user) {
    const t = tab(tid), s = t && sess(t.sid); if (!t) return { result: 'error' };
    if (t.players.length >= t.total) return { result: 'full' };
    if (!s.attendees.includes(user) && s.attendees.length < s.cap) s.attendees.push(user);
    if (!t.players.includes(user)) t.players.push(user);
    t.wait = t.wait.filter(n => n !== user); return OK;
  },
  async leaveTable(tid, user) {
    const t = tab(tid); if (!t) return { result: 'error' };
    t.players = t.players.filter(n => n !== user);
    if (t.wait.length && t.players.length < t.total) t.players.push(t.wait.shift());   // la 1re personne en attente prend la place
    return OK;
  },
  async toggleWait(tid, user) { const t = tab(tid); if (!t) return { result: 'error' }; t.wait.includes(user) ? t.wait = t.wait.filter(n => n !== user) : t.wait.push(user); return OK; },
  async toggleExplainer(gameKey, user) {
    const a = db.explainers[gameKey] = db.explainers[gameKey] || [];
    const i = a.indexOf(user); i > -1 ? a.splice(i, 1) : a.push(user); return OK;
  },
  async addReport(r) { db.reports.push({ id: db.nextId++, ...r }); return OK; },
  async resolveReport(id) { db.reports = db.reports.filter(r => r.id !== id); return OK; },
};
