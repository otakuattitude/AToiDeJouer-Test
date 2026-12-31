// Teste le vrai code Apps Script (Club.gs, Api.gs…) sur un faux Sheet. Lancer : node tests/gas.test.mjs
import assert from 'node:assert/strict';
import { createGas } from './gasHarness.mjs';
const T = (n, f) => { f(); console.log('OK   ' + n); };
const g = createGas({
  users: [{ prenom: 'David', admin: true, password: 'ok' }, { prenom: 'Léa' }, { prenom: 'Tom' }, { prenom: 'Zoé' }, { prenom: 'Max' }],
  games: [{ JEU: 'Catane' }, { JEU: 'Dixit' }], today: '2026-12-10',
});
const adm = { username: 'David', password: 'ok' };
const club = () => g.get({ sheet: 'club' });
const mk = (date, cap = 3, title = 'Soirée') => g.post({ action: 'clubCreateSession', ...adm, date, title, type: 'Soirée classique', lieu: 'MJC', h1: '19h', h2: '22h', cap }).id;

T('lecture à vide : onglets créés, rien à afficher', () => { assert.deepEqual(club(), { sessions: [], tables: [], explainers: {}, reports: [] }); });
T('création de session : réservée aux admins', () => {
  assert.equal(g.post({ action: 'clubCreateSession', username: 'Léa', password: 'ok', date: '2026-12-18' }).result, 'denied');
  assert.equal(g.post({ action: 'clubCreateSession', username: 'David', password: 'faux', date: '2026-12-18' }).result, 'denied');
  assert.equal(g.post({ action: 'clubCreateSession', ...adm, date: 'demain' }).result, 'error');
});
const s1 = mk('2026-12-18', 2, 'Vendredi'), old = mk('2026-11-20', 10, 'Ancienne');
T('dates et heures restent du texte ; soirée passée masquée mais conservée', () => {
  const c = club(); assert.equal(c.sessions.length, 1);
  assert.deepEqual([c.sessions[0].date, c.sessions[0].h1, c.sessions[0].cap], ['2026-12-18', '19h', 2]);
  assert.ok(g.sheets.Sessions.data.some(r => r[2] === 'Ancienne'), 'la soirée passée est toujours dans le Sheet');
});
T('inscription : capacité respectée, inconnus refusés, idempotente', () => {
  const a = (u, status = 'in') => g.post({ action: 'clubAttend', username: u, sid: s1, status }).result;
  assert.equal(a('Inconnu'), 'unknown_user'); assert.equal(a('léa'), 'success'); assert.equal(a('Léa'), 'success');
  assert.equal(a('Tom'), 'success'); assert.equal(a('Zoé'), 'full');
  assert.deepEqual(club().sessions[0].attendees, ['Léa', 'Tom']);
  assert.equal(a('Zoé', 'maybe'), 'success'); assert.deepEqual(club().sessions[0].maybe, ['Zoé']);
});
let tid;
T('table : créateur inscrit d\'office, places, attente, promotion', () => {
  const r = g.post({ action: 'clubCreateTable', username: 'Léa', sid: s1, gameKey: 'catane', gameTitle: 'Catane', heure: '19h15', total: 2, note: 'Débutants', mode: 'explain', box: true });
  tid = r.id; let t = club().tables[0];
  assert.deepEqual([t.players, t.total, t.box, t.heure], [['Léa'], 2, true, '19h15']);
  assert.equal(g.post({ action: 'clubJoinTable', username: 'Tom', tid }).result, 'success');
  assert.equal(g.post({ action: 'clubJoinTable', username: 'Zoé', tid }).result, 'full');
  assert.equal(g.post({ action: 'clubToggleWait', username: 'Zoé', tid }).result, 'success');
  assert.deepEqual(club().tables[0].wait, ['Zoé']);
  g.post({ action: 'clubLeaveTable', username: 'Léa', tid });
  t = club().tables[0]; assert.deepEqual([t.players, t.wait], [['Tom', 'Zoé'], []]);
  assert.ok(club().sessions[0].attendees.includes('Zoé') === false, 'session pleine : Zoé promue sur la table mais sans place à la soirée');
});
T('se désinscrire de la soirée libère les tables', () => {
  g.post({ action: 'clubAttend', username: 'Tom', sid: s1, status: 'out' });
  const c = club(); assert.ok(!c.tables[0].players.includes('Tom')); assert.ok(!c.sessions[0].attendees.includes('Tom'));
});
T('expliqueurs : on active puis on retire', () => {
  g.post({ action: 'clubToggleExplainer', username: 'Léa', gameKey: 'Catane' });
  assert.deepEqual(club().explainers, { catane: ['Léa'] });
  g.post({ action: 'clubToggleExplainer', username: 'Léa', gameKey: 'catane' }); assert.deepEqual(club().explainers, {});
});
T('signalements : le traité reste dans le Sheet', () => {
  g.post({ action: 'clubAddReport', username: 'Tom', gameKey: 'dixit', gameTitle: 'Dixit', txt: '=HYPERLINK("x") carte manquante' });
  const r = club().reports[0]; assert.ok(!r.txt.startsWith('=')); assert.equal(r.who, 'Tom');
  assert.equal(g.post({ action: 'clubResolveReport', username: 'Tom', password: 'x', id: r.id }).result, 'denied');
  assert.equal(g.post({ action: 'clubResolveReport', ...adm, id: r.id }).result, 'success');
  assert.equal(club().reports.length, 0); assert.equal(g.sheets.Signalements.data[1][6], 'traité');
});
T('suppression d\'une session : tables et inscriptions nettoyées', () => {
  assert.equal(g.post({ action: 'clubDeleteSession', ...adm, sid: s1 }).result, 'success');
  assert.equal(club().sessions.length, 0);
  ['Tables', 'TablesJoueurs'].forEach(n => assert.equal(g.sheets[n].data.length, 1, n + ' vide'));
  assert.ok(!g.sheets.Inscriptions.data.slice(1).some(r => r[0] === s1));
});
T('le catalogue et le bandeau marchent toujours', () => {
  assert.equal(g.get({ sheet: 'jeux' }).length, 2); assert.equal(g.get({ sheet: 'users' }).length, 5);
  assert.equal(g.post({ action: 'login', prenom: 'David', password: 'ok' }).result, 'success');
  assert.equal(g.post({ action: 'setAffiche', ...adm, actif: true, jeux: [{ title: 'Catane' }] }).result, 'success');
});
console.log('Script Google : tous les tests passent.');
