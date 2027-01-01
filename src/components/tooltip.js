// Bulle de description au survol d'un jeu (souris uniquement).
import { S } from '../core/state.js';
import { esc } from '../core/dom.js';

export function initTooltip() {
  const tip = Object.assign(document.createElement('div'), { className: 'tip', hidden: true });
  tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip);
  let tipFor = null;
  document.addEventListener('mouseover', e => {
    if (!matchMedia('(hover: hover)').matches) return;            // pas de bulle au toucher : le bouton « Fiche » suffit
    const el = e.target.closest('[data-tip]'), g = el && S.games.find(x => x.key === el.dataset.tip);
    if (!g || !g.desc) { tip.hidden = true; tipFor = null; return; }
    if (tipFor !== el) { tipFor = el; tip.innerHTML = `<b>${esc(g.title)}</b>${esc(g.desc)}`; tip.hidden = false; }
  });
  document.addEventListener('mousemove', e => {
    if (tip.hidden) return;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let x = e.clientX + 16, y = e.clientY + 16;
    if (x + w > innerWidth - 8) x = e.clientX - w - 16;
    if (y + h > innerHeight - 8) y = e.clientY - h - 16;
    tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, y) + 'px';
  });
  document.addEventListener('mouseleave', () => { tip.hidden = true; tipFor = null; });
  window.addEventListener('scroll', () => { tip.hidden = true; tipFor = null; }, { passive: true });
}
export const hideTooltip = () => { const t = document.querySelector('.tip'); if (t) t.hidden = true; };
