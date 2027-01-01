// Admin > Jeux : ajouter, modifier, supprimer un jeu, ajouter sa photo, reprendre l'ancien Google Sheet.
import { S } from '../../core/state.js';
import { $, esc, keyOf, normHead } from '../../core/dom.js';
import { registerActions, toast } from '../../core/ui.js';
import { catalogue } from '../../api/index.js';
import { API_URL, BACKEND } from '../../config.js';
import { adminPassword } from '../../controllers/auth.js';
import { reloadCatalogue } from '../../controllers/catalogueData.js';
import { icon } from '../../components/ui.js';

let editing = null;          // null = liste · { key } = modification · { key: null } = nouveau jeu
let query = '', photo;       // photo : undefined = inchangée · null = à retirer · "data:image/…" = nouvelle photo
let el0 = null;
const CATS = ['ambiance', 'mode', 'format'];
const catsOf = type => S.cats.filter(c => c.type === type);
const chk = (c, on) => `<label class="chk"><input type="checkbox" data-cat="${c.type}" value="${c.id}"${on ? ' checked' : ''}><span>${esc((c.emoji ? c.emoji + ' ' : '') + c.libelle)}</span></label>`;

const FIELDS = [['quantite', 'Quantité', 'QUANTITE'], ['proprietaire', 'Propriétaire (Asso, prêteur…)', 'PROPRIETAIRE'], ['duree', 'Durée', 'DUREE'], ['joueurs', 'Joueurs (ex. 2–4)', 'JOUEURS'], ['niveau', 'Niveau', 'NIVEAU']];
const MULTI = [['ambiance', 'Ambiance', 'AMBIANCE'], ['mode', 'Mode', 'MODE'], ['format', 'Format', 'FORMAT']];   // plusieurs catégories possibles, mais jamais de « combinaison » toute faite
const raw = (g, k) => (g && g.raw && g.raw[k]) || '';
const existing = k => [...new Set(S.games.map(g => String(g.raw?.[k] ?? '').trim()).filter(Boolean))].sort();

