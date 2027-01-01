// Porte d'entrée de l'accès aux données. Les écrans n'importent que ce fichier.
// BACKEND (src/env.js) : 'sheets' = Google Sheet + Apps Script · 'supabase' = base de données Supabase.
import { BACKEND, CLUB_BACKEND } from '../config.js';
import * as sheets from './sheets.js';
import * as supabase from './supabase.js';
import { demoClub } from './demoClub.js';
import { sheetsClub } from './sheetsClub.js';
import { supabaseClub } from './supabaseClub.js';

const SUPA = BACKEND === 'supabase';
export const club = SUPA ? supabaseClub : CLUB_BACKEND === 'sheet' ? sheetsClub : demoClub;
export const catalogue = SUPA ? supabase : sheets;
export const clubIsDemo = !SUPA && CLUB_BACKEND === 'demo';
