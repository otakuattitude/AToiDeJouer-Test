// Appel d'une fonction de la base Supabase (supabase/02_fonctions.sql). Seul fichier qui connaît l'adresse de la base.
// La clé publique (« publishable ») n'est pas un secret : elle ne donne accès qu'aux fonctions listées dans la base.
import { SUPABASE } from '../config.js';

export async function rpc(fn, args = {}) {
  let res;
  try { res = await fetch(`${SUPABASE.url}/rest/v1/rpc/${fn}`, { method: 'POST', headers: { apikey: SUPABASE.key, 'Content-Type': 'application/json' }, body: JSON.stringify(args) }); }
  catch { throw new Error('NETWORK'); }
  const t = await res.text();
  let j; try { j = JSON.parse(t); } catch { throw new Error('NONJSON'); }
  if (!res.ok) throw new Error(res.status === 404 ? 'NOBASE' : 'RPC:' + (j && j.message || res.status));   // 404 = fonctions pas encore créées dans la base
  return j;
}
