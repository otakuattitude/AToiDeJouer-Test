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
