// Mécanique commune de l'interface : rendu global, actions au clic, fenêtres, notifications.
import { $, $$ } from './dom.js';

/* ---------- Rendu global : main.js branche la fonction qui redessine l'écran ---------- */
let renderer = () => {};
export const setRenderer = f => { renderer = f; };
export const requestRender = () => renderer();

/* ---------- Actions : chaque bouton porte data-act="nom"; les contrôleurs enregistrent leurs actions ---------- */
const handlers = {};
export const registerActions = o => Object.assign(handlers, o);
export function initActions() {
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (el && handlers[el.dataset.act]) handlers[el.dataset.act](el, e);
  });
}

/* ---------- Notifications ---------- */
let toastTimer;
export function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
}

/* ---------- Fenêtre (modal) : une seule à la fois, dans #layer ---------- */
let current = null;
function paint() {
  const old = $('.mod'), scroll = old ? old.scrollTop : 0;
  $('#layer').innerHTML = `<div class="mod" data-act="modal-backdrop"><div class="mod-card${current.wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${current.label || ''}">${current.render()}</div></div>`;
  const m = $('.mod'); m.scrollTop = scroll;
  if (!old) { const f = $('input,select,textarea,button', m); if (f) f.focus(); }
}
/** render : () => html. static : true = ne pas redessiner quand l'écran se rafraîchit (formulaires). */
export function openModal(render, { wide = false, label = '', static: isStatic = false } = {}) { current = { render, wide, label, isStatic }; paint(); }
export function closeModal() { current = null; $('#layer').innerHTML = ''; }
export function refreshModal() { if (current && !current.isStatic) paint(); }
export const modalOpen = () => !!current;
registerActions({
  'modal-backdrop': (el, e) => { if (e.target === el) closeModal(); },
  'modal-close': closeModal,
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && current) closeModal(); });

/* ---------- Copier dans le presse-papiers ---------- */
export async function copyText(txt, okMsg) {
  try { await navigator.clipboard.writeText(txt); toast(okMsg); }
  catch { toast('Copie impossible ici : sélectionne le texte à la main.'); }
}
export { $$ };
