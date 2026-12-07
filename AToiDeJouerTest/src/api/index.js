// Porte d'entrée de l'accès aux données. Les écrans n'importent que ce fichier.
import { CLUB_BACKEND } from '../config.js';
import * as sheets from './sheets.js';
import { demoClub } from './demoClub.js';

// Pour passer la vie du club sur le Google Sheet : écrire sheetsClub.js (même contrat que demoClub.js) et passer CLUB_BACKEND à 'sheet'.
export const club = (() => {
  if (CLUB_BACKEND === 'sheet') throw new Error("CLUB_BACKEND='sheet' : src/api/sheetsClub.js n'est pas encore écrit.");
  return demoClub;
})();
export const catalogue = sheets;
export const clubIsDemo = CLUB_BACKEND === 'demo';
