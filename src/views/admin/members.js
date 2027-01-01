// Admin > Membres : liste complète des profils (avec nom et e-mail, visibles des admins seulement) et suppression.
import { S } from '../../core/state.js';
import { esc, keyOf } from '../../core/dom.js';
import { registerActions, toast } from '../../core/ui.js';
import { catalogue } from '../../api/index.js';
import { adminPassword } from '../../controllers/auth.js';
import { reloadCatalogue } from '../../controllers/catalogueData.js';
import { icon } from '../../components/ui.js';

let list = null, query = '', el0 = null, failed = false, adding = false;

export async function loadMembers() {
  try {
    const r = await catalogue.listMembers(S.user, adminPassword());
    failed = r.result !== 'success'; list = failed ? null : r.membres;
    if (r.result === 'denied') toast('Accès refusé : reconnecte-toi en admin.');
  } catch { failed = true; list = null; }
  if (el0 && el0.isConnected) draw();
}
export function renderMembers(el) {
  el0 = el; list = null; failed = false; adding = false;
  el.innerHTML = '<p class="muted">Chargement…</p>'; loadMembers();
}
function draw() {
  const q = keyOf(query), rows = (list || []).filter(m => !q || keyOf([m.nom, m.famille, m.email].join(' ')).includes(q));
  const form = adding ? `<div class="card ss-form"><span class="ss-label">Nouveau membre</span>
    <div class="ss-row2"><label class="ss-f">Prénom<input id="ma-p" maxlength="30" autocomplete="off"></label><label class="ss-f">Nom<input id="ma-n" maxlength="40" autocomplete="off"></label></div>
    <label class="ss-f">Adresse e-mail<input id="ma-e" type="email" maxlength="120" autocomplete="off"></label>
    <label class="ss-f" style="flex-direction:row;align-items:center;gap:.5rem"><input id="ma-a" type="checkbox" style="width:auto"> Administrateur</label>
    <p class="muted small">Aucun mot de passe à donner : la personne se connecte avec cet e-mail et choisit son mot de passe la première fois.</p>
    <div class="ss-row2"><button class="btn" data-act="member-add-cancel">Annuler</button><button class="btn primary" data-act="member-add-save">${icon('check')} Ajouter</button></div></div>` : '';
  el0.innerHTML = form + `<div class="card ss-stack"><button class="btn primary" data-act="member-add" ${adding ? 'disabled' : ''}>${icon('user-plus')} Ajouter un membre</button><input id="mq" placeholder="Rechercher (prénom, nom, e-mail)…" value="${esc(query)}" aria-label="Rechercher un membre">
    <span class="ss-label">${list ? list.length : 0} membre${list && list.length > 1 ? 's' : ''}</span>
    ${failed ? '<p class="muted">Liste indisponible : reconnecte-toi en admin puis réessaie.</p>' : rows.map(m => `<div class="ss-item"><span class="ss-mid"><b>${esc(m.nom)}</b>${m.admin ? ' <span class="badge">ADMIN</span>' : ''}
      <span class="muted small">${esc([m.famille, m.email].filter(Boolean).join(' · ') || 'profil à finaliser (pas encore de nom ni d\'e-mail)')}${m.protege ? '' : ' · sans mot de passe'}${m.cree ? ' · inscrit le ' + esc(m.cree) : ''}</span></span>
      ${m.nom === S.user ? '' : `<span><button class="btn sm" data-act="member-role" data-name="${esc(m.nom)}" data-admin="${m.admin ? '0' : '1'}">${m.admin ? 'Retirer admin' : 'Nommer admin'}</button> <button class="btn sm" data-act="member-del" data-name="${esc(m.nom)}" aria-label="Supprimer ${esc(m.nom)}">${icon('trash')}</button></span>`}</div>`).join('') || '<p class="muted">Aucun membre.</p>'}</div>`;
  const i = document.getElementById('mq');
  if (i) i.oninput = e => { query = e.target.value; const pos = e.target.selectionStart; draw(); const n = document.getElementById('mq'); n.focus(); n.setSelectionRange(pos, pos); };
}
export function initMembers() {
  registerActions({
    'member-add': () => { adding = true; draw(); document.getElementById('ma-p')?.focus(); },
    'member-add-cancel': () => { adding = false; draw(); },
    'member-add-save': async () => {
      const v = id => document.getElementById(id).value.trim(), d = { prenom: v('ma-p'), nom: v('ma-n'), email: v('ma-e'), admin: document.getElementById('ma-a').checked };
      if (!d.prenom || !d.nom) return toast('Renseigne le prénom et le nom.');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(d.email)) return toast('Adresse e-mail invalide.');
      try {
        const r = await catalogue.addMember(S.user, adminPassword(), d);
        if (r.result === 'denied') return toast('Accès refusé : reconnecte-toi en admin.');
        if (r.result === 'email_used') return toast('Cette adresse e-mail est déjà utilisée.');
        if (r.result !== 'success') return toast('Ajout impossible.');
        toast(`Profil « ${r.nom} » créé${d.admin ? ' (admin)' : ''}.`); adding = false; await reloadCatalogue(); await loadMembers();
      } catch { toast('Erreur réseau, réessayez.'); }
    },
    'member-role': async el => {
      const on = el.dataset.admin === '1', name = el.dataset.name;
      if (!confirm(on ? `Nommer « ${name} » administrateur ? Il pourra gérer les jeux, les membres et les soirées.` : `Retirer les droits d'administrateur à « ${name} » ?`)) return;
      try {
        const r = await catalogue.setMemberAdmin(S.user, adminPassword(), name, on);
        if (r.result === 'denied') return toast('Accès refusé : reconnecte-toi en admin.');
        if (r.result === 'self') return toast('Tu ne peux pas modifier tes propres droits.');
        if (r.result !== 'success') return toast('Modification impossible.');
        toast(on ? `${name} est maintenant administrateur.` : `${name} n'est plus administrateur.`); await reloadCatalogue(); await loadMembers();
      } catch { toast('Erreur réseau, réessayez.'); }
    }, 'member-del': async el => {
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
