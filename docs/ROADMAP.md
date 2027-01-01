# Feuille de route
- **Étape 1 (faite)** : squelette modulaire, catalogue réel, bandeau « jeux du jour », écrans club en démo.
- **Étape 2 (faite)** : club sur le Google Sheet (onglets Sessions, Inscriptions, Tables, TablesJoueurs, Expliqueurs, Signalements ; `sheetsClub.js` ; `Club.gs` avec verrou). `CLUB_BACKEND='sheet'`.
- **Étape 3** : admin du catalogue et des membres (édition de fiches, import BGG côté script).
- **Étape 4** : parties jouées, badges / passeport ludique, statistiques.
- **Sécurité** : verrouillage après 5 échecs, mot de passe plus long que 4 chiffres, pas de secret côté front.
