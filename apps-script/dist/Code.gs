// Généré par « npm run build:gs » : ne pas modifier ici, modifier les fichiers de apps-script/.

// ======== Config.gs ========
// Réglages du script. Les secrets (jeton BGG) ne vont JAMAIS ici : Propriétés du script > BGG_TOKEN.
// ⚠ À REMPLIR UNE FOIS par projet : prod et test ont chacun leur Sheet. Ne jamais recopier l'identifiant de l'autre environnement.
// L'identifiant est dans l'adresse du Sheet : docs.google.com/spreadsheets/d/<IDENTIFIANT>/edit
var SPREADSHEET_ID = "REMPLACER_PAR_L_ID_DU_SHEET";
var PEPPER = "atoidejouer-v1";                       // sel pour le hachage des mots de passe (ne pas changer : les mots de passe existants deviendraient invalides)
var SHEETS = { jeux: "jeux", users: "users", notes: "Notes", souhaits: "Souhaits" };
var TZ = "Europe/Paris";                              // fuseau pour savoir si une soirée est passée

// ======== Utils.gs ========
// Fonctions utilitaires partagées par tous les fichiers du script.
function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function norm(s) { return String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); }
function clean(s, max) { return String(s == null ? "" : s).replace(/^[=+\-@\s]+/, "").trim().substring(0, max || 100); } // anti-formules
function isTrue(v) { return v === true || ["true", "vrai", "1", "oui", "yes"].indexOf(norm(v)) > -1; }
function book() {
  if (SPREADSHEET_ID.indexOf("REMPLACER") === 0) throw new Error("Config.gs : renseigne SPREADSHEET_ID (identifiant du Google Sheet de cet environnement).");
  return SpreadsheetApp.openById(SPREADSHEET_ID);
}

// Lit l'onglet « jeux » : la ligne d'en-tête est celle qui contient « 🎲 JEU ».
function readTable(rows) {
  var h = 0;
  for (var r = 0; r < rows.length; r++) { if (JSON.stringify(rows[r]).indexOf("🎲 JEU") > -1) { h = r; break; } }
  var headers = rows[h], data = [];
  for (var i = h + 1; i < rows.length; i++) {
    var obj = {}, empty = true;
    for (var j = 0; j < headers.length; j++) {
      var name = String(headers[j]).trim();
      if (name !== "" && rows[i][j] !== "") { empty = false; obj[name] = rows[i][j]; }
    }
    if (!empty) data.push(obj);
  }
  return data;
}

// ======== Auth.gs ========
// Profils et mots de passe. Le navigateur ne reçoit JAMAIS un mot de passe, seulement « oui / non ».
function hash(name, pw) {
  var d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, PEPPER + norm(name) + ":" + pw, Utilities.Charset.UTF_8);
  return d.map(function (b) { return ("0" + (b < 0 ? b + 256 : b).toString(16)).slice(-2); }).join("");
}
function findUser(sheet, name) {
  var rows = sheet.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (norm(rows[i][0]) === norm(name)) return { row: i + 1, admin: isTrue(rows[i][1]), stored: String(rows[i][2] || "") };
  }
  return null;
}
// Vérifie le mot de passe côté serveur. Un ancien mot de passe en clair est converti en hash à la première connexion.
// À FAIRE (voir docs/ROADMAP.md) : blocage après 5 essais ratés (CacheService).
function checkPassword(sheet, u, name, pw) {
  if (!u || !u.admin || !u.stored || !pw) { Utilities.sleep(500); return false; }
  var ok = false;
  if (/^[0-9a-f]{64}$/.test(u.stored)) ok = (u.stored === hash(name, pw));
  else if (u.stored === pw) { sheet.getRange(u.row, 3).setValue(hash(name, pw)); ok = true; }
  if (!ok) Utilities.sleep(500);
  return ok;
}

function actionCreateUser_(d, ctx) {                    // toujours un membre simple, jamais admin
  var name = clean(d.prenom, 30);
  if (!name) return { result: "error" };
  if (findUser(ctx.users, name)) return { result: "exists" };
  ctx.users.appendRow([name, false, ""]);
  return { result: "success" };
}
function actionLogin_(d, ctx) {
  return { result: checkPassword(ctx.users, findUser(ctx.users, d.prenom), d.prenom, d.password) ? "success" : "denied" };
}
function actionUpdatePassword_(d, ctx) {
  var u = findUser(ctx.users, d.username);
  if (!checkPassword(ctx.users, u, d.username, d.oldPassword)) return { result: "denied" };
  if (String(d.newPassword || "").length < 6) return { result: "tooshort" };
  ctx.users.getRange(u.row, 3).setValue(hash(d.username, String(d.newPassword)));
  return { result: "success" };
}
// Garde-fou à appeler au début de toute action réservée aux admins.
function requireAdmin_(d, ctx) {
  return checkPassword(ctx.users, findUser(ctx.users, d.username), d.username, d.password);
}

