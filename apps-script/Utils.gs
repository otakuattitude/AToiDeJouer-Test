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
