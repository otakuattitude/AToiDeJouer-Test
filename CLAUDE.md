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
Étapes 1 et 2 faites : squelette modulaire, catalogue réel, et vie du club (sessions, inscriptions, tables, expliqueurs, signalements) enregistrée dans le Google Sheet (`api/sheetsClub.js` ↔ `apps-script/Club.gs`). `CLUB_BACKEND='demo'` redonne les données d'exemple.
Les soirées passées restent dans le Sheet (statistiques) mais ne sont plus servies au site. Les signalements traités restent aussi (statut « traité »).
Deux environnements : prod et test, chacun avec son dépôt, son Sheet et son script. Le code du site est identique : `src/env.js` choisit le script selon l'adresse du site (tout ce qui n'est pas la prod utilise le test). Seul `SPREADSHEET_ID` (apps-script/Config.gs, dans l'éditeur Google) diffère. Ne jamais mélanger. Pas de copier-coller de fichiers : tout passe par git.
Tests : `npm test` (domaine, vrai code Apps Script sur faux Sheet, navigateur de bout en bout). `npm run build:gs` assemble le script en un fichier à coller dans Google.
À faire : verrouillage après 5 échecs de connexion (Auth.gs), étape 3 (admin catalogue et membres), étape 4 (parties, badges, stats), logo de l'asso et « Powered by BoardGameGeek ».

## Vocabulaire
- Le membre qui sait expliquer un jeu s'appelle **référent** dans l'interface (« Je suis référent de ce jeu », filtre « Avec un référent au club »). Dans le code et la base, les noms techniques restent `explainers` / `expliqueurs` : ne pas les renommer.