export function renderGamesAdmin(el) {
  el0 = el;
  if (!editing) return renderList(el);
  const g = editing.key ? S.games.find(x => x.key === editing.key) : null;
  const val = k => esc(g ? (k === 'titre' ? g.title : k === 'description' ? g.desc : k === 'image' ? raw(g, 'IMAGE') : k === 'video' ? g.video : k === 'pdf' ? g.pdf : k === 'memo' ? g.memo.join(' ; ') : '') : '');
  const lists = FIELDS.map(([k, , R]) => `<datalist id="dl-${k}">${existing(R).map(v => `<option value="${esc(v)}">`).join('')}</datalist>`).join('');
  el.innerHTML = `<div class="card ss-form">${lists}<span class="ss-label">${g ? 'Modifier « ' + esc(g.title) + ' »' : 'Nouveau jeu'}</span>
    <label class="ss-f">Titre<input id="gf-titre" value="${val('titre')}" maxlength="120" required></label>
    <div class="ss-row2">${FIELDS.slice(0, 2).map(([k, l, R]) => `<label class="ss-f">${l}<input id="gf-${k}" value="${esc(g ? raw(g, R) : k === 'quantite' ? '1' : '')}" list="dl-${k}"></label>`).join('')}</div>
    <div class="ss-row2 three">${FIELDS.slice(2).map(([k, l, R]) => `<label class="ss-f">${l}<input id="gf-${k}" value="${esc(g ? raw(g, R) : '')}" list="dl-${k}"></label>`).join('')}</div>
    ${MULTI.map(([k, l]) => { const mine = new Set(g ? (g.raw?.CATEGORIES || []) : []);
      return `<div class="ss-f"><span>${l} <span class="muted small">— coche une ou plusieurs catégories</span></span><div class="chkrow" id="gc-${k}">${catsOf(k).map(c => chk(c, mine.has(c.id))).join('') || '<span class="muted small">Aucune catégorie pour l\'instant.</span>'}</div>
        <div class="ss-item" style="justify-content:flex-start"><input id="gn-${k}" placeholder="Nouvelle catégorie…" maxlength="40" aria-label="Nouvelle catégorie ${l}"><button type="button" class="btn sm" data-act="game-cat-add" data-cat="${k}">${icon('plus')} Ajouter</button></div></div>`; }).join('')}
    <label class="ss-f">Description<textarea id="gf-description" rows="4" maxlength="1500">${val('description')}</textarea></label>
    <label class="ss-f">Mémo de mise en place <span class="muted small">— points séparés par « ; »</span><input id="gf-memo" value="${val('memo')}"></label>
    <div class="ss-row2"><label class="ss-f">Vidéo d'explication (adresse)<input id="gf-video" value="${val('video')}" placeholder="https://…"></label><label class="ss-f">Livret de règles PDF (adresse)<input id="gf-pdf" value="${val('pdf')}" placeholder="https://…"></label></div>
    <div class="ss-f"><span>Photo du jeu</span><div class="ss-item" style="justify-content:flex-start"><span id="gf-prev" class="gf-prev">${g && g.img ? `<img src="${esc(g.img)}" alt="" style="height:64px;border-radius:.5rem">` : icon('dice')}</span>
      <input id="gf-file" type="file" accept="image/*"><button type="button" class="btn sm" data-act="game-photo-clear">Retirer</button></div>
      <label class="ss-f">…ou adresse d'une image sur internet (facultatif)<input id="gf-image" value="${val('image')}" placeholder="https://…"></label></div>
    <div class="ss-row2"><button class="btn" data-act="game-cancel">Annuler</button><button class="btn primary" data-act="game-save">${icon('check')} Enregistrer</button></div></div>`;
  $('#gf-file').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { photo = await shrink(f); $('#gf-prev').innerHTML = `<img src="${photo}" alt="" style="height:64px;border-radius:.5rem">`; } catch { toast("Image illisible : essaie un fichier JPG ou PNG."); }
  };
}
function renderList(el) {
  const q = keyOf(query), list = S.games.filter(g => !q || keyOf(g.title).includes(q)).sort((a, b) => a.title.localeCompare(b.title, 'fr'));
  el.innerHTML = `<div class="card ss-stack"><div class="ss-row2"><button class="btn primary" data-act="game-new">${icon('plus')} Ajouter un jeu</button>
      <input id="gq" placeholder="Rechercher un jeu…" value="${esc(query)}" aria-label="Rechercher un jeu"></div>
    <span class="ss-label">${list.length} jeu${list.length > 1 ? 'x' : ''}</span>
    ${list.map(g => `<div class="ss-item"><span class="ss-mid"><b>${esc(g.title)}</b><span class="muted small">${esc(g.players)} j. · ${esc(g.duree)}${g.desc ? '' : ' · sans description'}${g.img ? '' : ' · sans photo'}</span></span>
      <span><button class="btn sm" data-act="game-edit" data-key="${esc(g.key)}" aria-label="Modifier ${esc(g.title)}">${icon('pen')}</button>
      <button class="btn sm" data-act="game-del" data-key="${esc(g.key)}" aria-label="Supprimer ${esc(g.title)}">${icon('trash')}</button></span></div>`).join('') || '<p class="muted">Aucun jeu.</p>'}
    ${BACKEND === 'supabase' ? `<hr><p class="muted small">Reprise de l'ancien Google Sheet : copie les jeux (avec descriptions, images, vidéos, mémos), les profils, les notes et les souhaits. Ne supprime rien ; ce qui existe déjà n'est pas écrasé.</p>
    <button class="btn" data-act="game-import">${icon('file-import')} Importer depuis l'ancien Google Sheet</button>` : ''}</div>`;
  const q$ = $('#gq'); if (q$) q$.oninput = e => { query = e.target.value; const pos = e.target.selectionStart; renderList(el); const n = $('#gq'); n.focus(); n.setSelectionRange(pos, pos); };
}

// Réduit la photo (400 px max, JPEG) pour qu'elle reste légère.
function shrink(file) {
  return new Promise((ok, ko) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, 400 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); ok(c.toDataURL('image/jpeg', 0.78));
    };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('IMG')); };
    img.src = url;
  });
}
const denied = r => r && r.result === 'denied' && (toast('Accès refusé : reconnecte-toi en admin.'), true);
const back = () => { editing = null; photo = undefined; if (el0) renderGamesAdmin(el0); };

// Lit l'ancien Google Sheet (adresse du script de l'environnement) et le met dans le format de la base.
async function readOldSheet() {
  const get = async s => { try { const t = await (await fetch(`${API_URL}?sheet=${s}`)).text(); const j = JSON.parse(t); return Array.isArray(j) ? j : []; } catch { return null; } };
  const [jeux, users, notes, souhaits] = await Promise.all([get('jeux'), get('users'), get('Notes'), get('Souhaits')]);
  if (!jeux || !jeux.length) throw new Error('NOJEUX');
  const map = jeux.map(row => {
    const m = {}; Object.keys(row).forEach(k => { m[normHead(k)] = String(row[k] ?? '').trim(); });
    const j = k => [m[k], m[k + '2']].filter(Boolean).join(' / ');
    return { titre: m.JEU, quantite: m.QUDISPONIBLES || m.QUANTITE, proprietaire: m.STOCK || m.PROPRIETAIRE, ambiance: j('AMBIANCE'), duree: m.DUREE, joueurs: m.JOUEURS, niveau: m.NIVEAU,
      mode: j('MODE'), format: j('FORMAT'), description: m.DESCRIPTION || m.RESUME, image: m.IMG || m.IMAGE, video: m.VIDEO, pdf: m.PDF || m.REGLES, memo: m.MEMO };
  });
  return { jeux: map, membres: (users || []).map(u => u.prenom).filter(Boolean), notes: notes || [], souhaits: souhaits || [] };
}

