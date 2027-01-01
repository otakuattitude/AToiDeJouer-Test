# Choisir une base de données (à décider)

Constat : le Google Sheet devient étroit. Chaque mise à jour passe par un script lent, il n'y a ni vrais droits d'accès, ni requêtes, ni sauvegarde automatique. Les futures fonctions (parties, badges, statistiques par saison) réclament des requêtes croisées.

Pistes gratuites à comparer (chiffres relevés en janvier 2027, à revérifier avant de décider) :
- **Supabase (Postgres)** : 500 Mo, 2 projets actifs, authentification incluse, mais un projet gratuit est mis en pause après 1 semaine sans activité.
- **Cloudflare D1 + Worker** : 500 Mo, 5 millions de lectures et 100 000 écritures par jour gratuits, pas de pause d'inactivité. Demande d'écrire une petite API.
- **Firebase Firestore** : 1 Gio, 50 000 lectures et 40 000 écritures par jour gratuits, temps réel. Modèle de données en documents, moins adapté aux statistiques croisées.
- **Neon (Postgres)** : 1 Go par projet, s'endort au repos mais se réveille tout seul.