// ======== Notes.gs ========
// Notes (1 à 5 étoiles) et souhaits : une ligne par (membre, jeu).
function actionRate_(d, ctx) {
  if (!findUser(ctx.users, d.username)) return { result: "unknown_user" };
  var title = clean(d.gameTitle, 120), score = Math.round(Number(d.score));
  if (!title || isNaN(score) || score < 0 || score > 5) return { result: "error" };
  var sh = ctx.ss.getSheetByName("Notes");
  if (!sh) { sh = ctx.ss.insertSheet("Notes"); sh.appendRow(["timestamp", "username", "gameTitle", "ambiance", "score"]); }
  var rows = sh.getDataRange().getValues(), found = 0;
  for (var i = 1; i < rows.length; i++) {
    if (norm(rows[i][1]) === norm(d.username) && norm(rows[i][2]) === norm(title)) { found = i + 1; break; }
  }
  if (score === 0) { if (found) sh.deleteRow(found); }
  else if (found) sh.getRange(found, 1, 1, 5).setValues([[new Date(), d.username, title, clean(d.ambiance, 60), score]]);
  else sh.appendRow([new Date(), d.username, title, clean(d.ambiance, 60), score]);
  return { result: "success" };
}
function actionWish_(d, ctx) {
  if (!findUser(ctx.users, d.username)) return { result: "unknown_user" };
  var wt = clean(d.gameTitle, 120);
  if (!wt) return { result: "error" };
  var ws = ctx.ss.getSheetByName("Souhaits");
  if (!ws) { ws = ctx.ss.insertSheet("Souhaits"); ws.appendRow(["timestamp", "username", "gameTitle"]); }
  var wr = ws.getDataRange().getValues(), wf = 0;
  for (var k = 1; k < wr.length; k++) {
    if (norm(wr[k][1]) === norm(d.username) && norm(wr[k][2]) === norm(wt)) { wf = k + 1; break; }
  }
  if (d.on && !wf) ws.appendRow([new Date(), d.username, wt]);
  if (!d.on && wf) ws.deleteRow(wf);
  return { result: "success" };
}

// ======== Affiche.gs ========
// Bandeau « Les jeux du jour » : stocké dans l'onglet « Affiche » (créé automatiquement), lisible par tous.
function afficheRead() {
  var o = { actif: false, titre: "Les jeux du jour !", soustitre: "", jeux: [] };
  var sh = book().getSheetByName("Affiche");
  if (!sh) return o;
  sh.getDataRange().getValues().forEach(function (r) {
    var k = norm(r[0]), v = r[1];
    if (k === "actif") o.actif = isTrue(v);
    else if (k === "titre") o.titre = String(v);
    else if (k === "soustitre") o.soustitre = String(v);
    else if (k === "jeux") { try { o.jeux = JSON.parse(String(v)) || []; } catch (x) { o.jeux = []; } }
  });
  return o;
}
function afficheWrite(o) {
  var ss = book(), sh = ss.getSheetByName("Affiche") || ss.insertSheet("Affiche");
  sh.clear();
  sh.getRange(1, 1, 5, 2).setValues([["cle", "valeur"], ["actif", o.actif ? "oui" : "non"], ["titre", o.titre], ["soustitre", o.soustitre], ["jeux", JSON.stringify(o.jeux)]]);
  sh.getRange(1, 1, 1, 2).setFontWeight("bold");
}
function actionSetAffiche_(d, ctx) {                    // réservé aux admins
  if (!requireAdmin_(d, ctx)) return { result: "denied" };
  var jeux = (Array.isArray(d.jeux) ? d.jeux : []).slice(0, 4).map(function (j) {
    return { title: clean(j && j.title, 120), msg: clean(j && j.msg, 80) };
  }).filter(function (j) { return j.title; });
  var actif = d.actif === true;
  if (actif && !jeux.length) return { result: "empty" };
  afficheWrite({ actif: actif, titre: clean(d.titre, 60) || "Les jeux du jour !", soustitre: clean(d.soustitre, 60), jeux: jeux });
  return { result: "success" };
}