export function initGamesAdmin() {
  registerActions({
    'game-new': () => { editing = { key: null }; photo = undefined; renderGamesAdmin(el0); },
    'game-edit': el => { editing = { key: el.dataset.key }; photo = undefined; renderGamesAdmin(el0); },
    'game-cancel': back,
    'game-cat-add': async el => {                              // crée la catégorie dans la base (pour tous les jeux), puis la coche ici sans recharger le formulaire
      const k = el.dataset.cat, inp = $('#gn-' + k), v = inp.value.replace(/\s*\/\s*/g, ' ').trim(); if (!v) return;
      try {
        const r = await catalogue.saveCategory(S.user, adminPassword(), { type: k, libelle: v });
        if (denied(r)) return; if (r.result !== 'success') return toast('Ajout impossible.');
        let c = S.cats.find(x => x.id === r.id); if (!c) { c = { id: r.id, type: k, libelle: v, emoji: '', nb: 0 }; S.cats.push(c); }
        const box = $('#gc-' + k), have = box.querySelector(`input[value="${c.id}"]`);
        if (have) have.checked = true; else { box.querySelector('.muted')?.remove(); box.insertAdjacentHTML('beforeend', chk(c, true)); }
        inp.value = '';
      } catch { toast('Erreur réseau, réessayez.'); }
    },
    'game-photo-clear': () => { photo = null; $('#gf-prev').innerHTML = icon('dice'); $('#gf-file').value = ''; $('#gf-image').value = ''; },
    'game-save': async () => {
      if (!S.admin || !adminPassword()) return toast('Reconnecte-toi en admin.');
      const v = id => $('#' + id).value.trim(), jeu = {};
      ['titre', 'quantite', 'proprietaire', 'duree', 'joueurs', 'niveau', 'description', 'memo', 'video', 'pdf', 'image'].forEach(k => { jeu[k] = v('gf-' + k); });
      jeu.categories = [...document.querySelectorAll('.chkrow input:checked')].map(i => +i.value);
      if (!jeu.titre) return toast('Donne un titre au jeu.');
      for (const k of ['video', 'pdf', 'image']) if (jeu[k] && !/^https?:\/\/\S+$/i.test(jeu[k])) return toast('Les adresses doivent commencer par https://');
      try {
        const r = await catalogue.saveGame(S.user, adminPassword(), editing.key, jeu);
        if (denied(r)) return;
        if (r.result === 'exists') return toast('Un jeu avec ce titre existe déjà.');
        if (r.result !== 'success') return toast('Enregistrement impossible.');
        if (photo !== undefined) { const ri = await catalogue.setGameImage(S.user, adminPassword(), r.cle, photo); if (ri.result !== 'success') toast('Jeu enregistré, mais la photo a été refusée (trop lourde ?).'); }
        toast('Jeu enregistré.'); editing = null; photo = undefined; await reloadCatalogue();
      } catch { toast('Erreur réseau, réessayez.'); }
    },
    'game-del': async el => {
      const g = S.games.find(x => x.key === el.dataset.key); if (!g) return;
      if (!confirm(`Supprimer « ${g.title} » ? Ses notes et souhaits seront aussi supprimés.`)) return;
      try { const r = await catalogue.deleteGame(S.user, adminPassword(), g.key); if (denied(r)) return; if (r.result !== 'success') return toast('Suppression impossible.'); toast('Jeu supprimé.'); await reloadCatalogue(); } catch { toast('Erreur réseau, réessayez.'); }
    },
    'game-import': async () => {
      if (!S.admin || !adminPassword()) return toast('Reconnecte-toi en admin.');
      if (!confirm("Importer les données de l'ancien Google Sheet ? Rien n'est supprimé ni écrasé.")) return;
      try {
        const d = await readOldSheet(), r = await catalogue.importSheet(S.user, adminPassword(), d);
        if (denied(r)) return;
        if (r.result !== 'success') return toast('Import impossible.');
        await reloadCatalogue(); toast(`Import terminé : ${r.jeux} jeux, ${r.membres} nouveaux profils, ${r.notes} notes, ${r.souhaits} souhaits.`);
      } catch (e) { toast(e.message === 'NOJEUX' ? "Impossible de lire l'ancien Google Sheet (onglet jeux)." : 'Import impossible, réessayez.'); }
    },
  });
}
