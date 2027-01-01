// Admin > Membres : liste complète des profils (avec nom et e-mail, visibles des admins seulement) et suppression.
import { S } from '../../core/state.js';
import { esc, keyOf } from '../../core/dom.js';
import { registerActions, toast } from '../../core/ui.js';
import { catalogue } from '../../api/index.js';
import { adminPassword } from '../../controllers/auth.js';
import { reloadCatalogue } from '../../controllers/catalogueData.js';
import { icon } from '../../components/ui.js';

let list = null, query = '', el0 = null, failed = false;

export async function loadMembers() {
  try {
    const r = await catalogue.listMembers(S.user, adminPassword());
    failed = r.result !== 'success'; list = failed ? null : r.membres;
    if (r.result === 'denied') toast('Accès refusé : reconnecte-toi en admin.');
  } catch { failed = true; list = null; }
  if (el0 && el0.isConnected) draw();
}
export function renderMembers(el) {
  el0 = el; list = null; failed = false;
  el.innerHTML = '<p class="muted">Chargement…</p>'; loadMembers();
}
function draw() {
  const q = keyOf(query), rows = (list || []).filter(m => !q || keyOf([m.nom, m.famille, m.email].join(' ')).includes(q));
  el0.innerHTML = `<div class="card ss-stack"><input id="mq" placeholder="Rechercher (prénom, nom, e-mail)…" value="${esc(query)}" aria-label="Rechercher un membre">
    <span class="ss-label">${list ? list.length : 0} membre${list && list.length > 1 ? 's' : ''}</span>
    ${failed ? '<p class="muted">Liste indisponible : reconnecte-toi en admin puis réessaie.</p>' : rows.map(m => `<div class="ss-item"><span class="ss-mid"><b>${esc(m.nom)}</b>${m.admin ? ' <span class="badge">ADMIN</span>' : ''}
      <span class="muted small">${esc([m.famille, m.email].filter(Boolean).join(' · ') || 'profil à finaliser (pas encore de nom ni d\'e-mail)')}${m.protege ? '' : ' · sans mot de passe'}${m.cree ? ' · inscrit le ' + esc(m.cree) : ''}</span></span>
      ${m.nom === S.user ? '' : `<button class="btn sm" data-act="member-del" data-name="${esc(m.nom)}" aria-label="Supprimer ${esc(m.nom)}">${icon('trash')}</button>`}</div>`).join('') || '<p class="muted">Aucun membre.</p>'}</div>`;
  const i = document.getElementById('mq');
  if (i) i.oninput = e => { query = e.target.value; const pos = e.target.selectionStart; draw(); const n = document.getElementById('mq'); n.focus(); n.setSelectionRange(pos, pos); };
}
export function initMembers() {
  registerActions({ 'member-del': async el => {
    const name = el.dataset.name;
    if (!confirm(`Supprimer le profil « ${name} » ?\n\nSes notes, souhaits, inscriptions et les tables qu'il a lancées seront aussi supprimés. Cette action est définitive.`)) return;
    try {
      const r = await catalogue.deleteMember(S.user, adminPassword(), name);
      if (r.result === 'denied') return toast('Accès refusé : reconnecte-toi en admin.');
      if (r.result === 'self') return toast('Tu ne peux pas supprimer ton propre profil.');
      if (r.result !== 'success') return toast('Suppression impossible.');
      toast('Profil supprimé.'); await reloadCatalogue(); await loadMembers();
    } catch { toast('Erreur réseau, réessayez.'); }
  } });
}
