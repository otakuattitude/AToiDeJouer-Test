// Petits éléments d'interface réutilisables : avatars, jauge de places, pastilles, date.
import { esc } from '../core/dom.js';
import { dateParts } from '../domain/sessions.js';

export const avatar = (name, i = 0, size = '') => `<span class="ss-av c${i % 4}${size ? ' ' + size : ''}" aria-hidden="true">${esc(String(name)[0] || '?')}</span>`;
export const avatars = (names, max = 8) => `<span class="ss-avs">${names.slice(0, max).map((n, i) => avatar(n, i)).join('')}${names.length > max ? `<span class="ss-av c3">+${names.length - max}</span>` : ''}</span>`;
export const person = (name, i = 0, extra = '') => `<span class="ss-person">${avatar(name, i, 'sm')}${esc(name)}${extra}</span>`;
export const pill = (text, kind = '') => `<span class="ss-pill ${kind}">${text}</span>`;
export const typePill = t => pill(esc(t), t.startsWith('JDR') ? 'b' : t.startsWith('Évé') ? 'y' : '');
export function gauge(n, max, width) {
  const warn = n / max >= 0.85;
  return `<span class="ss-gauge${warn ? ' warn' : ''}"${width ? ` style="width:${width}px;max-width:100%"` : ''}><span class="t"><span>${n} / ${max} places</span><span>${Math.max(0, max - n)} restantes</span></span><span class="bar"><i style="width:${Math.min(100, Math.round(100 * n / max))}%"></i></span></span>`;
}
export function dateBox(iso, small = false, big = false) {
  const p = dateParts(iso);
  return `<span class="ss-date${small ? ' s' : ''}${big ? ' l' : ''}" aria-hidden="true"><b>${p.w}</b><strong>${p.d}</strong><b>${p.m}</b></span>`;
}
export const icon = (name, brands = false) => `<i class="fa-${brands ? 'brands' : 'solid'} fa-${name}" aria-hidden="true"></i>`;
