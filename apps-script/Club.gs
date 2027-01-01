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
