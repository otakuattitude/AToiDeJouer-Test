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
