// Admin > Jeux à l'affiche : choisir 3 ou 4 jeux, écrire les textes, publier ou retirer le bandeau.
import { S } from '../../core/state.js';
import { $, esc, keyOf } from '../../core/dom.js';
import { MAX_AFFICHE } from '../../config.js';
import { registerActions, requestRender, toast } from '../../core/ui.js';
import { catalogue } from '../../api/index.js';
import { adminPassword } from '../../controllers/auth.js';

let D = null;                                            // brouillon en cours d'édition
const initDraft = () => {
  const a = S.affiche || {};
  D = { actif: !!a.actif, titre: a.titre || 'Les jeux du jour !', soustitre: a.soustitre || '',
    jeux: (Array.isArray(a.jeux) ? a.jeux : []).map(j => ({ title: j.title, msg: j.msg || '' })).filter(j => S.games.some(g => g.key === keyOf(j.title))).slice(0, MAX_AFFICHE) };
};
export function renderAfficheAdmin(el) {
  if (!D) initDraft();
  const full = D.jeux.length >= MAX_AFFICHE;
  el.innerHTML = `<div class="card afcard"><div class="afhead"><div><h2><i class="fa-solid fa-bullhorn"></i> Bandeau « Les jeux du jour »</h2>
    <p class="muted">Choisis jusqu'à ${MAX_AFFICHE} jeux du catalogue, ajoute une accroche si tu veux, puis publie quand la soirée commence.</p></div>
    <span class="afstate ${D.actif ? 'on' : ''}">${D.actif ? 'Publié' : 'Non publié'}</span></div>
    <div class="afgrid"><div class="afcol">
      <div class="aflabel"><span>Jeux à l'affiche</span><span class="afcount">${D.jeux.length} / ${MAX_AFFICHE}</span></div>
      ${D.jeux.length ? D.jeux.map((j, i) => `<div class="afrow"><span class="afmove"><button type="button" data-act="af" data-do="up" data-i="${i}" aria-label="Monter" ${i === 0 ? 'disabled' : ''}><i class="fa-solid fa-chevron-up"></i></button><button type="button" data-act="af" data-do="down" data-i="${i}" aria-label="Descendre" ${i === D.jeux.length - 1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-down"></i></button></span>
        <div class="afinfo"><b>${esc(j.title)}</b><input data-af="msg" data-i="${i}" value="${esc(j.msg)}" maxlength="80" placeholder="Accroche (facultatif)" aria-label="Accroche pour ${esc(j.title)}"></div>
        <button type="button" class="afx" data-act="af" data-do="del" data-i="${i}" aria-label="Retirer ${esc(j.title)}"><i class="fa-solid fa-xmark"></i></button></div>`).join('') : '<div class="inbox muted">Aucun jeu choisi pour le moment.</div>'}
      <div class="afsearch"><i class="fa-solid fa-search"></i><input id="afQ" type="search" autocomplete="off" ${full ? 'disabled' : ''} placeholder="${full ? 'Maximum atteint : retire un jeu pour en ajouter' : 'Ajouter un jeu du catalogue (ex : Catane)'}" aria-label="Ajouter un jeu"></div>
      <div id="afSug" class="afsug" hidden></div>
    </div><div class="afcol">
      <div class="aflabel"><span>Texte du bandeau</span></div>
      <label for="afTitre">Titre</label><input id="afTitre" maxlength="60" value="${esc(D.titre)}">
      <label for="afSub">Sous-titre (la soirée)</label><input id="afSub" maxlength="60" value="${esc(D.soustitre)}" placeholder="Soirée du 28 novembre">
      <div class="inbox muted afnote">Les membres ne voient rien tant que tu n'as pas publié. Une fois publié, ils voient le bandeau au rechargement de la page.</div>
    </div></div>
    <div class="affoot"><span class="muted">${D.actif ? 'Le bandeau est visible par tous les membres.' : 'Le bandeau est masqué : les membres voient directement le catalogue.'}</span>
      <span class="afbtns">${D.actif ? '<button type="button" class="btn danger" data-act="af" data-do="off">Retirer le bandeau</button>' : ''}<button type="button" class="btn primary" data-act="af" data-do="pub">${D.actif ? 'Mettre à jour' : 'Publier le bandeau'}</button></span></div></div>`;
}
function suggest() {
  const q = keyOf($('#afQ').value), box = $('#afSug'), taken = new Set(D.jeux.map(j => keyOf(j.title)));
  const res = q ? S.games.filter(g => g.key.includes(q) && !taken.has(g.key)).slice(0, 6) : [];
  box.hidden = !q;
  box.innerHTML = res.length ? res.map(g => `<div class="afhit"><span><b>${esc(g.title)}</b><small>${esc(g.amb.join(' / '))}</small></span><button type="button" class="btn blue" data-act="af" data-do="add" data-k="${esc(g.key)}"><i class="fa-solid fa-plus"></i> Ajouter</button></div>`).join('') : '<div class="afhit muted">Aucun jeu trouvé.</div>';
}
async function save(actif) {
  if (!S.admin || !adminPassword()) return toast('Reconnecte-toi en admin pour publier.');
  if (actif && !D.jeux.length) return toast('Choisis au moins un jeu.');
  try {
    const r = await catalogue.setAffiche(S.user, adminPassword(), { actif, titre: D.titre, soustitre: D.soustitre, jeux: D.jeux });
    if (r.result === 'success') {
      D.actif = actif; S.affiche = { actif, titre: D.titre.trim() || 'Les jeux du jour !', soustitre: D.soustitre.trim(), jeux: D.jeux.map(j => ({ ...j })) };
      toast(actif ? 'Bandeau publié.' : 'Bandeau retiré.'); requestRender();
    } else if (r.result === 'denied') toast('Accès refusé : reconnecte-toi en admin.');
    else if (r.result === 'empty') toast('Choisis au moins un jeu.');
    else toast('Échec : redéploie le script Google (Nouvelle version).');
  } catch { toast('Erreur réseau, réessayez.'); }
}
export function initAfficheAdmin() {
  document.addEventListener('input', e => {
    if (!D) return;
    if (e.target.id === 'afQ') suggest();
    else if (e.target.id === 'afTitre') D.titre = e.target.value;
    else if (e.target.id === 'afSub') D.soustitre = e.target.value;
    else if (e.target.dataset.af === 'msg') D.jeux[+e.target.dataset.i].msg = e.target.value;
  });
  registerActions({ af: el => {
    const a = el.dataset.do, i = +el.dataset.i;
    if (a === 'up' && i > 0) [D.jeux[i - 1], D.jeux[i]] = [D.jeux[i], D.jeux[i - 1]];
    else if (a === 'down' && i < D.jeux.length - 1) [D.jeux[i + 1], D.jeux[i]] = [D.jeux[i], D.jeux[i + 1]];
    else if (a === 'del') D.jeux.splice(i, 1);
    else if (a === 'add') { const g = S.games.find(x => x.key === el.dataset.k); if (g && D.jeux.length < MAX_AFFICHE) D.jeux.push({ title: g.title, msg: '' }); }
    else if (a === 'pub') return save(true);
    else if (a === 'off') return save(false);
    requestRender();
  } });
}
