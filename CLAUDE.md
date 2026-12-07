# À Toi de Jouer ! — site de l'association (Coudoux, 13111)

Site de la ludothèque + vie du club (sessions, tables, inscriptions). Front statique (GitHub Pages) + Google Sheet via Apps Script. **UI en français.**

## Lancer
- `npm start` (ou l'extension Live Server de VS Code) puis http://localhost:8080 — `file://` ne marche pas (modules ES).
- `npm test` : tests du domaine + test de bout en bout (Playwright, faux Google Script). Aucun outil de build.

## Architecture (voir docs/ARCHITECTURE.md)
- `src/core/` : `dom` (utilitaires), `state` (objet `S` unique), `ui` (actions `data-act`, fenêtre `#layer`, toast).
- `src/api/` : seul endroit qui parle au serveur. `sheets.js` = catalogue (réel). `demoClub.js` = sessions/tables en mémoire (données d'exemple). Contrat du club : `load, setAttendance, createSession, deleteSession, createTable, joinTable, leaveTable, toggleWait, toggleExplainer, addReport, resolveReport`.
- `src/domain/` : logique pure, sans DOM (`reco`, `games`, `sessions`). Testable avec `node`.
- `src/components/`, `src/views/`, `src/controllers/` : HTML réutilisable / écrans / actions.
- `apps-script/` : backend Google, à copier dans l'éditeur Apps Script (fichiers .gs partagent le scope global).

## Règles
- Aucun secret dans le dépôt (jeton BGG, mot de passe, pepper) : uniquement dans les propriétés du script Apps Script. Le mot de passe admin reste en mémoire (jamais stocké) et est revérifié côté serveur à chaque écriture admin.
- Charte flat design : aucun dégradé ; thèmes clair / sombre / daltonien via variables CSS (`src/styles/tokens.css`). Toute couleur passe par une variable, définie dans les 3 thèmes. Polices Montserrat + Titan One.
- Ajouter une action : `registerActions({ nom: el => … })` + `data-act="nom"` dans le HTML. Pas de `onclick` inline.
- Échapper toute donnée affichée avec `esc()`.
- Avant un gros écran : montrer une maquette HTML, valider, puis coder.
- Le site reste un référentiel léger : sécurité proportionnée, mais l'admin doit être protégé.

## État et suite (docs/ROADMAP.md)
Étape 1 faite : squelette modulaire, catalogue réel, écrans club en démo.
Étape 2 : `api/sheetsClub.js` + onglets Sessions/Tables/Inscriptions dans le Sheet et Apps Script, puis `CLUB_BACKEND='sheet'` dans `src/config.js`.
À faire aussi : verrouillage après 5 échecs de connexion (Auth.gs), logo de l'asso, logo « Powered by BoardGameGeek ».
