// Réglages du site. Les adresses des environnements (prod / test) sont dans env.js.
import { API_URL, BACKEND, SUPABASE } from './env.js';
export { API_URL, BACKEND, SUPABASE };
export const CLUB_BACKEND = 'sheet';                      // 'demo' = données d'exemple en mémoire (ignoré si BACKEND = 'supabase')
export const MAX_AFFICHE = 4;
