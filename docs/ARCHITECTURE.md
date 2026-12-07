# Architecture

```
index.html ── src/main.js ──┬─ core/      dom, state (S), ui (actions, modale, toast)
                            ├─ api/       sheets.js (réel) · demoClub.js (démo) · index.js (choix)
                            ├─ domain/    reco, games, sessions   (pur, testé)
                            ├─ components/ ui, games, tooltip
                            ├─ views/     catalogue, sessions, forYou, profile, fiche, tableForm, affiche, admin/*
                            └─ controllers/ auth, games, club
```
Flux : clic → `data-act` → action enregistrée (controllers/vues) → modifie `S` / appelle `api` → `requestRender()` → `main.js#render` redessine l'onglet actif.

Onglets : Catalogue, Sessions, Pour moi (reco + souhaits), Profil (membres), Admin (admin : affiche, calendrier, fiches, signalements, stats, sécurité).

Ajouter un écran : une vue `renderX(el)` dans `views/`, l'entrée dans `TABS` (main.js) et un bouton `data-act="tab"` dans index.html.
Ajouter une donnée du club : étendre le contrat dans `api/demoClub.js`, puis l'implémenter dans `api/sheetsClub.js` (étape 2).

Apps Script : `Api.gs` contient la table `ACTIONS` (une action = un handler `action…(d, ctx)`). Les écritures admin appellent `requireAdmin_`.
