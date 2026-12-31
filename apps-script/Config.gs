// Réglages du script. Les secrets (jeton BGG) ne vont JAMAIS ici : Propriétés du script > BGG_TOKEN.
// ⚠ À REMPLIR UNE FOIS par projet : prod et test ont chacun leur Sheet. Ne jamais recopier l'identifiant de l'autre environnement.
// L'identifiant est dans l'adresse du Sheet : docs.google.com/spreadsheets/d/<IDENTIFIANT>/edit
var SPREADSHEET_ID = "REMPLACER_PAR_L_ID_DU_SHEET";
var PEPPER = "atoidejouer-v1";                       // sel pour le hachage des mots de passe (ne pas changer : les mots de passe existants deviendraient invalides)
var SHEETS = { jeux: "jeux", users: "users", notes: "Notes", souhaits: "Souhaits" };
var TZ = "Europe/Paris";                              // fuseau pour savoir si une soirée est passée
