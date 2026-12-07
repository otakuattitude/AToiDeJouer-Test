// Actions sur les jeux : noter, garder en souhait, déplier une fiche. Mise à jour immédiate de l'écran, annulée si le serveur refuse.
import { S, gameByKey } from '../core/state.js';
import { toast, requestRender, registerActions } from '../core/ui.js';
import { catalogue } from '../api/index.js';
import { toggleOpen } from '../components/games.js';
import { needLogin } from './auth.js';
import { openFiche } from '../views/fiche.js';

async function rate(key, star) {
  if (!S.user) return needLogin();
  const g = gameByKey(key), r = S.ratings[S.user] = S.ratings[S.user] || {};
  const prev = r[g.key] || 0, next = prev === star ? 0 : star;
  if (next) r[g.key] = next; else delete r[g.key];
  requestRender();
  try {
    const res = await catalogue.rate(S.user, g, next);
    if (res.result !== 'success') throw new Error(res.result);
  } catch {
    if (prev) r[g.key] = prev; else delete r[g.key];
    requestRender(); toast('Note non enregistrée, réessayez.');
  }
}
async function toggleWish(key) {
  if (!S.user) return needLogin();
  const g = gameByKey(key), w = S.wishes[S.user] = S.wishes[S.user] || {}, was = !!w[g.key];
  if (was) delete w[g.key]; else w[g.key] = true;
  requestRender();
  try {
    const r = await catalogue.wish(S.user, g, !was);
    if (r.result !== 'success') throw new Error(r.result);
  } catch {
    if (was) w[g.key] = true; else delete w[g.key];
    requestRender(); toast('Souhait non enregistré, réessayez.');
  }
}
export function initGames() {
  registerActions({
    star: el => rate(el.dataset.key, +el.dataset.n),
    wish: el => toggleWish(el.dataset.key),
    fiche: el => openFiche(el.dataset.key),
    open: (el, e) => { if (!e.target.closest('button, a, select, input, .more')) toggleOpen(el); },
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches?.('[data-act="open"]')) toggleOpen(e.target); });
}
