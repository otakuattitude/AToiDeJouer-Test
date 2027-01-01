// Admin > Catégories : liste unique des ambiances, modes et formats. Renommer ici change le nom sur tous les jeux concernés.
import { S } from '../../core/state.js';
import { esc } from '../../core/dom.js';
import { registerActions, toast } from '../../core/ui.js';
import { catalogue } from '../../api/index.js';
import { adminPassword } from '../../controllers/auth.js';
import { reloadCatalogue } from '../../controllers/catalogueData.js';
import { icon } from '../../components/ui.js';

const TYPES = [['ambiance', 'Ambiances'], ['mode', 'Modes'], ['format', 'Formats']];
let el0 = null, editId = null;

export function renderCategories(el) { el0 = el; draw(); }
function draw() {
  el0.innerHTML = TYPES.map(([type, title]) => `<div class="card ss-stack"><span class="ss-label">${title}</span>
    ${S.cats.filter(c => c.type === type).map(c => c.id === editId
      ? `<div class="ss-item"><span class="ss-mid" style="flex-direction:row;gap:.4rem"><input id="ce-emoji" value="${esc(c.emoji)}" maxlength="8" style="max-width:4rem" aria-label="Emoji"><input id="ce-lib" value="${esc(c.libelle)}" maxlength="40" aria-label="Nom de la catégorie"></span>
         <span><button class="btn sm primary" data-act="cat-save" data-id="${c.id}" aria-label="Enregistrer">${icon('check')}</button> <button class="btn sm" data-act="cat-cancel" aria-label="Annuler">${icon('xmark')}</button></span></div>`
      : `<div class="ss-item"><span class="ss-mid"><b>${esc((c.emoji ? c.emoji + ' ' : '') + c.libelle)}</b><span class="muted small">${c.nb} jeu${c.nb > 1 ? 'x' : ''}</span></span>
         <span><button class="btn sm" data-act="cat-edit" data-id="${c.id}" aria-label="Renommer ${esc(c.libelle)}">${icon('pen')}</button> <button class="btn sm" data-act="cat-del" data-id="${c.id}" aria-label="Supprimer ${esc(c.libelle)}">${icon('trash')}</button></span></div>`).join('') || '<p class="muted">Aucune catégorie.</p>'}
    <div class="ss-item" style="justify-content:flex-start"><input id="cn-${type}" placeholder="Nouvelle catégorie…" maxlength="40" aria-label="Nouvelle catégorie ${title}"><button class="btn sm" data-act="cat-add" data-type="${type}">${icon('plus')} Ajouter</button></div></div>`).join('');
}
const denied = r => r && r.result === 'denied' && (toast('Accès refusé : reconnecte-toi en admin.'), true);
const refresh = async () => { await reloadCatalogue(); if (el0 && el0.isConnected) draw(); };

export function initCategories() {
  registerActions({
    'cat-edit': el => { editId = +el.dataset.id; draw(); },
    'cat-cancel': () => { editId = null; draw(); },
    'cat-save': async el => {
      const libelle = document.getElementById('ce-lib').value.trim(), emoji = document.getElementById('ce-emoji').value.trim(); if (!libelle) return toast('Donne un nom à la catégorie.');
      try {
        const r = await catalogue.saveCategory(S.user, adminPassword(), { id: +el.dataset.id, libelle, emoji });
        if (denied(r)) return; if (r.result === 'exists') return toast('Cette catégorie existe déjà.'); if (r.result !== 'success') return toast('Modification impossible.');
        editId = null; toast('Catégorie modifiée.'); await refresh();
      } catch { toast('Erreur réseau, réessayez.'); }
    },
    'cat-add': async el => {
      const type = el.dataset.type, libelle = document.getElementById('cn-' + type).value.replace(/\s*\/\s*/g, ' ').trim(); if (!libelle) return;
      try { const r = await catalogue.saveCategory(S.user, adminPassword(), { type, libelle }); if (denied(r)) return; if (r.result !== 'success') return toast('Ajout impossible.'); toast('Catégorie ajoutée.'); await refresh(); }
      catch { toast('Erreur réseau, réessayez.'); }
    },
    'cat-del': async el => {
      const c = S.cats.find(x => x.id === +el.dataset.id); if (!c) return;
      if (!confirm(`Supprimer « ${c.libelle} » ?${c.nb ? `\n\nElle sera retirée de ${c.nb} jeu${c.nb > 1 ? 'x' : ''}.` : ''}`)) return;
      try { const r = await catalogue.deleteCategory(S.user, adminPassword(), c.id); if (denied(r)) return; if (r.result !== 'success') return toast('Suppression impossible.'); toast('Catégorie supprimée.'); await refresh(); }
      catch { toast('Erreur réseau, réessayez.'); }
    },
  });
}
