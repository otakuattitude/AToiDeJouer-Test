// Test de bout en bout version Supabase : serveur statique + navigateur + le VRAI schéma SQL (supabase/*.sql) sur un PostgreSQL temporaire.
// Lancer : node tests/e2e-pg.mjs
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { startPg } from './pgHarness.mjs';
const require = createRequire(import.meta.url);
let chromium; try { ({ chromium } = require('playwright')); } catch { console.log('playwright absent : test ignoré'); process.exit(0); }
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = http.createServer((q, r) => { const f = path.join(root, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'text/plain' }); r.end(d); } }); }).listen(0);
const port = srv.address().port;
const games = JSON.parse(fs.readFileSync(path.join(root, 'tests/games.json'), 'utf8')).map(g => ({ JEU: g.title, AMBIANCE: g.amb.join(' / '), DUREE: g.duree, JOUEURS: g.players, NIVEAU: g.niveau, MODE: g.modes.join(' / '), FORMAT: g.formats.join(' / ') }));
const pgdb = startPg(); if (!pgdb) { console.log('PostgreSQL absent : test ignoré'); process.exit(0); }
const q1 = t => "$q$" + String(t) + "$q$";
pgdb.admin(`insert into membres (nom) values ('David'), ('Ancien'); select prive.definir_mdp_admin('David', 'okok12');`);      // « Ancien » = profil sans mot de passe
for (const [p, n] of [['Lea', 'Martin'], ['Tom', 'Durand']]) pgdb.rpc('creer_membre', { p_prenom: p, p_nom: n, p_email: p.toLowerCase() + '@mail.fr', p_mdp: p.toLowerCase() + '123' });
pgdb.admin(games.map(g => `insert into jeux (cle, titre, duree, joueurs, niveau) values (prive.norm_txt(${q1(g.JEU)}), ${q1(g.JEU)}, ${q1(g.DUREE)}, ${q1(g.JOUEURS)}, ${q1(g.NIVEAU)});
  select prive.lier_categories(prive.norm_txt(${q1(g.JEU)}), 'ambiance', ${q1(g.AMBIANCE)}, false), prive.lier_categories(prive.norm_txt(${q1(g.JEU)}), 'mode', ${q1(g.MODE)}, false), prive.lier_categories(prive.norm_txt(${q1(g.JEU)}), 'format', ${q1(g.FORMAT)}, false)`).join(';\n'));
const count = sql => +pgdb.admin(sql);
const inDays = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
let fail = 0; const ok = (c, m) => { console.log((c ? 'OK   ' : 'FAIL ') + m); if (!c) fail++; };

const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1200, height: 900 } });
const errs = []; pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if (m.type() === 'error' && !/net::|fonts|cdnjs|Failed to load resource/.test(m.text())) errs.push(m.text()); });
await pg.route(/fonts\.|cdnjs/, r => r.abort());
await pg.route('**/rest/v1/rpc/*', async r => {
  const q = r.request(), h = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
  if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: h });
  try { r.fulfill({ contentType: 'application/json', body: JSON.stringify(pgdb.rpc(new URL(q.url()).pathname.split('/').pop(), JSON.parse(q.postData() || '{}'))), headers: h }); }
  catch (e) { r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: String(e.message) }), headers: h }); }
});
const signIn = async (id, pw = '') => { if (await pg.isVisible('#logoutBtn')) await pg.click('#logoutBtn'); await pg.click('#profileBtn'); await pg.fill('#loginId', id); await pg.fill('#loginPwd', pw); await pg.click('#loginForm .primary'); };
const who = async name => { await signIn(name === 'David' ? 'David' : name.toLowerCase() + '@mail.fr', name === 'David' ? 'okok12' : name.toLowerCase() + '123'); await pg.waitForSelector('#loginDialog', { state: 'hidden' }); };
const admin = async () => { await who('David'); await pg.waitForSelector('[data-tab=admin]:not([hidden])'); };
const reload = async () => { await pg.reload(); await pg.waitForSelector('#catalogue > *'); };

await pg.goto(`http://localhost:${port}/`);
await pg.waitForSelector('#catalogue > *');
ok((await pg.textContent('#navCount')) === String(games.length), `catalogue : ${games.length} jeux affichés`);
ok(await pg.isHidden('[data-tab=admin]') && await pg.isHidden('[data-tab=profile]'), 'invité : pas d\'onglet Admin ni Profil');
await pg.click('[data-tab=sessions]'); await pg.waitForSelector('.empty-card');
ok((await pg.textContent('#view')).includes('Aucune session'), 'sessions : vide au départ (aucune donnée d\'exemple)');

