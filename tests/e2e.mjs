// Test de bout en bout : serveur statique local + navigateur + faux Google Script. Lancer : node tests/e2e.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { console.log('playwright absent : test ignoré'); process.exit(0); }
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); r.end(d); } }); }).listen(0);
const port = srv.address().port;
const games = JSON.parse(fs.readFileSync(path.join(root, 'tests/games.json'), 'utf8')).map(g => ({ JEU: g.title, AMBIANCE: g.amb.join(' / '), DUREE: g.duree, JOUEURS: g.players, NIVEAU: g.niveau, MODE: g.modes.join(' / '), FORMAT: g.formats.join(' / ') }));
const users = [{ prenom: 'David', admin: true }, { prenom: 'Lea', admin: false }];
let affiche = { actif: false }; const posts = [];
let fail = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fail++; };

const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1200, height: 900 } });
const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/net::|fonts|cdnjs|Failed to load resource/.test(m.text())) errs.push(m.text()); });
await pg.route(/fonts\.|cdnjs/, r => r.abort());
await pg.route('**/script.google.com/**', async r => {
  const q = r.request();
  if (q.method() === 'GET') { const s = new URL(q.url()).searchParams.get('sheet'); const body = { users, jeux: games, Notes: [], Souhaits: [], affiche }[s]; return r.fulfill({ contentType: 'application/json', body: JSON.stringify(body ?? []), headers: { 'access-control-allow-origin': '*' } }); }
  const d = JSON.parse(q.postData()); posts.push(d);
  let res = { result: 'success' }; if (d.action === 'login') res = { result: d.password === 'ok' ? 'success' : 'denied' };
  if (d.action === 'setAffiche') affiche = { actif: d.actif, titre: d.titre, soustitre: d.soustitre, jeux: d.jeux };
  r.fulfill({ contentType: 'application/json', body: JSON.stringify(res), headers: { 'access-control-allow-origin': '*' } });
});
await pg.goto(`http://localhost:${port}/`);
await pg.waitForSelector('#pickDialog[open]');
await pg.click('#pickGuest');
await pg.waitForSelector('.gamecard, .grow, #catalogue > *');
ok((await pg.textContent('#navCount')) === String(games.length), `catalogue : ${games.length} jeux affichés`);
ok(await pg.isHidden('[data-tab=admin]') && await pg.isHidden('[data-tab=profile]'), 'invité : pas d\'onglet Admin ni Profil');
await pg.click('[data-tab=sessions]'); await pg.waitForSelector('.ss-hero');
ok((await pg.$$('.ss-row')).length >= 1, 'sessions : liste des dates');
await pg.click('.ss-hero [data-act=session-open]'); await pg.waitForSelector('.ss-table');
ok((await pg.$$('.ss-table')).length >= 1, 'détail : tables affichées');
await pg.click('[data-act=rsvp]'); await pg.waitForSelector('#pickDialog[open]'); ok(true, 'invité : « Je participe » demande un profil');
await pg.selectOption('#pickSelect', 'Lea'); await pg.click('#pickForm .primary');
await pg.waitForSelector('[data-tab=profile]:not([hidden])'); ok(true, 'membre : onglet Profil visible');
await pg.click('[data-act=rsvp][data-v$=":in"]'); await pg.waitForSelector('.ss-pill.ok'); ok(true, 'membre : inscription à la session');
await pg.click('[data-tab=profile]'); await pg.waitForSelector('.ss-grid2'); ok((await pg.textContent('#view')).includes('Lea'), 'profil : affiché');
await pg.click('[data-tab=foryou]'); await pg.waitForSelector('.ss-subnav'); ok(true, 'pour moi : affiché');
await pg.selectOption('#profileSelect', 'David'); await pg.fill('#pwInput', 'ok'); await pg.click('#pwForm .primary');
await pg.waitForSelector('[data-tab=admin]:not([hidden])'); ok(true, 'admin : onglet visible après mot de passe');
await pg.click('[data-tab=admin]');
for (const [sub, sel] of [['cal', '#newSession'], ['fix', '.ss-stack'], ['rep', '.ss-stack'], ['stats', '.stathead'], ['sec', '#oldPwd'], ['affiche', '#afQ']]) {
  await pg.click(`[data-act=sub][data-sub=${sub}]`); await pg.waitForSelector(sel); ok(true, `admin > ${sub}`);
}
await pg.fill('#afQ', games[0].JEU.slice(0, 4)); await pg.click('#afSug [data-do=add]'); await pg.fill('#afSub', 'Soirée test');
await pg.click('[data-do=pub]'); await pg.waitForSelector('.afstate.on');
const pub = posts.find(p => p.action === 'setAffiche');
ok(pub && pub.password === 'ok' && pub.jeux.length === 1, 'affiche : publiée avec le mot de passe de session');
await pg.click('[data-tab=catalogue]'); await pg.waitForSelector('#affiche:not([hidden])'); ok(true, 'bandeau visible dans le catalogue');
ok(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await b.close(); srv.close(); process.exit(fail ? 1 : 0);
