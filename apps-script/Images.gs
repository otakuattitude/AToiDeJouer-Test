// Nouveau fichier « Images.gs » à ajouter dans le MÊME projet Apps Script que Code.gs.
// Il cherche chaque jeu sur BoardGameGeek et écrit l'adresse de la vignette dans la colonne IMG (cellules vides uniquement).
// Prérequis : un jeton BGG dans Paramètres du projet > Propriétés du script > BGG_TOKEN.
var BGG = "https://boardgamegeek.com/xmlapi2/";   // sans « www » (sinon le jeton est ignoré)

function onOpen() {                                  // menu dans le Sheet (script lié au classeur uniquement)
  try {
    SpreadsheetApp.getUi().createMenu("🎲 Ludothèque")
      .addItem("Compléter les vignettes manquantes", "remplirImages")
      .addItem("Compléter les descriptions manquantes (brouillon BGG traduit)", "remplirDescriptions")
      .addItem("Activer le remplissage automatique (chaque nuit)", "activerAuto").addToUi();
  } catch (e) {}
}

function head_(s) { return norm(s).toUpperCase().replace(/[^A-Z0-9]/g, ""); }   // « 🎲 JEU » -> « JEU »

function bggFetch_(path) {
  var token = PropertiesService.getScriptProperties().getProperty("BGG_TOKEN");
  if (!token) throw new Error("Jeton BGG absent : Paramètres du projet > Propriétés du script > ajouter BGG_TOKEN.");
  for (var t = 0; t < 3; t++) {
    var r = UrlFetchApp.fetch(BGG + path, { headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true });
    var c = r.getResponseCode();
    if (c === 200) return XmlService.parse(r.getContentText()).getRootElement();
    if (c === 401) throw new Error("BGG refuse le jeton (401) : vérifiez BGG_TOKEN et que l'application est bien approuvée.");
    if (c === 202 || c === 429 || c >= 500) { Utilities.sleep(3000 * (t + 1)); continue; }
    throw new Error("BGG a répondu " + c);
  }
  throw new Error("BGG ne répond pas (limite de débit ?) : relancez dans quelques minutes.");
}

function chercher_(title) {
  var res = bggFetch_("search?type=boardgame&query=" + encodeURIComponent(title)); Utilities.sleep(1100);
  var items = res.getChildren("item");
  if (!items.length) return null;
  var want = norm(title), pick = items[0], exact = false;
  for (var i = 0; i < items.length; i++) {
    if (norm(items[i].getChild("name").getAttribute("value").getValue()) === want) { pick = items[i]; exact = true; break; }
  }
  var id = pick.getAttribute("id").getValue();
  var it = bggFetch_("thing?id=" + id).getChild("item"); Utilities.sleep(1100);
  if (!it) return null;
  var url = String(it.getChildText("thumbnail") || it.getChildText("image") || "").trim();
  return url ? { id: id, url: url, exact: exact, name: pick.getChild("name").getAttribute("value").getValue() } : null;
}

function remplirImages() {
  var t0 = Date.now(), sh = book().getSheetByName("jeux"), rows = sh.getDataRange().getValues(), h = 0;
  for (var r = 0; r < rows.length; r++) { if (JSON.stringify(rows[r]).indexOf("🎲 JEU") > -1) { h = r; break; } }
  var cT = -1, cI = -1;
  rows[h].forEach(function (x, j) { var k = head_(x); if (k === "JEU") cT = j; if (k === "IMG" || k === "IMAGE") cI = j; });
  if (cT < 0 || cI < 0) throw new Error("Colonnes « 🎲 JEU » et « IMG » introuvables dans l'onglet jeux.");
  var done = 0, miss = [];
  for (var i = h + 1; i < rows.length; i++) {
    var title = String(rows[i][cT]).trim();
    if (!title || String(rows[i][cI]).trim()) continue;            // jamais d'écrasement d'une cellule déjà remplie
    if (Date.now() - t0 > 270000) { Logger.log("Temps presque écoulé : relancez pour continuer."); break; }
    var m = chercher_(title);
    if (!m) { miss.push(title); continue; }
    var cell = sh.getRange(i + 1, cI + 1);
    cell.setValue(m.url);
    cell.setNote("BGG : " + m.name + (m.exact ? "" : " (correspondance approximative, à vérifier)") + " — id " + m.id);
    done++;
  }
  Logger.log(done + " vignette(s) ajoutée(s). Sans résultat : " + (miss.join(", ") || "aucun"));
}

function activerAuto() {                                           // relance chaque nuit : les nouveaux jeux ajoutés au Sheet reçoivent leur vignette (3 h) puis leur description (4 h)
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var f = t.getHandlerFunction();
    if (f === "remplirImages" || f === "remplirDescriptions") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("remplirImages").timeBased().everyDays(1).atHour(3).create();
  ScriptApp.newTrigger("remplirDescriptions").timeBased().everyDays(1).atHour(4).create();
}