// ======== Club.gs ========
// Vie du club : sessions, inscriptions, tables, expliqueurs, signalements.
// Les onglets sont créés automatiquement au premier usage. Les soirées passées restent dans le Sheet (statistiques) mais ne sont plus servies au site.
var CLUB = {
  sessions:     { name: "Sessions",      head: ["id", "date", "titre", "type", "lieu", "debut", "fin", "capacite", "note"], text: ["B", "F", "G"] },
  inscriptions: { name: "Inscriptions",  head: ["session", "membre", "statut", "horodatage"], text: [] },
  tables:       { name: "Tables",        head: ["id", "session", "jeuCle", "jeuTitre", "heure", "places", "auteur", "mode", "boite", "note"], text: ["E"] },
  joueurs:      { name: "TablesJoueurs", head: ["table", "membre", "rang", "horodatage"], text: [] },
  expliqueurs:  { name: "Expliqueurs",   head: ["jeuCle", "membre"], text: [] },
  signalements: { name: "Signalements",  head: ["id", "jeuCle", "jeuTitre", "membre", "texte", "date", "statut"], text: [] }
};

/* ---------- Accès aux onglets ---------- */
function clubSheet_(key) {
  var def = CLUB[key], ss = book(), sh = ss.getSheetByName(def.name);
  if (!sh) {
    sh = ss.insertSheet(def.name);
    sh.getRange(1, 1, 1, def.head.length).setValues([def.head]);
    sh.getRange(1, 1, 1, def.head.length).setFontWeight("bold");
    def.text.forEach(function (c) { sh.getRange(c + ":" + c).setNumberFormat("@"); });   // dates et heures restent du texte
    sh.getRange(1, 1, 1, def.head.length).setValues([def.head]);
  }
  return sh;
}
// Lignes de données avec leur numéro de ligne dans l'onglet : [{ n: 2, v: [...] }, ...]
function clubRows_(key) {
  var all = clubSheet_(key).getDataRange().getValues(), out = [];
  for (var i = 1; i < all.length; i++) if (String(all[i][0]).trim() !== "") out.push({ n: i + 1, v: all[i] });
  return out;
}
function clubDelete_(key, test) {
  var sh = clubSheet_(key), rows = clubRows_(key);
  for (var i = rows.length - 1; i >= 0; i--) if (test(rows[i].v)) sh.deleteRow(rows[i].n);
}
function clubNextId_(key) {
  var max = 0;
  clubRows_(key).forEach(function (r) { max = Math.max(max, Number(r.v[0]) || 0); });
  return max + 1;
}
function clubDay_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, "yyyy-MM-dd");
  return String(v == null ? "" : v).trim().slice(0, 10);
}
function clubToday_() { return Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd"); }
// Nom du membre tel qu'écrit dans l'onglet users ("" si inconnu) : les écritures utilisent toujours cette graphie.
function clubMember_(ctx, name) {
  var rows = ctx.users.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) if (norm(rows[i][0]) === norm(name) && String(rows[i][0]).trim()) return String(rows[i][0]).trim();
  return "";
}
function clubSession_(sid) {
  var f = clubRows_("sessions").filter(function (r) { return Number(r.v[0]) === Number(sid); });
  return f.length ? f[0] : null;
}
function clubTable_(tid) {
  var f = clubRows_("tables").filter(function (r) { return Number(r.v[0]) === Number(tid); });
  return f.length ? f[0] : null;
}

