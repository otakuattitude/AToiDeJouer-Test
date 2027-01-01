# Feuille de route

Référence : « Site – Spécifications Produit (Use Cases) » du bureau. Mise à jour : 1er janvier 2027.

## Terminé
- **Étape 1** : projet modulaire (modules ES, sans outil de build), catalogue réel, bandeau « Les jeux du jour » (UC-05), profils et mode invité (UC-01).
- **Étape 2** : vie du club dans le Google Sheet (UC-06, 07, 08, 09 en partie) : sessions, inscriptions, tables, liste d'attente, expliqueurs, signalements de matériel, annonce WhatsApp, export .ics. Les soirées passées restent dans le Sheet (statistiques) mais ne sont plus affichées.
- **Étape 2b** : deux environnements (test et prod) avec un même code (`src/env.js`).
- **Étape 3a (finitions sans base de données)** : liens directs `#jeu-…` (stickers NFC / QR) et `#session-…` (annonce WhatsApp), filtres « nombre de joueurs » et « expliqueur au club » (UC-02).

## À faire
| Étape | Contenu | Dépend de |
|---|---|---|
| **3b. Base de données** | Choisir et mettre en place une vraie base (voir docs/DATABASE.md). Reprendre avec elle : modifier une session, blocage après 5 mots de passe faux, mot de passe plus solide. | décision hébergement |
| **4. Admin du catalogue et des membres** (UC-13) | Formulaire ajout / modification de jeux (propriétaire, statut, vidéo, PDF, mémo), gestion des profils (fusion, rôle animateur, purge annuelle RGPD). | 3b |
| **5. Parties et calculateur** (UC-10) | Enregistrer une partie, scores génériques, historique dans le profil, note après la partie. | 3b |
| **6. Badges et statistiques** (UC-11, 12) | Passeport Ludique, statistiques par saison et par joueur, jeux dormants, export pour l'AG et les subventions. | 5 |
| **7. Premium (V3)** | Wrapped annuel, « Que jouer ce soir ? », votes d'achat, inventaire par NFC / QR. Petites améliorations : « envie de tester » sur les souhaits, date de fin de l'affiche. | 6 |

## Écarts assumés avec le document
- Le PIN à 4 chiffres est remplacé par un mot de passe haché, vérifié côté serveur.
- Jeu « disponible à la prochaine session » : impossible tant que le statut du jeu (stock / prêt / réparation) n'est pas géré (étape 4).
