// Teste la base Supabase (supabase/*.sql) sur un vrai PostgreSQL, avec le rôle « anon » comme le site. Lancer : node tests/sql.test.mjs
import assert from 'node:assert/strict';
import { startPg } from './pgHarness.mjs';
const pg = startPg();
if (!pg) { console.log('PostgreSQL absent : test ignoré'); process.exit(0); }
const T = (n, f) => { try { f(); console.log('OK   ' + n); } catch (e) { console.log('FAIL ' + n + '\n' + e.message); process.exitCode = 1; } };
const r = (fn, a) => pg.rpc(fn, a);
const jour = n => pg.admin(`select (current_date + ${n})::text`);

try {
  pg.admin(`insert into membres (nom) values ('David'), ('Léa'), ('Tom'), ('Zoé'), ('Max');
    insert into jeux (cle, titre, joueurs) values ('catane','Catane','3–4'), ('dixit','Dixit','3–6');
    select prive.definir_mdp_admin('David', 'secret1');`);

  T('le site n\'a aucun accès direct aux tables ni aux fonctions internes', () => {
    for (const sql of ['select * from membres', 'select * from membres_secrets', 'select * from sessions', 'insert into membres (nom) values (\'X\')', 'select prive.verif_admin(\'David\',\'secret1\')', 'select prive.definir_mdp_admin(\'Tom\',\'abcdef\')'])
      assert.equal(pg.as('anon', sql).ok, false, sql);
  });
  T('catalogue_lire : jamais de mot de passe, forme identique à l\'ancien script', () => {
    const c = pg.rpc('catalogue_lire', {});
    assert.ok(['David', 'Léa', 'Max', 'Tom', 'Zoé'].every(n => c.users.some(u => u.prenom === n))); assert.equal(c.users.find(u => u.prenom === 'David').admin, true);
    assert.equal(c.jeux.length, 2); assert.equal(c.jeux[0].JEU, 'Catane'); assert.ok(!JSON.stringify(c).includes('mdp'));
    assert.equal(c.affiche.actif, false);
  });
  T('membres : création avec identité + mot de passe, contrôles, doublons, jamais admin', () => {
    const ok = { p_prenom: 'Élodie', p_nom: 'Martin', p_email: 'Elodie@Mail.fr', p_mdp: 'abcdef' };
    assert.equal(r('creer_membre', { ...ok, p_mdp: 'abc' }).result, 'tooshort'); assert.equal(r('creer_membre', { ...ok, p_email: 'pas-un-mail' }).result, 'invalid_email');
    assert.equal(r('creer_membre', { ...ok, p_nom: '' }).result, 'error');
    assert.equal(r('creer_membre', ok).nom, 'Élodie');
    assert.equal(r('creer_membre', { ...ok, p_prenom: 'elodie', p_nom: 'Bernard', p_email: 'autre@mail.fr' }).nom, 'elodie B');        // même prénom : initiale du nom ajoutée
    assert.equal(r('creer_membre', { ...ok, p_nom: 'Bertrand', p_email: 'b3@mail.fr' }).nom, 'Élodie Be');                              // même prénom et même initiale : plus de lettres
    assert.equal(r('creer_membre', { ...ok, p_nom: 'Martin', p_email: 'frere@mail.fr' }).nom, 'Élodie M');                              // même famille, même prénom (homonymes) : toujours distincts
    assert.equal(r('creer_membre', { ...ok, p_nom: 'Martin', p_email: 'frere2@mail.fr' }).nom, 'Élodie Ma');
    assert.equal(pg.admin("select count(distinct lower(email)) from membres where email is not null"), pg.admin("select count(*) from membres where email is not null"));
    assert.equal(r('creer_membre', { ...ok, p_prenom: 'Autre', p_email: 'ELODIE@mail.fr' }).result, 'email_used');
    assert.equal(r('creer_membre', { ...ok, p_prenom: '=cmd|x', p_email: 'c@mail.fr' }).result, 'success'); assert.equal(pg.admin("select admin from membres where nom = 'cmd|x'"), 'f');
    assert.equal(pg.admin("select email from membres where nom = 'Élodie'"), 'elodie@mail.fr');
    assert.ok(pg.admin("select mdp_hash from membres_secrets where nom = 'Élodie'").startsWith('$2'));        // haché, jamais en clair
    assert.equal(r('connexion', { p_id: 'elodie', p_mdp: 'abcdef' }).result, 'success'); assert.equal(r('connexion', { p_id: 'Élodie', p_mdp: 'faux' }).result, 'denied');
    assert.equal(r('connexion', { p_id: 'Élodie', p_mdp: 'abcdef' }).result, 'success');
    assert.equal(r('publier_affiche', { p_nom: 'Élodie', p_mdp: 'abcdef', p_actif: false, p_titre: '', p_soustitre: '', p_jeux: [] }).result, 'denied');   // mot de passe juste mais pas admin
  });
  T('connexion unique : e-mail ou prénom, profil à finaliser, inconnu', () => {
    assert.deepEqual(r('connexion', { p_id: 'ELODIE@mail.fr', p_mdp: 'abcdef' }), { result: 'success', nom: 'Élodie', admin: false });
    assert.equal(r('connexion', { p_id: 'elodie@mail.fr', p_mdp: 'faux' }).result, 'denied'); assert.equal(r('connexion', { p_id: 'nobody@mail.fr', p_mdp: 'abcdef' }).result, 'denied');
    assert.deepEqual(r('connexion', { p_id: 'david', p_mdp: 'secret1' }), { result: 'success', nom: 'David', admin: true });
    const c = r('connexion', { p_id: 'Max', p_mdp: '' }); assert.deepEqual([c.result, c.nom], ['claim', 'Max']);
  });
  T('anciens profils sans mot de passe : « protege » faux, finalisation possible une seule fois', () => {
    const u = () => Object.fromEntries(pg.rpc('catalogue_lire', {}).users.map(x => [x.prenom, x.protege]));
    assert.equal(u().Tom, false); assert.equal(u().David, true); assert.equal(u()['Élodie'], true); assert.ok(!JSON.stringify(pg.rpc('catalogue_lire', {})).includes('@'));
    assert.equal(r('connexion', { p_id: 'Tom', p_mdp: '' }).result, 'claim');
    assert.equal(r('reclamer_membre', { p_prenom: 'Tom', p_nom: 'Durand', p_email: 'elodie@mail.fr', p_mdp: 'abcdef' }).result, 'email_used');
    assert.equal(r('reclamer_membre', { p_prenom: 'Tom', p_nom: 'Durand', p_email: 'tom@mail.fr', p_mdp: 'abcdef' }).result, 'success');
    assert.equal(r('connexion', { p_id: 'Tom', p_mdp: 'abcdef' }).result, 'success');
    assert.equal(r('reclamer_membre', { p_prenom: 'Tom', p_nom: 'X', p_email: 'x@mail.fr', p_mdp: 'zzzzzz' }).result, 'denied');          // déjà protégé : impossible de voler le profil
    assert.equal(r('reclamer_membre', { p_prenom: 'Inconnu', p_nom: 'X', p_email: 'y@mail.fr', p_mdp: 'zzzzzz' }).result, 'error');
  });
  T('admin : connexion, mauvais mot de passe, non-admin', () => {
    assert.equal(r('connexion', { p_id: 'David', p_mdp: 'secret1' }).result, 'success');
    assert.equal(r('connexion', { p_id: 'David', p_mdp: 'faux' }).result, 'denied');
    assert.equal(r('connexion', { p_id: 'Tom', p_mdp: 'secret1' }).result, 'denied');
  });
  T('notes et souhaits', () => {
    assert.equal(r('noter', { p_membre: 'lea', p_jeu: 'catane', p_score: 5 }).result, 'success'); assert.equal(r('noter', { p_membre: 'Léa', p_jeu: 'catane', p_score: 3 }).result, 'success');
    assert.equal(r('noter', { p_membre: 'Inconnu', p_jeu: 'catane', p_score: 3 }).result, 'unknown_user'); assert.equal(r('noter', { p_membre: 'Léa', p_jeu: 'catane', p_score: 9 }).result, 'error');
    assert.deepEqual(pg.rpc('catalogue_lire', {}).notes, [{ username: 'Léa', gameTitle: 'Catane', score: 3 }]);
    r('noter', { p_membre: 'Léa', p_jeu: 'catane', p_score: 0 }); assert.deepEqual(pg.rpc('catalogue_lire', {}).notes, []);
    r('souhaiter', { p_membre: 'Tom', p_jeu: 'dixit', p_actif: true }); assert.equal(pg.rpc('catalogue_lire', {}).souhaits.length, 1);
    r('souhaiter', { p_membre: 'Tom', p_jeu: 'dixit', p_actif: false }); assert.equal(pg.rpc('catalogue_lire', {}).souhaits.length, 0);
  });
  T('bandeau : réservé aux admins, 4 jeux maximum', () => {
    const base = { p_nom: 'David', p_mdp: 'secret1', p_actif: true, p_titre: 'Jeux du jour', p_soustitre: 'Vendredi', p_jeux: [{ title: 'Catane', msg: 'Top' }, { title: 'A' }, { title: 'B' }, { title: 'C' }, { title: 'D' }] };
    assert.equal(r('publier_affiche', { ...base, p_mdp: 'non' }).result, 'denied');
    assert.equal(r('publier_affiche', { ...base, p_jeux: [] }).result, 'empty');
    assert.equal(r('publier_affiche', base).result, 'success');
    const a = pg.rpc('catalogue_lire', {}).affiche; assert.equal(a.actif, true); assert.equal(a.jeux.length, 4); assert.equal(a.jeux[0].msg, 'Top');
  });

  let s1, old;
  const adm = { p_nom: 'David', p_mdp: 'secret1' };
  const mk = (j, cap, titre) => r('club_creer_session', { ...adm, p_jour: j, p_titre: titre, p_type: 'Soirée classique', p_lieu: 'MJC', p_debut: '19h', p_fin: '22h', p_capacite: cap, p_note: '' });
  T('sessions : création réservée aux admins, date contrôlée, soirées passées masquées mais conservées', () => {
    assert.equal(r('club_creer_session', { ...adm, p_mdp: 'non', p_jour: jour(7), p_titre: 'X' }).result, 'denied');
    assert.equal(mk('demain', 3, 'X').result, 'error'); assert.equal(mk('2026-13-45', 3, 'X').result, 'error');
    s1 = mk(jour(7), 2, 'Vendredi').id; old = mk(jour(-10), 10, 'Ancienne').id;
    const c = r('club_lire', {}); assert.equal(c.sessions.length, 1); assert.deepEqual([c.sessions[0].title, c.sessions[0].h1, c.sessions[0].cap], ['Vendredi', '19h', 2]);
    assert.equal(pg.admin("select count(*) from sessions where titre = 'Ancienne'"), '1');
  });
  T('modifier une session', () => {
    assert.equal(r('club_modifier_session', { ...adm, p_id: s1, p_jour: jour(8), p_titre: 'Vendredi 2', p_type: 'JDR', p_lieu: 'MJC', p_debut: '20h', p_fin: '23h', p_capacite: 3, p_note: 'n' }).result, 'success');
    const s = r('club_lire', {}).sessions[0]; assert.deepEqual([s.title, s.h1, s.cap], ['Vendredi 2', '20h', 3]);
    r('club_modifier_session', { ...adm, p_id: s1, p_jour: jour(7), p_titre: 'Vendredi', p_type: 'Soirée classique', p_lieu: 'MJC', p_debut: '19h', p_fin: '22h', p_capacite: 2, p_note: '' });
  });
  const att = (u, st) => r('club_inscription', { p_membre: u, p_session: s1, p_statut: st }).result;
  T('inscription : capacité, inconnus, idempotence, accents', () => {
    assert.equal(att('Inconnu', 'in'), 'unknown_user'); assert.equal(att('lea', 'in'), 'success'); assert.equal(att('Léa', 'in'), 'success'); assert.equal(att('Tom', 'in'), 'success');
    assert.equal(att('Zoé', 'in'), 'full'); assert.deepEqual(r('club_lire', {}).sessions[0].attendees, ['Léa', 'Tom']);
    assert.equal(att('Zoé', 'maybe'), 'success'); assert.deepEqual(r('club_lire', {}).sessions[0].maybe, ['Zoé']); assert.equal(att('Zoé', 'peut-etre'), 'error');
  });
  let tid;
  T('table : créateur inscrit, places, attente, promotion automatique', () => {
    const c = r('club_creer_table', { p_membre: 'Léa', p_session: s1, p_jeu_cle: 'catane', p_jeu_titre: 'Catane', p_heure: '19h15', p_places: 2, p_mode: 'explain', p_boite: true, p_note: 'Débutants' });
    tid = c.id; let t = r('club_lire', {}).tables[0]; assert.deepEqual([t.players, t.total, t.box, t.heure, t.sid], [['Léa'], 2, true, '19h15', s1]);
    assert.equal(r('club_rejoindre_table', { p_membre: 'Tom', p_table: tid }).result, 'success'); assert.equal(r('club_rejoindre_table', { p_membre: 'Zoé', p_table: tid }).result, 'full');
    assert.equal(r('club_attente_table', { p_membre: 'Zoé', p_table: tid }).result, 'success'); assert.deepEqual(r('club_lire', {}).tables[0].wait, ['Zoé']);
    assert.equal(r('club_attente_table', { p_membre: 'Tom', p_table: tid }).result, 'error');
    r('club_quitter_table', { p_membre: 'Léa', p_table: tid }); t = r('club_lire', {}).tables[0]; assert.deepEqual([t.players, t.wait], [['Tom', 'Zoé'], []]);
  });
  T('se désinscrire de la soirée libère les tables', () => {
    assert.equal(att('Tom', 'out'), 'success'); const c = r('club_lire', {});
    assert.ok(!c.tables[0].players.includes('Tom')); assert.ok(!c.sessions[0].attendees.includes('Tom'));
  });
  T('expliqueurs : activer puis retirer', () => {
    r('club_expliqueur', { p_membre: 'Léa', p_jeu: 'Catane' }); assert.deepEqual(r('club_lire', {}).explainers, { catane: ['Léa'] });
    r('club_expliqueur', { p_membre: 'Léa', p_jeu: 'catane' }); assert.deepEqual(r('club_lire', {}).explainers, {});
  });
  T('signalements : nettoyés, traités par les admins seulement, conservés', () => {
    r('club_signaler', { p_membre: 'Tom', p_jeu_cle: 'dixit', p_jeu_titre: 'Dixit', p_texte: '=HYPERLINK("x") carte manquante' });
    const rep = r('club_lire', {}).reports[0]; assert.ok(!rep.txt.startsWith('=')); assert.equal(rep.who, 'Tom');
    assert.equal(r('club_traiter_signalement', { p_nom: 'Tom', p_mdp: 'x', p_id: rep.id }).result, 'denied');
    assert.equal(r('club_traiter_signalement', { ...adm, p_id: rep.id }).result, 'success');
    assert.equal(r('club_lire', {}).reports.length, 0); assert.equal(pg.admin('select count(*) from signalements'), '1');
  });
  T('supprimer une session : tables et inscriptions nettoyées', () => {
    assert.equal(r('club_supprimer_session', { p_nom: 'Tom', p_mdp: 'x', p_id: s1 }).result, 'denied');
    assert.equal(r('club_supprimer_session', { ...adm, p_id: s1 }).result, 'success');
    assert.equal(r('club_lire', {}).sessions.length, 0);
    for (const t of ['tables_jeu', 'joueurs_table']) assert.equal(pg.admin(`select count(*) from ${t}`), '0', t);
    assert.equal(pg.admin(`select count(*) from inscriptions where session_id = ${s1}`), '0');
  });
  T('jeux : ajout, modification (renommage), photo, suppression — admins seulement', () => {
    const g = { titre: 'Carcassonne', quantite: '2', proprietaire: 'Asso', duree: '🎲 30–60 min', joueurs: '2–5', niveau: '🌱 Débutant', categories: [],
      description: 'Pose des tuiles.', image: 'https://exemple.fr/c.jpg', video: 'pas une url', pdf: '', memo: 'a;b' };
    const adm = { p_nom: 'David', p_mdp: 'secret1' };
    assert.equal(r('jeu_enregistrer', { p_nom: 'Tom', p_mdp: 'x', p_cle: null, p_jeu: g }).result, 'denied');
    const cat = (type, libelle, emoji = '') => r('categorie_enregistrer', { ...adm, p_id: null, p_type: type, p_libelle: libelle, p_emoji: emoji }).id;
    const [amb1, amb2, fmt1, fmt2] = [cat('ambiance', 'Stratégie', '🧠'), cat('ambiance', 'Fun', '😂'), cat('format', 'Cartes', '🃏'), cat('format', 'Dés', '🎲')];
    assert.equal(cat('ambiance', 'stratégie'), amb1);                                                           // pas de doublon, même sans accent ni majuscule
    assert.equal(r('categorie_enregistrer', { p_nom: 'Tom', p_mdp: 'x', p_id: null, p_type: 'mode', p_libelle: 'Z', p_emoji: '' }).result, 'denied');
    g.categories = [amb1, amb2, fmt1, fmt2, 999999];                                                            // un identifiant inexistant est ignoré
    const c = r('jeu_enregistrer', { ...adm, p_cle: null, p_jeu: g }); assert.deepEqual([c.result, c.cle], ['success', 'carcassonne']);
    assert.equal(r('jeu_enregistrer', { ...adm, p_cle: null, p_jeu: g }).result, 'exists');
    const row = () => pg.rpc('catalogue_lire', {}).jeux.find(j => j.JEU.startsWith('Carc'));
    assert.deepEqual([row().AMBIANCE, row().FORMAT, row().MODE, row().CATEGORIES.length], ['😂 Fun / 🧠 Stratégie', '🃏 Cartes / 🎲 Dés', undefined, 4]);
    assert.equal(pg.rpc('catalogue_lire', {}).categories.find(x => x.id === amb1).nb, 1);
    assert.deepEqual([row().DESCRIPTION, row().IMAGE, row().VIDEO, row().QUANTITE, row().MEMO], ['Pose des tuiles.', 'https://exemple.fr/c.jpg', '', '2', 'a;b']);
    r('noter', { p_membre: 'Léa', p_jeu: 'carcassonne', p_score: 4 }); r('club_expliqueur', { p_membre: 'Léa', p_jeu: 'carcassonne' });
    assert.equal(r('jeu_enregistrer', { ...adm, p_cle: 'carcassonne', p_jeu: { ...g, titre: 'Carcassonne Big Box', description: 'Modifié', categories: [amb1] } }).cle, 'carcassonne big box');
    assert.equal(row().AMBIANCE, '🧠 Stratégie'); assert.equal(row().FORMAT, undefined);                        // la sélection remplace les anciennes catégories
    assert.equal(row().DESCRIPTION, 'Modifié'); assert.ok(pg.rpc('catalogue_lire', {}).notes.some(n => n.gameTitle === 'Carcassonne Big Box'));          // la note a suivi le renommage
    assert.ok(r('club_lire', {}).explainers['carcassonne big box']);
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    assert.equal(r('jeu_image', { p_nom: 'Tom', p_mdp: 'x', p_cle: 'carcassonne big box', p_data: png }).result, 'denied');
    assert.equal(r('jeu_image', { ...adm, p_cle: 'carcassonne big box', p_data: 'javascript:alert(1)' }).result, 'error');
    assert.equal(r('jeu_image', { ...adm, p_cle: 'carcassonne big box', p_data: png }).result, 'success'); assert.equal(r('images_lire', {})['carcassonne big box'], png);
    assert.equal(r('categorie_enregistrer', { ...adm, p_id: amb1, p_type: null, p_libelle: 'Réflexion', p_emoji: '🧩' }).result, 'success');     // renommer une catégorie la renomme partout
    assert.equal(row().AMBIANCE, '🧩 Réflexion');
    assert.equal(r('categorie_enregistrer', { ...adm, p_id: amb1, p_type: null, p_libelle: 'fun', p_emoji: '' }).result, 'exists');
    assert.equal(r('categorie_supprimer', { p_nom: 'Tom', p_mdp: 'x', p_id: amb1 }).result, 'denied'); assert.equal(r('categorie_supprimer', { ...adm, p_id: amb1 }).result, 'success'); assert.equal(row().AMBIANCE, undefined);
    assert.equal(r('jeu_supprimer', { p_nom: 'Tom', p_mdp: 'x', p_cle: 'carcassonne big box' }).result, 'denied');
    assert.equal(r('jeu_supprimer', { ...adm, p_cle: 'carcassonne big box' }).result, 'success'); assert.equal(pg.admin("select count(*) from jeux_images"), '0');
  });
  T('import depuis l\'ancien Sheet : complète sans écraser, ignore les notes invalides', () => {
    const adm = { p_nom: 'David', p_mdp: 'secret1' };
    const res = r('importer_sheet', { ...adm, p_jeux: [{ titre: 'Catane', description: 'Colonise', image: 'https://x.fr/c.png', joueurs: '9', ambiance: '😂 Fun / 🧠 Stratégie', mode: '⚔️ Compétitif', format: '🎲 Dés / 🃏 Cartes' }, { titre: 'Nouveau', duree: '15 min' }, { titre: '' }],
      p_membres: ['Zoé', 'Nouvelle'], p_notes: [{ username: 'Zoe', gameTitle: 'Catane', score: 5 }, { username: 'Zoe', gameTitle: 'Inconnu', score: 5 }, { username: 'Zoe', gameTitle: 'Nouveau', score: 9 }], p_souhaits: [{ username: 'Max', gameTitle: 'Nouveau' }] });
    assert.deepEqual([res.result, res.jeux, res.membres, res.notes, res.souhaits], ['success', 2, 1, 1, 1]);
    const c = pg.rpc('catalogue_lire', {}).jeux.find(j => j.JEU === 'Catane'); assert.deepEqual([c.DESCRIPTION, c.JOUEURS], ['Colonise', '3–4']);   // description ajoutée, joueurs existants conservés
    assert.deepEqual([c.AMBIANCE, c.MODE, c.FORMAT], ['😂 Fun / 🧠 Stratégie', '⚔️ Compétitif', '🃏 Cartes / 🎲 Dés']);          // catégories créées une fois chacune et reliées au jeu
    assert.equal(pg.rpc('catalogue_lire', {}).categories.filter(x => x.libelle === 'Fun').length, 1);
    assert.equal(r('importer_sheet', { p_nom: 'Tom', p_mdp: 'x', p_jeux: [], p_membres: [], p_notes: [], p_souhaits: [] }).result, 'denied');
  });
  T('membres : liste complète et suppression réservées aux admins, pas d\'auto-suppression', () => {
    const adm = { p_nom: 'David', p_mdp: 'secret1' };
    assert.equal(r('membres_lire', { p_nom: 'Tom', p_mdp: 'abcdef' }).result, 'denied');
    const l = r('membres_lire', adm); assert.equal(l.result, 'success'); assert.ok(l.membres.some(m => m.nom === 'Élodie' && m.email === 'elodie@mail.fr' && m.famille === 'Martin'));
    assert.equal(r('membre_supprimer', { p_nom: 'Tom', p_mdp: 'abcdef', p_cible: 'Zoé' }).result, 'denied');
    assert.equal(r('membre_supprimer', { ...adm, p_cible: 'David' }).result, 'self'); assert.equal(r('membre_supprimer', { ...adm, p_cible: 'Inconnu' }).result, 'error');
    r('noter', { p_membre: 'Zoé', p_jeu: 'dixit', p_score: 4 });
    assert.equal(r('membre_supprimer', { ...adm, p_cible: 'zoe' }).result, 'success');
    assert.equal(pg.admin("select count(*) from membres where nom = 'Zoé'"), '0'); assert.equal(pg.admin("select count(*) from notes where membre = 'Zoé'"), '0');
  });
  T('admins : ajouter un profil, nommer / retirer un admin, garde-fous', () => {
    const adm = { p_nom: 'David', p_mdp: 'secret1' }, nu = { p_prenom: 'Camille', p_famille: 'Roux', p_email: 'camille@mail.fr', p_admin: false };
    assert.equal(r('membre_ajouter', { p_nom: 'Tom', p_mdp: 'abcdef', ...nu }).result, 'denied');
    assert.equal(r('membre_ajouter', { ...adm, ...nu, p_email: 'pas-un-mail' }).result, 'invalid_email'); assert.equal(r('membre_ajouter', { ...adm, ...nu, p_famille: '' }).result, 'error');
    assert.deepEqual([r('membre_ajouter', { ...adm, ...nu }).result, r('membre_ajouter', { ...adm, ...nu }).result], ['success', 'email_used']);
    assert.equal(r('membre_ajouter', { ...adm, ...nu, p_email: 'c2@mail.fr', p_famille: 'Roussel' }).nom, 'Camille R');                       // homonyme : nom affiché distinct
    assert.equal(r('connexion', { p_id: 'camille@mail.fr', p_mdp: '' }).result, 'claim');                                                     // sans mot de passe : il le choisira lui-même
    assert.equal(r('reclamer_membre', { p_prenom: 'Camille', p_nom: 'Roux', p_email: 'camille@mail.fr', p_mdp: 'camille1' }).result, 'success');
    assert.equal(r('membre_droits', { p_nom: 'Tom', p_mdp: 'abcdef', p_cible: 'Camille', p_admin: true }).result, 'denied');
    assert.equal(r('membre_droits', { ...adm, p_cible: 'David', p_admin: false }).result, 'self'); assert.equal(r('membre_droits', { ...adm, p_cible: 'Inconnu', p_admin: true }).result, 'error');
    assert.equal(r('membre_droits', { ...adm, p_cible: 'Camille', p_admin: true }).result, 'success');
    assert.deepEqual(r('connexion', { p_id: 'camille@mail.fr', p_mdp: 'camille1' }), { result: 'success', nom: 'Camille', admin: true });
    assert.equal(r('club_supprimer_session', { p_nom: 'Camille', p_mdp: 'camille1', p_id: 0 }).result, 'success');                                // la nouvelle admin a bien les droits
    assert.equal(r('membre_droits', { ...adm, p_cible: 'Camille', p_admin: false }).result, 'success');
    assert.equal(r('club_supprimer_session', { p_nom: 'Camille', p_mdp: 'camille1', p_id: 0 }).result, 'denied');
  });
  T('mot de passe : changement, trop court, verrouillage après 5 échecs', () => {
    assert.equal(r('changer_mdp', { p_nom: 'David', p_ancien: 'faux', p_nouveau: 'nouveau1' }).result, 'denied');
    assert.equal(r('changer_mdp', { p_nom: 'David', p_ancien: 'secret1', p_nouveau: 'abc' }).result, 'tooshort');
    assert.equal(r('changer_mdp', { p_nom: 'David', p_ancien: 'secret1', p_nouveau: 'nouveau1' }).result, 'success');
    assert.equal(r('connexion', { p_id: 'David', p_mdp: 'secret1' }).result, 'denied');          // 1er échec
    for (let i = 0; i < 4; i++) r('connexion', { p_id: 'David', p_mdp: 'faux' });                 // 5e échec : verrou
    assert.equal(r('connexion', { p_id: 'David', p_mdp: 'nouveau1' }).result, 'locked');          // même le bon mot de passe est refusé
    pg.admin("update membres_secrets set verrou_jusqua = now() - interval '1 minute'");
    assert.equal(r('connexion', { p_id: 'David', p_mdp: 'nouveau1' }).result, 'success');
  });
  T('reprise des anciennes colonnes ambiance / mode / format : une catégorie par valeur, sans doublon', () => {
    pg.admin(`alter table jeux add column ambiance text, add column ambiance2 text, add column mode text, add column mode2 text, add column format text, add column format2 text;
      insert into jeux (cle, titre, ambiance, ambiance2, mode, format) values ('mig1', 'Mig1', '🎭 Drame / 😂 Rire', '🕵️ Enquête', '🧑‍🤝‍🧑 Équipes', '🎲 Dés / 🃏 Cartes'), ('mig2', 'Mig2', 'Drame', null, null, '🃏 Cartes');`);
    pg.file('supabase/01_schema.sql'); pg.file('supabase/02_fonctions.sql'); pg.admin('grant execute on function public.test_rpc(text, jsonb) to anon');
    const c = pg.rpc('catalogue_lire', {}), g1 = c.jeux.find(x => x.JEU === 'Mig1'), g2 = c.jeux.find(x => x.JEU === 'Mig2');
    assert.deepEqual([g1.AMBIANCE, g1.MODE, g1.FORMAT], ['🎭 Drame / 🕵️ Enquête / 😂 Rire', '🧑‍🤝‍🧑 Équipes', '🃏 Cartes / 🎲 Dés']);
    assert.deepEqual([g2.AMBIANCE, g2.FORMAT], ['🎭 Drame', '🃏 Cartes']);                                       // « Drame » sans emoji retrouve la catégorie « 🎭 Drame »
    assert.equal(c.categories.filter(x => x.libelle === 'Cartes').length, 1); assert.equal(pg.admin("select count(*) from information_schema.columns where table_name = 'jeux' and column_name in ('ambiance', 'mode', 'format')"), '0');
  });
  T('les scripts SQL peuvent être relancés sur une base déjà remplie sans rien perdre', () => {
    const avant = pg.admin('select (select count(*) from membres) || \'/\' || (select count(*) from jeux)');
    pg.file('supabase/01_schema.sql'); pg.file('supabase/02_fonctions.sql'); pg.admin('grant execute on function public.test_rpc(text, jsonb) to anon');
    assert.equal(pg.admin('select (select count(*) from membres) || \'/\' || (select count(*) from jeux)'), avant);
    assert.equal(r('connexion', { p_id: 'David', p_mdp: 'nouveau1' }).result, 'success');
  });
} finally { pg.stop(); }