/* ---------- Lecture : tout ce que le site affiche, en une seule requête ---------- */
function clubRead() {
  var today = clubToday_(), sessions = {}, list = [], tables = {}, tlist = [], explainers = {}, reports = [];
  clubRows_("sessions").forEach(function (r) {
    var v = r.v, day = clubDay_(v[1]);
    if (day < today) return;                                   // soirée passée : conservée dans le Sheet, plus affichée
    var s = { id: Number(v[0]), date: day, title: String(v[2]), type: String(v[3]), lieu: String(v[4]), h1: String(v[5]), h2: String(v[6]),
      cap: Number(v[7]) || 24, note: String(v[8] || ""), attendees: [], maybe: [] };
    sessions[s.id] = s; list.push(s);
  });
  clubRows_("inscriptions").forEach(function (r) {
    var s = sessions[Number(r.v[0])];
    if (s) (String(r.v[2]) === "in" ? s.attendees : s.maybe).push(String(r.v[1]));
  });
  clubRows_("tables").forEach(function (r) {
    var v = r.v;
    if (!sessions[Number(v[1])]) return;
    var t = { id: Number(v[0]), sid: Number(v[1]), gameKey: String(v[2]), gameTitle: String(v[3]), heure: String(v[4]), total: Number(v[5]) || 4,
      who: String(v[6]), mode: String(v[7]) === "discover" ? "discover" : "explain", box: isTrue(v[8]), note: String(v[9] || ""), players: [], wait: [] };
    tables[t.id] = t; tlist.push(t);
  });
  clubRows_("joueurs").forEach(function (r) {
    var t = tables[Number(r.v[0])];
    if (t) (String(r.v[2]) === "attente" ? t.wait : t.players).push(String(r.v[1]));
  });
  clubRows_("expliqueurs").forEach(function (r) { (explainers[String(r.v[0])] = explainers[String(r.v[0])] || []).push(String(r.v[1])); });
  clubRows_("signalements").forEach(function (r) {
    if (String(r.v[6]) !== "traité") reports.push({ id: Number(r.v[0]), gameKey: String(r.v[1]), gameTitle: String(r.v[2]), who: String(r.v[3]), txt: String(r.v[4]) });
  });
  return { sessions: list, tables: tlist, explainers: explainers, reports: reports };
}

/* ---------- Règles de places ---------- */
function clubCount_(sid, status) {
  return clubRows_("inscriptions").filter(function (r) { return Number(r.v[0]) === Number(sid) && String(r.v[2]) === status; }).length;
}
function clubIsIn_(sid, me) {
  return clubRows_("inscriptions").some(function (r) { return Number(r.v[0]) === Number(sid) && norm(r.v[1]) === norm(me) && String(r.v[2]) === "in"; });
}
// Inscrit le membre à la soirée s'il reste de la place (utilisé quand il rejoint une table).
function clubEnsureAttendee_(sid, me) {
  if (clubIsIn_(sid, me)) return;
  var s = clubSession_(sid);
  if (!s || clubCount_(sid, "in") >= (Number(s.v[7]) || 24)) return;
  clubDelete_("inscriptions", function (v) { return Number(v[0]) === Number(sid) && norm(v[1]) === norm(me); });
  clubSheet_("inscriptions").appendRow([Number(sid), me, "in", new Date()]);
}
// Quand une place se libère, la première personne en attente la prend.
function clubPromote_(tid) {
  var t = clubTable_(tid);
  if (!t) return;
  var total = Number(t.v[5]) || 4, sid = Number(t.v[1]), sh = clubSheet_("joueurs");
  var rows = clubRows_("joueurs").filter(function (r) { return Number(r.v[0]) === Number(tid); });
  var players = rows.filter(function (r) { return String(r.v[2]) !== "attente"; }).length;
  var waiting = rows.filter(function (r) { return String(r.v[2]) === "attente"; });
  for (var i = 0; i < waiting.length && players < total; i++) {
    sh.getRange(waiting[i].n, 3).setValue("joueur"); players++;
    clubEnsureAttendee_(sid, String(waiting[i].v[1]));
  }
}
function clubRemoveFromTable_(tid, me) {
  var wasPlayer = clubRows_("joueurs").some(function (r) { return Number(r.v[0]) === Number(tid) && norm(r.v[1]) === norm(me) && String(r.v[2]) !== "attente"; });
  clubDelete_("joueurs", function (v) { return Number(v[0]) === Number(tid) && norm(v[1]) === norm(me); });
  if (wasPlayer) clubPromote_(tid);
}

