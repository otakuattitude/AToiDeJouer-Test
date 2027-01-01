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

## Vie du club dans le Google Sheet
Onglets créés automatiquement par `Club.gs` : Sessions, Inscriptions, Tables, TablesJoueurs (rang « joueur » ou « attente », l'ordre des lignes est l'ordre de la file), Expliqueurs, Signalements.
Lecture : `GET ?sheet=club` renvoie tout en une requête (soirées passées exclues). Écritures : actions `club…` de la table `ACTIONS` (Api.gs). Capacité, places et promotion depuis la liste d'attente sont vérifiées côté serveur. Les actions admin vérifient le mot de passe (`requireAdmin_`).
Dates et heures sont forcées en texte dans le Sheet (sinon Google les convertit en dates).
