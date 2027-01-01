# Feuille de route

Référence : « Site – Spécifications Produit (Use Cases) » du bureau. Mise à jour : 1er janvier 2027 (soir).

## Terminé
- **Étape 1** : projet modulaire (modules ES, sans outil de build), catalogue réel, bandeau « Les jeux du jour » (UC-05), profils et mode invité (UC-01).
- **Étape 2** : vie du club dans le Google Sheet (UC-06, 07, 08, 09 en partie) : sessions, inscriptions, tables, liste d'attente, expliqueurs, signalements de matériel, annonce WhatsApp, export .ics. Les soirées passées restent dans le Sheet (statistiques) mais ne sont plus affichées.
- **Étape 2b** : deux environnements (test et prod) avec un même code (`src/env.js`).
- **Étape 3a (finitions sans base de données)** : liens directs `#jeu-…` (stickers NFC / QR) et `#session-…` (annonce WhatsApp), filtres « nombre de joueurs » et « expliqueur au club » (UC-02).

- **Étape 3b (base de données Supabase, environnement de test)** : tables + règles dans la base (`supabase/`), connexion unique e-mail + mot de passe, création de compte (prénom, nom, e-mail), blocage 15 min après 5 échecs, modifier une session (côté base), catégories ambiance / mode / format en tables, reprise de l'ancien Google Sheet.
- **Étape 4 (en grande partie)** : formulaire de jeux (ajout / modification / suppression, photo, catégories), gestion des membres (liste, ajout, droits admin, suppression), gestion des catégories, terme « référent ».
- **Mobile** : formulaires et listes d'administration lisibles sur téléphone.

## À faire
| Étape | Contenu | Dépend de |
|---|---|---|
| **3c. Passage en production** | Mettre la prod sur Supabase (nouveau projet ou copie de la base de test), reprise des données, bascule de `src/env.js`, garder l'ancien Sheet en archive. | validation du test |
| **Petits restes 3b** | Bouton « Modifier la session » dans le calendrier, « Rester connecté » (vraie session), changer son mot de passe / « mot de passe oublié » pour les membres, logo de l'association et logo BoardGameGeek. | |
| **4 (suite). Admin** (UC-13) | Statut des jeux (stock / prêté / réparation), fusion de doublons de profils, purge annuelle RGPD, jeux « disponibles à la prochaine session ». | 3b |
| **5. Parties et calculateur** (UC-10) | Enregistrer une partie, scores génériques, historique dans le profil, note après la partie. | 3b |
| **6. Badges et statistiques** (UC-11, 12) | Passeport Ludique, statistiques par saison et par joueur, jeux dormants, export pour l'AG et les subventions. | 5 |
| **7. Premium (V3)** | Wrapped annuel, « Que jouer ce soir ? », votes d'achat, inventaire par NFC / QR. Petites améliorations : « envie de tester » sur les souhaits, date de fin de l'affiche. | 6 |

## Écarts assumés avec le document
- Le PIN à 4 chiffres est remplacé par un mot de passe haché, vérifié côté serveur.
- Jeu « disponible à la prochaine session » : impossible tant que le statut du jeu (stock / prêt / réparation) n'est pas géré (étape 4).
