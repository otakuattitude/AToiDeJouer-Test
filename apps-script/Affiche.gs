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
