// Profils : choix du profil, mot de passe admin, création de profil. Les 3 fenêtres sont dans index.html.
import { S } from '../core/state.js';
import { $, $$, esc, noAcc } from '../core/dom.js';
import { toast, requestRender, registerActions } from '../core/ui.js';
import { catalogue } from '../api/index.js';

let pending = '', sessionPw = '';                       // le mot de passe admin reste en mémoire le temps de la session, jamais stocké
export const adminPassword = () => sessionPw;
export const setAdminPassword = pw => { sessionPw = pw; };
export const askWho = () => openPicker();
export function needLogin() { toast('Choisis ton profil pour noter ou participer.'); askWho(); }

export function renderProfiles() {
  $('#profileBtn').textContent = S.user || 'Invité';
  renderPickList();
}
function renderPickList() {
  const q = noAcc($('#pickSearch').value).toLowerCase();
  const list = S.members.filter(m => !q || noAcc(m.name).toLowerCase().includes(q));
  $('#pickList').innerHTML = list.map(m => `<button type="button" class="pickitem${m.name === S.user ? ' on' : ''}" role="listitem" data-name="${esc(m.name)}"><span>${esc(m.name)}</span><span class="muted">${m.admin ? 'admin' : m.protege ? '' : 'à finaliser'}</span></button>`).join('')
    || '<p class="muted">Aucun profil trouvé. Tu peux en créer un ci-dessous.</p>';
}
function openPicker() { $('#pickSearch').value = ''; renderPickList(); $('#pickDialog').showModal(); }
export function enter(name, admin) {
  S.chosen = true; S.user = name; S.admin = admin; if (!admin) sessionPw = '';
  renderProfiles(); requestRender();
}
function selectProfile(name) {
  const m = S.members.find(x => x.name === name); if (!m) return;
  if (!m.protege && catalogue.claimUser) showNewDialog(name);                        // ancien profil sans mot de passe : à finaliser
  else if (m.protege) { pending = name; $('#pwUser').textContent = name; $('#pwInput').value = ''; $('#pwError').hidden = true; $('#pwDialog').showModal(); $('#pwInput').focus(); }
  else enter(name, false);
}
const backFromDialog = () => { if (!S.chosen) askWho(); else renderProfiles(); };
let claiming = false;
function showNewDialog(claim = '') {
  claiming = !!claim;
  ['newFamily', 'newEmail', 'newPwd1', 'newPwd2'].forEach(id => { $('#' + id).value = ''; });
  $('#newName').value = claim; $('#newName').readOnly = claiming; $('#newError').hidden = true;
  $('#newTitle').innerHTML = claiming ? '<i class="fa-solid fa-user-check"></i> Finaliser mon profil' : '<i class="fa-solid fa-user-plus"></i> Créer mon profil';
  $('#newHint').textContent = claiming ? 'Ton profil existe déjà : complète tes informations et choisis un mot de passe pour le protéger.' : 'Ton prénom sert de nom de profil sur le site. Ton nom et ton e-mail ne sont visibles que de l\'association.';
  $('#newOk').textContent = claiming ? 'Valider' : 'Créer';
  $('#newDialog').showModal(); (claiming ? $('#newFamily') : $('#newName')).focus();
}
const newError = msg => { $('#newError').textContent = msg; $('#newError').hidden = false; };

export function initAuth() {
  $('#pickDialog').addEventListener('cancel', e => { e.preventDefault(); $('#pickDialog').close(); if (!S.chosen) enter('', false); });   // Échap = continuer en invité
  $('#pickGuest').onclick = () => { $('#pickDialog').close(); enter('', false); };
  $('#pickForm').onsubmit = e => { e.preventDefault(); const first = $('#pickList .pickitem'); if (first) { $('#pickDialog').close(); selectProfile(first.dataset.name); } };   // Entrée = premier résultat
  $('#pickSearch').oninput = renderPickList;
  $('#pickList').onclick = e => { const b = e.target.closest('.pickitem'); if (b) { $('#pickDialog').close(); selectProfile(b.dataset.name); } };
  $('#pickNew').onclick = () => { $('#pickDialog').close(); showNewDialog(); };
  $('#profileBtn').onclick = openPicker;
  $('#pwCancel').onclick = () => { $('#pwDialog').close(); backFromDialog(); };
  $('#pwDialog').addEventListener('cancel', () => setTimeout(backFromDialog));
  $('#pwForm').onsubmit = async e => {
    e.preventDefault();
    const pw = $('#pwInput').value;
    let r = 'denied';
    try { r = await catalogue.login(pending, pw); } catch { toast('Connexion au serveur impossible.'); return; }
    if (r === 'success') { sessionPw = pw; $('#pwDialog').close(); enter(pending, !!S.members.find(m => m.name === pending)?.admin); }
    else { $('#pwError').textContent = r === 'locked' ? 'Trop d\'essais : réessaie dans 15 minutes.' : 'Mot de passe incorrect.'; $('#pwError').hidden = false; $('#pwInput').select(); }
  };
  $('#newCancel').onclick = () => { $('#newDialog').close(); backFromDialog(); };
  $('#newDialog').addEventListener('cancel', () => setTimeout(backFromDialog));
  $('#newForm').onsubmit = async e => {
    e.preventDefault();
    const name = noAcc($('#newName').value), family = $('#newFamily').value.trim(), email = $('#newEmail').value.trim(), p1 = $('#newPwd1').value;
    if (!name || !family) return newError('Renseigne ton prénom et ton nom.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) return newError('Adresse e-mail invalide.');
    if (p1.length < 6) return newError('Le mot de passe doit faire 6 caractères minimum.');
    if (p1 !== $('#newPwd2').value) return newError('Les deux mots de passe ne correspondent pas.');
    const MSGS = { email_used: 'Cette adresse e-mail est déjà utilisée.', invalid_email: 'Adresse e-mail invalide.', tooshort: 'Le mot de passe doit faire 6 caractères minimum.', denied: 'Ce profil est déjà protégé : connecte-toi avec son mot de passe.' };
    let shown = name;                                                           // nom affiché : le serveur ajoute l'initiale du nom si le prénom est déjà pris
    try {
      const r = await (claiming ? catalogue.claimUser : catalogue.createUser)({ prenom: name, nom: family, email, password: p1 });
      if (r.result !== 'success') return newError(MSGS[r.result] || 'Création impossible, réessayez.');
      if (r.nom) shown = noAcc(r.nom);
    } catch { return newError('Création impossible, réessayez.'); }
    const known = S.members.find(m => m.name === shown);
    if (known) known.protege = true; else S.members.push({ name: shown, admin: false, protege: true });
    S.members.sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
    $('#newDialog').close(); enter(shown, !!known?.admin); toast(claiming ? `Profil finalisé, bienvenue ${shown} !` : shown !== name ? `Bienvenue ! Ton profil s'appelle « ${shown} » car « ${name} » existait déjà.` : `Bienvenue ${shown} !`);
  };
  registerActions({ 'login-prompt': askWho });
}
