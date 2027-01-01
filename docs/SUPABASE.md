# Base de données Supabase

**Principe** : pas d'API à écrire ni à héberger. Le site parle directement à Supabase, mais le navigateur n'a *aucun* droit sur les tables : il ne peut appeler que les fonctions de `supabase/02_fonctions.sql`, qui appliquent les règles (places, mot de passe admin, verrouillage après 5 échecs…).

| Fichier | Rôle |
|---|---|
| `supabase/01_schema.sql` | Tables + verrouillage (RLS, droits retirés à `anon`) |
| `supabase/02_fonctions.sql` | Règles métier = seules portes d'entrée |
| `supabase/03_jeux.sql` | Import des 70 jeux de l'inventaire (généré par `tools/inventaire-vers-sql.py`) |
| `supabase/04_admin.sql` | Création du premier admin (à personnaliser) |

Les fichiers 01 et 02 peuvent être relancés sans rien perdre (à faire à chaque mise à jour des règles).
Environnements : `src/env.js` — hors prod le site utilise Supabase (test) ; `?backend=sheets` dans l'adresse force l'ancien Google Sheet pour comparer. La prod reste sur Google Sheet jusqu'à validation.
Secrets : jamais de clé `service_role` ni de mot de passe de base dans le code. La clé « publishable » du site est publique par conception.
Tests : `node tests/sql.test.mjs` (règles, sur un vrai PostgreSQL) et `node tests/e2e-pg.mjs` (le site complet dans un navigateur).
Anti-pause (offre gratuite) : `.github/workflows/garder-supabase-eveille.yml`.
