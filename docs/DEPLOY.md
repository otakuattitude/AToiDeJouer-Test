# Déploiement
- **Site** : pousser le dossier sur GitHub, activer Pages (branche main, racine). Aucun build.
- **Apps Script** : copier les fichiers de `apps-script/` dans le projet (ou `clasp push`), puis *Déployer > Gérer les déploiements > Nouvelle version*. Le jeton BGG vit uniquement dans *Propriétés du script*.
- Après changement de `API_URL` ou du script, vérifier avec `npm test` puis un rechargement forcé du site.