/* ---------- Actions membres (le prénom doit exister dans l'onglet users) ---------- */
function actionClubAttend_(d, ctx) {
  var me = clubMember_(ctx, d.username), sid = Number(d.sid), status = String(d.status);
  if (!me) return { result: "unknown_user" };
  if (!clubSession_(sid) || ["in", "out", "maybe"].indexOf(status) < 0) return { result: "error" };
  var already = clubRows_("inscriptions").some(function (r) { return Number(r.v[0]) === sid && norm(r.v[1]) === norm(me) && String(r.v[2]) === status; });
  if (already) return { result: "success" };
  if (status === "in" && clubCount_(sid, "in") >= (Number(clubSession_(sid).v[7]) || 24)) return { result: "full" };
  clubDelete_("inscriptions", function (v) { return Number(v[0]) === sid && norm(v[1]) === norm(me); });
  if (status === "out") {
    clubRows_("tables").filter(function (r) { return Number(r.v[1]) === sid; }).forEach(function (r) { clubRemoveFromTable_(Number(r.v[0]), me); });
  } else clubSheet_("inscriptions").appendRow([sid, me, status, new Date()]);
  return { result: "success" };
}
function actionClubCreateTable_(d, ctx) {
  var me = clubMember_(ctx, d.username), sid = Number(d.sid), title = clean(d.gameTitle, 120);
  if (!me) return { result: "unknown_user" };
  if (!clubSession_(sid) || !title) return { result: "error" };
  var id = clubNextId_("tables"), total = Math.max(2, Math.min(20, Math.round(Number(d.total)) || 4));
  clubSheet_("tables").appendRow([id, sid, norm(d.gameKey || title), title, clean(d.heure, 10), total, me, d.mode === "discover" ? "discover" : "explain", d.box === true ? "oui" : "non", clean(d.note, 120)]);
  clubEnsureAttendee_(sid, me);
  clubSheet_("joueurs").appendRow([id, me, "joueur", new Date()]);
  return { result: "success", id: id };
}
function actionClubJoinTable_(d, ctx) {
  var me = clubMember_(ctx, d.username), t = clubTable_(d.tid);
  if (!me) return { result: "unknown_user" };
  if (!t) return { result: "error" };
  var tid = Number(t.v[0]), rows = clubRows_("joueurs").filter(function (r) { return Number(r.v[0]) === tid; });
  var players = rows.filter(function (r) { return String(r.v[2]) !== "attente"; });
  if (players.some(function (r) { return norm(r.v[1]) === norm(me); })) return { result: "success" };
  if (players.length >= (Number(t.v[5]) || 4)) return { result: "full" };
  clubDelete_("joueurs", function (v) { return Number(v[0]) === tid && norm(v[1]) === norm(me); });   // quitte la liste d'attente
  clubEnsureAttendee_(Number(t.v[1]), me);
  clubSheet_("joueurs").appendRow([tid, me, "joueur", new Date()]);
  return { result: "success" };
}
function actionClubLeaveTable_(d, ctx) {
  var me = clubMember_(ctx, d.username);
  if (!me) return { result: "unknown_user" };
  if (!clubTable_(d.tid)) return { result: "error" };
  clubRemoveFromTable_(Number(d.tid), me);
  return { result: "success" };
}
function actionClubToggleWait_(d, ctx) {
  var me = clubMember_(ctx, d.username), t = clubTable_(d.tid);
  if (!me) return { result: "unknown_user" };
  if (!t) return { result: "error" };
  var tid = Number(t.v[0]), mine = clubRows_("joueurs").filter(function (r) { return Number(r.v[0]) === tid && norm(r.v[1]) === norm(me); });
  if (mine.length && String(mine[0].v[2]) !== "attente") return { result: "error" };      // déjà joueur
  if (mine.length) clubSheet_("joueurs").deleteRow(mine[0].n);
  else clubSheet_("joueurs").appendRow([tid, me, "attente", new Date()]);
  return { result: "success" };
}
function actionClubToggleExplainer_(d, ctx) {
  var me = clubMember_(ctx, d.username), key = norm(d.gameKey);
  if (!me) return { result: "unknown_user" };
  if (!key) return { result: "error" };
  var mine = clubRows_("expliqueurs").filter(function (r) { return String(r.v[0]) === key && norm(r.v[1]) === norm(me); });
  if (mine.length) clubSheet_("expliqueurs").deleteRow(mine[0].n);
  else clubSheet_("expliqueurs").appendRow([key, me]);
  return { result: "success" };
}
function actionClubAddReport_(d, ctx) {
  var me = clubMember_(ctx, d.username), title = clean(d.gameTitle, 120);
  if (!me) return { result: "unknown_user" };
  if (!title) return { result: "error" };
  clubSheet_("signalements").appendRow([clubNextId_("signalements"), norm(d.gameKey || title), title, me, clean(d.txt, 200) || "Pièce manquante ou abîmée.", new Date(), "ouvert"]);
  return { result: "success" };
}