// ===================== DESCRIPTIONS (brouillon automatique) =====================
// Récupère le résumé du jeu sur BGG, le raccourcit (150 à 300 caractères, coupé en fin de phrase) et le traduit en français.
// Seules les cellules VIDES de la colonne DESCRIPTION sont remplies. Chaque brouillon est surligné en jaune pâle :
// relis-le, corrige-le si besoin, puis enlève la couleur pour dire « validé ». Une description déjà saisie n'est jamais écrasée.
var DESC_MIN = 150, DESC_MAX = 300;
var GLOSSAIRE = {};     // corrections après traduction, ex. : { "ancien mot traduit": "mot voulu" }

function decoderTexte_(t) {                                         // le texte BGG contient des balises et des entités (&#10; &amp; &quot; …)
  var named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…" };
  t = String(t || "").replace(/<[^>]*>/g, " ");
  for (var n = 0; n < 2; n++) {                                     // deux passes : BGG encode parfois deux fois
    t = t.replace(/&#(\d+);/g, function (m, c) { return String.fromCharCode(+c); })
         .replace(/&([a-z]+);/gi, function (m, k) { return named[k.toLowerCase()] !== undefined ? named[k.toLowerCase()] : m; });
    t = t.replace(/<[^>]*>/g, " ");
  }
  return t.replace(/\s+/g, " ").replace(/^Description from the publisher:?\s*/i, "").trim();
}

function resumer_(t, min, max) {                                    // garde les premières phrases jusqu'à atteindre « min » caractères, sans dépasser « max »
  var phrases = t.match(/[^.!?]+[.!?]+(\s+|$)/g) || [t], out = "";
  for (var i = 0; i < phrases.length; i++) {
    var next = out + phrases[i];
    if (next.trim().length > max) { if (!out) out = next; break; }
    out = next;
    if (out.trim().length >= min) break;
  }
  out = out.trim();
  if (out.length > max) {
    out = out.substring(0, max);
    var sp = out.lastIndexOf(" ");
    out = (sp > max / 2 ? out.substring(0, sp) : out) + "…";
  }
  return out;
}

function traduire_(t) {
  var fr = LanguageApp.translate(t, "", "fr");                      // langue source détectée automatiquement
  Object.keys(GLOSSAIRE).forEach(function (k) { fr = fr.split(k).join(GLOSSAIRE[k]); });
  return fr;
}

function trouverId_(title, cell) {                                  // réutilise l'identifiant noté sur la cellule IMG (« id 12345 »), sinon cherche le jeu
  var m = /id (\d+)\s*$/.exec(cell ? String(cell.getNote() || "") : "");
  if (m) return m[1];
  var res = bggFetch_("search?type=boardgame&query=" + encodeURIComponent(title)); Utilities.sleep(1100);
  var items = res.getChildren("item");
  if (!items.length) return null;
  var want = norm(title), pick = items[0];
  for (var i = 0; i < items.length; i++) {
    if (norm(items[i].getChild("name").getAttribute("value").getValue()) === want) { pick = items[i]; break; }
  }
  return pick.getAttribute("id").getValue();
}

function remplirDescriptions() {
  var t0 = Date.now(), sh = book().getSheetByName("jeux"), rows = sh.getDataRange().getValues(), h = 0;
  for (var r = 0; r < rows.length; r++) { if (JSON.stringify(rows[r]).indexOf("🎲 JEU") > -1) { h = r; break; } }
  var cT = -1, cI = -1, cD = -1;
  rows[h].forEach(function (x, j) { var k = head_(x); if (k === "JEU") cT = j; if (k === "IMG" || k === "IMAGE") cI = j; if (k === "DESCRIPTION" || k === "RESUME") cD = j; });
  if (cT < 0 || cD < 0) throw new Error("Colonnes « 🎲 JEU » et « DESCRIPTION » (ou « RESUME ») introuvables dans l'onglet jeux.");
  var done = 0, miss = [];
  for (var i = h + 1; i < rows.length; i++) {
    var title = String(rows[i][cT]).trim();
    if (!title || String(rows[i][cD]).trim()) continue;            // jamais d'écrasement d'une description déjà saisie
    if (Date.now() - t0 > 270000) { Logger.log("Temps presque écoulé : relancez pour continuer."); break; }
    var id = trouverId_(title, cI >= 0 ? sh.getRange(i + 1, cI + 1) : null);
    if (!id) { miss.push(title); continue; }
    var it = bggFetch_("thing?id=" + id).getChild("item"); Utilities.sleep(1100);
    var brut = it ? decoderTexte_(it.getChildText("description")) : "";
    if (!brut) { miss.push(title); continue; }
    var cell = sh.getRange(i + 1, cD + 1);
    cell.setValue(traduire_(resumer_(brut, DESC_MIN, DESC_MAX)));
    cell.setBackground("#FFF2CC");
    cell.setNote("Brouillon automatique (BGG, traduit). À relire, puis enlever la couleur jaune une fois validé.");
    done++;
  }
  Logger.log(done + " description(s) ajoutée(s). Sans résultat : " + (miss.join(", ") || "aucun"));
}
