// Réglages du site. Aucun secret ici : ce fichier est public sur GitHub.
export const API_URL = 'https://script.google.com/macros/s/AKfycbwvnrmLVXUsxPU7iCtAPze_8dCvkqTYrwmwMD91QDGaxIO7sV02CPVNaPIxRSq358kU/exec';
// Où vivent les sessions, tables, expliqueurs et signalements :
//  'demo'  = données d'exemple en mémoire (rien n'est enregistré)  -> état actuel
//  'sheet' = onglets du Google Sheet (à implémenter : src/api/sheetsClub.js, voir docs/ARCHITECTURE.md)
export const CLUB_BACKEND = 'demo';

export const MAX_AFFICHE = 5;        // nombre maximum de jeux dans le bandeau « Les jeux du jour »