/* ---------- Actions admin (mot de passe vérifié ici) ---------- */
function actionClubCreateSession_(d, ctx) {
  if (!requireAdmin_(d, ctx)) return { result: "denied" };
  var day = String(d.date || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return { result: "error", error: "date" };
  var id = clubNextId_("sessions");
  clubSheet_("sessions").appendRow([id, day, clean(d.title, 80) || "Soirée jeux", clean(d.type, 40), clean(d.lieu, 100), clean(d.h1, 10), clean(d.h2, 10),
    Math.max(2, Math.min(200, Math.round(Number(d.cap)) || 24)), clean(d.note, 200)]);
  return { result: "success", id: id };
}
function actionClubDeleteSession_(d, ctx) {
  if (!requireAdmin_(d, ctx)) return { result: "denied" };
  var sid = Number(d.sid), tids = clubRows_("tables").filter(function (r) { return Number(r.v[1]) === sid; }).map(function (r) { return Number(r.v[0]); });
  clubDelete_("joueurs", function (v) { return tids.indexOf(Number(v[0])) > -1; });
  clubDelete_("tables", function (v) { return Number(v[1]) === sid; });
  clubDelete_("inscriptions", function (v) { return Number(v[0]) === sid; });
  clubDelete_("sessions", function (v) { return Number(v[0]) === sid; });
  return { result: "success" };
}
function actionClubResolveReport_(d, ctx) {          // le signalement reste dans le Sheet (statut « traité ») pour les statistiques
  if (!requireAdmin_(d, ctx)) return { result: "denied" };
  var f = clubRows_("signalements").filter(function (r) { return Number(r.v[0]) === Number(d.id); });
  if (!f.length) return { result: "error" };
  clubSheet_("signalements").getRange(f[0].n, 7).setValue("traité");
  return { result: "success" };
}

// ======== Api.gs ========
// Point d'entrée de l'API web : seulement du routage. La logique est dans les autres fichiers.
// Après toute modification : Déployer > Gérer les déploiements > Modifier > Nouvelle version.

function doGet(e) {
  var k = norm((e.parameter && e.parameter.sheet) || "jeux");
  if (k === "affiche") return out(afficheRead());
  if (k === "club") return out(clubRead());
  var sh = SHEETS[k] ? book().getSheetByName(SHEETS[k]) : null;
  if (!sh) return out([]);
  var rows = sh.getDataRange().getValues();
  // Les mots de passe ne sortent JAMAIS : seulement prénom + statut admin.
  if (k === "users") return out(rows.slice(1).filter(function (r) { return String(r[0]).trim(); })
    .map(function (r) { return { prenom: String(r[0]).trim(), admin: isTrue(r[1]) }; }));
  if (k === "notes") return out(rows.slice(1).filter(function (r) { return r[1] && r[2]; })
    .map(function (r) { return { username: String(r[1]), gameTitle: String(r[2]), score: Number(r[4]) || 0 }; }));
  if (k === "souhaits") return out(rows.slice(1).filter(function (r) { return r[1] && r[2]; })
    .map(function (r) { return { username: String(r[1]), gameTitle: String(r[2]) }; }));
  return out(readTable(rows));
}

// Table des actions : pour ajouter une fonctionnalité, écrire sa fonction action...() puis l'enregistrer ici.
var ACTIONS = {
  createUser: actionCreateUser_,
  login: actionLogin_,
  updatePassword: actionUpdatePassword_,
  rate: actionRate_,
  wish: actionWish_,
  setAffiche: actionSetAffiche_,
  clubAttend: actionClubAttend_,
  clubCreateTable: actionClubCreateTable_,
  clubJoinTable: actionClubJoinTable_,
  clubLeaveTable: actionClubLeaveTable_,
  clubToggleWait: actionClubToggleWait_,
  clubToggleExplainer: actionClubToggleExplainer_,
  clubAddReport: actionClubAddReport_,
  clubCreateSession: actionClubCreateSession_,
  clubDeleteSession: actionClubDeleteSession_,
  clubResolveReport: actionClubResolveReport_
};

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.tryLock(10000);
  try {
    var d = JSON.parse(e.postData.contents), ss = book();
    var handler = ACTIONS[d.action];
    if (!handler) return out({ result: "error", error: "action inconnue" });
    return out(handler(d, { ss: ss, users: ss.getSheetByName("users") }));
  } catch (err) {
    return out({ result: "error", error: String(err) });
  } finally { lock.releaseLock(); }
}
