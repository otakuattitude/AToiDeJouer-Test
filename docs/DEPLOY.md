# Déploiement

Deux environnements indépendants : **prod** et **test**. Chacun a son dépôt GitHub (Pages), son Google Sheet et son projet Apps Script. Le code du site est **identique** : `src/env.js` choisit tout seul le bon script selon l'adresse du site (prod = `/A-Toi-de-Jouer/`, tout le reste = test, avec un bandeau rouge « ENVIRONNEMENT DE TEST »). Seul `SPREADSHEET_ID` (apps-script/Config.gs) diffère, dans l'éditeur Google de chaque environnement.

## Site
Commit + Sync dans VS Code. GitHub Pages republie en 1 à 2 minutes. Recharger avec Ctrl+Maj+R.

## Script Google (à refaire à chaque changement dans apps-script/)
1. `npm run build:gs` crée `apps-script/dist/Code.gs` (tous les fichiers en un seul).
2. Dans l'éditeur Apps Script de l'environnement : ouvrir `Code.gs`, tout sélectionner, coller le contenu de `dist/Code.gs`.
3. En haut de ce fichier, remplacer `REMPLACER_PAR_L_ID_DU_SHEET` par l'identifiant du Sheet **de cet environnement**. Ne pas toucher à `PEPPER`.
4. Garder `Images.gs` tel quel s'il existe déjà dans le projet.
5. Déployer > Gérer les déploiements > crayon > Version : **Nouvelle version** > Déployer. L'URL ne change pas.
6. Vérifier : ouvrir `<URL>?sheet=club` : on doit voir `{"sessions":[],...}`. Les 6 onglets du club apparaissent dans le Sheet.

## Passer une version testée en production
Pousser le même code vers le dépôt de prod (`git push prod main`, voir ci-dessous), puis refaire les étapes du script Google dans le projet de prod (avec l'identifiant du Sheet de prod).

## Pousser vers la prod avec git (sans copier de fichiers)
Une seule fois : `git remote add prod https://github.com/otakuattitude/A-Toi-de-Jouer.git`.
Quand une version est validée en test : `git push prod main`. Le code est le même, `env.js` utilise automatiquement le script de prod sur le site de prod.
