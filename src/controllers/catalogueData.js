// Rechargement du catalogue et des photos ajoutées à la main (photos chargées après l'affichage pour ne pas ralentir la page).
import { S } from '../core/state.js';
import { requestRender } from '../core/ui.js';
import { catalogue } from '../api/index.js';

export async function applyImages() {
  if (!catalogue.loadImages) return;
  try {
    const map = await catalogue.loadImages();
    S.games.forEach(g => { if (map[g.key]) g.img = map[g.key]; });          // une photo ajoutée à la main prime sur l'adresse d'image éventuelle
    requestRender();
  } catch { /* photos indisponibles : les jaquettes restent des dés */ }
}
export async function reloadCatalogue() { Object.assign(S, await catalogue.loadCatalogue()); await applyImages(); requestRender(); }
