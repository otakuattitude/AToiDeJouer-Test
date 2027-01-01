// Petits outils DOM et texte, sans dépendance.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const noAcc = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
export const keyOf = t => noAcc(t).toLowerCase();                       // clé d'un jeu : titre sans accents, en minuscules
export const normHead = k => noAcc(k).toUpperCase().replace(/[^A-Z0-9]/g, '');   // "⏱️ DURÉE" -> "DUREE"
export const pref = {                                                   // préférences de l'appareil (thème, affichage)
  get: (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* stockage indisponible : on ignore */ } },
};
export const isMobile = () => matchMedia('(max-width:700px)').matches;