await admin(); await pg.click('[data-tab=admin]');
for (const [sub, sel] of [['fix', '.ss-stack'], ['rep', '.ss-stack'], ['stats', '.stathead'], ['sec', '#oldPwd'], ['affiche', '#afQ'], ['cal', '#newSession']]) { await pg.click(`[data-act=sub][data-sub=${sub}]`); await pg.waitForSelector(sel); ok(true, `admin > ${sub}`); }
await pg.fill('#ns-d', inDays(7)); await pg.fill('#ns-t', 'Soirée de test'); await pg.fill('#ns-c', '10'); await pg.click('[data-act=session-create]');
await pg.waitForSelector('.ss-item >> text=Soirée de test'); ok(true, 'admin : session créée');
await pg.fill('#ns-d', inDays(-5)); await pg.fill('#ns-t', 'Soirée passée'); await pg.click('[data-act=session-create]');
await pg.waitForTimeout(400);
ok(count('select count(*) from sessions') === 2, 'la base contient les 2 sessions (une passée)');
ok(!(await pg.textContent('#view')).includes('Soirée passée'), 'la soirée passée n\'est pas affichée');

await who('Lea'); await pg.waitForSelector('[data-tab=profile]:not([hidden])');
await pg.click('[data-tab=sessions]'); await pg.waitForSelector('.ss-hero');
await pg.click('.ss-hero [data-act=rsvp][data-v$=":in"]'); await pg.waitForSelector('.ss-pill.ok'); ok(true, 'Lea : inscrite à la soirée');
await pg.click('.ss-hero [data-act=session-open]'); await pg.click('[data-act=table-new]'); await pg.waitForSelector('#tf-g');
await pg.selectOption('#tf-g', { index: 3 }); await pg.fill('#tf-n', '2'); await pg.click('[data-act=table-submit]');
await pg.waitForSelector('.ss-table'); ok(true, 'Lea : table publiée');
await reload(); ok(await pg.isHidden('#loginDialog'), 'le site s\'ouvre sans demander de se connecter'); await pg.click('[data-tab=sessions]'); await pg.waitForSelector('.ss-hero');
await pg.click('.ss-hero [data-act=session-open]'); await pg.waitForSelector('.ss-table');
ok((await pg.textContent('#view')).includes('Lea'), 'après rechargement : la table et Lea sont toujours là (enregistré dans la base)');

