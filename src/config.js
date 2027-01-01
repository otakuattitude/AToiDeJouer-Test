// Réglages du site, identiques en prod et en test. Aucun secret ici : ce fichier est public sur GitHub.
import { API_URL } from './env.js';        // l'adresse du script (prod ou test) est choisie dans src/env.js
export { API_URL };

// Où vivent les sessions, tables, expliqueurs et signalements :
//  'demo'  = données d'exemple en mémoire (rien n'est enregistré)  
//  'sheet' = onglets du Google Sheet (Sessions, Inscriptions, Tables… créés par le script au premier usage)
export const CLUB_BACKEND = 'sheet';

export const MAX_AFFICHE = 4;        // nombre maximum de jeux dans le bandeau « Les jeux du jour »
