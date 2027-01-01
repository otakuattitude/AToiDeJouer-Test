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

## Profils (depuis janvier 2027)
Création d'un profil : prénom (= nom affiché, unique), nom, e-mail (unique), mot de passe de 6 caractères minimum, haché dans `membres_secrets`. Nom et e-mail ne sont jamais renvoyés au site (`catalogue_lire` ne donne que prénom, admin, protégé).
Tous les profils se connectent avec leur mot de passe (5 échecs = verrouillage 15 min). Un ancien profil sans mot de passe est « finalisé » à sa première sélection (`reclamer_membre`), une seule fois.
Les actions courantes (noter, s'inscrire) restent identifiées par le prénom ; les actions admin re-vérifient le mot de passe à chaque fois.

## Jeux, photos, import (janvier 2027)
- Identifiant réel d'un membre = son **e-mail** (unique). Le nom affiché est le prénom ; si déjà pris, le serveur ajoute l'initiale du nom (« David M »), puis plus de lettres.
- Admin > **Jeux** : ajouter / modifier / supprimer un jeu, photo (réduite à 400 px par le navigateur, stockée dans `jeux_images`, chargée après l'affichage), import de l'ancien Google Sheet (`importer_sheet`, ne supprime ni n'écrase rien).

## Catégories (ambiances, modes, formats)
Tables `categories` (type, libellé, emoji) et `jeux_categories` (liens jeu ↔ catégorie) : une seule liste partagée, plusieurs catégories par jeu, renommer ou supprimer une catégorie agit sur tous les jeux. Admin > Catégories pour les gérer, cases à cocher dans le formulaire de jeu. `01_schema.sql` reprend automatiquement les anciennes colonnes `ambiance/mode/format` puis les supprime (une seule fois).
