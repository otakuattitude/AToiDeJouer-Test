// Porte d'entrée de l'accès aux données. Les écrans n'importent que ce fichier.
import { CLUB_BACKEND } from '../config.js';
import * as sheets from './sheets.js';
import { demoClub } from './demoClub.js';
import { sheetsClub } from './sheetsClub.js';

// CLUB_BACKEND (src/config.js) : 'sheet' = onglets du Google Sheet · 'demo' = données d'exemple en mémoire.
export const club = CLUB_BACKEND === 'sheet' ? sheetsClub : demoClub;
export const catalogue = sheets;
export const clubIsDemo = CLUB_BACKEND === 'demo';
