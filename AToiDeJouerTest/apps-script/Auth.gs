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