await who('Tom'); await pg.waitForSelector('[data-tab=profile]:not([hidden])');
await pg.click('[data-act=table-join]'); await pg.waitForSelector('text=Tu es inscrit'); ok(true, 'Tom : rejoint la table');
await pg.click('[data-tab=profile]'); await pg.waitForSelector('.ss-grid2'); ok((await pg.textContent('#view')).includes('Tom'), 'profil de Tom affiché');
await pg.click('[data-tab=foryou]'); await pg.waitForSelector('.ss-subnav');
await admin(); await pg.click('[data-tab=admin]'); await pg.click('[data-act=sub][data-sub=affiche]'); await pg.fill('#afQ', games[0].JEU.slice(0, 4)); await pg.click('#afSug [data-do=add]'); await pg.click('[data-do=pub]'); await pg.waitForSelector('.afstate.on');
ok(pgdb.admin('select actif from affiche') === 't', 'affiche : publiée dans la base');
await pg.click('[data-tab=catalogue]'); await pg.waitForSelector('#affiche:not([hidden])'); ok(true, 'bandeau visible dans le catalogue');
await pg.click('[data-tab=catalogue]'); await pg.waitForSelector('#filtersCard');
const total = +(await pg.textContent('#navCount'));
if (await pg.isVisible('#filterToggle')) await pg.click('#filterToggle'); await pg.selectOption('#fJoueurs', '2');
const two = +(await pg.textContent('#navCount')); ok(two > 0 && two < total, `filtre « 2 joueurs » : ${two} jeux sur ${total}`);
await pg.selectOption('#fExpl', 'oui'); ok(+(await pg.textContent('#navCount')) === 0, 'filtre « référent » : aucun pour l\'instant');
await pg.click('#resetFilters'); ok(+(await pg.textContent('#navCount')) === total, 'réinitialiser remet tout le catalogue');
await pg.evaluate(k => { location.hash = '#jeu-' + encodeURIComponent(k); }, games[0].JEU.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim());
await pg.waitForSelector('.ss-fiche'); ok(true, 'lien direct #jeu-… : la fiche s\'ouvre');
await pg.click('[data-act=modal-close]'); await pg.evaluate(() => { location.hash = '#session-' + document.querySelector('[data-act=session-open]')?.dataset.sid; });
if (await pg.isVisible('#logoutBtn')) await pg.click('#logoutBtn');
await pg.click('#profileBtn'); await pg.fill('#loginId', 'lea@mail.fr'); await pg.fill('#loginPwd', 'faux'); await pg.click('#loginForm .primary');
await pg.waitForSelector('#loginError:not([hidden])'); ok(true, 'mauvais mot de passe refusé'); await pg.click('#loginNew'); await pg.waitForSelector('#newDialog[open]');
await pg.fill('#newName', 'Zoe'); await pg.fill('#newFamily', 'Petit'); await pg.fill('#newEmail', 'zoe@mail.fr'); await pg.fill('#newPwd1', 'zoe123'); await pg.fill('#newPwd2', 'autre1'); await pg.click('#newForm .primary');
ok((await pg.textContent('#newError')).includes('ne correspondent pas'), 'création : mots de passe différents refusés');
await pg.fill('#newPwd2', 'zoe123'); await pg.click('#newForm .primary'); await pg.waitForSelector('#newDialog', { state: 'hidden' });
ok(count("select count(*) from membres where nom = 'Zoe' and nom_famille = 'Petit' and email = 'zoe@mail.fr'") === 1, 'création : prénom, nom et e-mail enregistrés, connecté ensuite');
if (await pg.isVisible('#logoutBtn')) await pg.click('#logoutBtn');
await pg.click('#profileBtn'); await pg.fill('#loginId', 'Ancien'); await pg.click('#loginForm .primary'); await pg.waitForSelector('#newDialog[open]');
ok((await pg.textContent('#newTitle')).includes('Finaliser'), 'ancien profil sans mot de passe : proposition de le finaliser');
await pg.fill('#newFamily', 'Vieux'); await pg.fill('#newEmail', 'ancien@mail.fr'); await pg.fill('#newPwd1', 'vieux1'); await pg.fill('#newPwd2', 'vieux1'); await pg.click('#newForm .primary'); await pg.waitForSelector('#newDialog', { state: 'hidden' });
ok(count("select count(*) from membres_secrets where nom = 'Ancien' and mdp_hash is not null") === 1, 'ancien profil finalisé avec un mot de passe');
pg.on('dialog', d => d.accept());
await admin(); await pg.click('[data-tab=admin]'); await pg.click('[data-act=sub][data-sub=jeux]'); await pg.waitForSelector('[data-act=game-new]');
await pg.click('[data-act=game-new]'); await pg.fill('#gf-titre', 'Jeu de Test'); await pg.fill('#gf-joueurs', '2–6'); await pg.fill('#gf-duree', '30 min'); await pg.check('#gc-ambiance input >> nth=0'); await pg.fill('#gn-format', 'Jeu de dés'); await pg.click('[data-act=game-cat-add][data-cat=format]'); await pg.waitForSelector('#gc-format .chk >> text=Jeu de dés'); await pg.fill('#gn-format', 'Jeu de rôle'); await pg.click('[data-act=game-cat-add][data-cat=format]'); await pg.waitForSelector('#gc-format .chk >> text=Jeu de rôle');
await pg.fill('#gf-description', 'Une description écrite à la main.'); await pg.fill('#gf-memo', 'Étape 1 ; Étape 2');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
await pg.setInputFiles('#gf-file', { name: 'a.png', mimeType: 'image/png', buffer: png }); await pg.waitForSelector('#gf-prev img');
await pg.click('[data-act=game-save]'); await pg.waitForSelector('.ss-item >> text=Jeu de Test'); ok(true, 'admin : jeu ajouté depuis le formulaire');
ok(count("select count(*) from jeux_categories jc join categories c on c.id = jc.categorie_id where jc.jeu_cle = 'jeu de test' and c.type = 'format' and c.libelle in ('Jeu de dés', 'Jeu de rôle')") === 2 && count("select count(*) from jeux_categories jc join categories c on c.id = jc.categorie_id where jc.jeu_cle = 'jeu de test' and c.type = 'ambiance'") === 1, 'plusieurs formats enregistrés, un lien par catégorie');
ok(count("select count(*) from jeux where cle = 'jeu de test' and description like 'Une description%'") === 1 && count("select count(*) from jeux_images where cle = 'jeu de test'") === 1, 'le jeu, sa description et sa photo sont en base');
await pg.click('[data-act=game-edit][data-key="jeu de test"]'); await pg.fill('#gf-description', 'Description modifiée.'); await pg.click('[data-act=game-save]'); await pg.waitForSelector('.ss-item >> text=Jeu de Test');
ok(count("select count(*) from jeux where description = 'Description modifiée.'") === 1, 'modification enregistrée');
await pg.click('[data-act=sub][data-sub=categories]'); await pg.waitForSelector('[data-act=cat-edit]'); await pg.fill('#cn-mode', 'Mode de test'); await pg.click('[data-act=cat-add][data-type=mode]');
await pg.waitForSelector('text=Mode de test'); ok(count("select count(*) from categories where type = 'mode' and libelle = 'Mode de test'") === 1, 'admin : catégorie ajoutée');
await pg.click('[data-act=cat-edit] >> nth=0'); await pg.fill('#ce-lib', 'Renommée'); await pg.click('[data-act=cat-save]'); await pg.waitForSelector('text=Renommée'); ok(count("select count(*) from categories where libelle = 'Renommée'") === 1, 'admin : catégorie renommée');
await pg.click('[data-tab=catalogue]'); await pg.waitForSelector('#filtersCard');
await pg.evaluate(() => { location.hash = '#jeu-jeu%20de%20test'; }); await pg.waitForSelector('.ss-fiche');
ok((await pg.textContent('.ss-fiche')).includes('Description modifiée.'), 'la fiche du jeu affiche sa description');
await pg.click('[data-act=modal-close]');
ok(await pg.evaluate(() => [...document.querySelectorAll('img')].some(i => i.src.startsWith('data:image/'))), 'la photo ajoutée s\'affiche dans le catalogue');
await admin(); await pg.click('[data-tab=admin]'); await pg.click('[data-act=sub][data-sub=membres]'); await pg.waitForSelector('[data-act=member-del]');
const before = count('select count(*) from membres');
ok((await pg.textContent('#adminBody')).includes('tom@mail.fr') && (await pg.textContent('#adminBody')).includes('Durand'), 'admin : liste des membres avec nom et e-mail');
ok(await pg.locator('[data-act=member-del][data-name=David]').count() === 0, 'admin : pas de bouton pour se supprimer soi-même');
await pg.click('[data-act=member-del][data-name=Tom]'); await pg.waitForFunction(() => !document.querySelector('[data-act=member-del][data-name=Tom]'));
ok(count('select count(*) from membres') === before - 1 && count("select count(*) from membres where nom = 'Tom'") === 0, 'admin : membre supprimé');
await pg.click('[data-act=member-add]'); await pg.fill('#ma-p', 'Nina'); await pg.fill('#ma-n', 'Blanc'); await pg.fill('#ma-e', 'nina@mail.fr'); await pg.check('#ma-a'); await pg.click('[data-act=member-add-save]');
await pg.waitForSelector('[data-act=member-role][data-name=Nina]'); ok(count("select count(*) from membres where nom = 'Nina' and admin and email = 'nina@mail.fr'") === 1, 'admin : membre ajouté directement (en admin)');
await pg.click('[data-act=member-role][data-name=Nina]'); await pg.waitForSelector('[data-act=member-role][data-name=Nina][data-admin="1"]');
ok(count("select count(*) from membres where nom = 'Nina' and not admin") === 1, 'admin : droits d\'admin retirés');
await pg.click('[data-act=member-role][data-name=Nina]'); await pg.waitForSelector('[data-act=member-role][data-name=Nina][data-admin="0"]'); ok(count("select count(*) from membres where nom = 'Nina' and admin") === 1, 'admin : membre promu admin');
ok(errs.length === 0, 'aucune erreur JavaScript' + (errs.length ? ' : ' + errs.join(' | ') : ''));
await b.close(); srv.close(); pgdb.stop(); process.exit(fail ? 1 : 0);
