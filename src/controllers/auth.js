// Connexion : un seul formulaire « Se connecter » (e-mail + mot de passe), création de compte, déconnexion. Les fenêtres sont dans index.html.
// Le site s'ouvre sans rien demander : sans connexion on consulte le catalogue (lecture seule).
import { S } from '../core/state.js';
import { $, noAcc } from '../core/dom.js';
import { toast, requestRender, registerActions } from '../core/ui.js';
import { catalogue } from '../api/index.js';

let sessionPw = '';                                     // le mot de passe reste en mémoire le temps de la visite, jamais stocké (il sert à re-vérifier les actions admin)
export const adminPassword = () => sessionPw;
export const setAdminPassword = pw => { sessionPw = pw; };
const LEGACY = !catalogue.claimUser;                    // ancien système (Google Sheet) : seuls les admins ont un mot de passe
export const askWho = () => openLogin();
export function needLogin() { toast('Connecte-toi pour noter ou participer.'); openLogin(); }

export function renderProfiles() {
  $('#profileBtn').innerHTML = S.user ? '' : '<i class="fa-solid fa-right-to-bracket"></i> Se connecter';
  if (S.user) $('#profileBtn').textContent = S.user;
  $('#profileTiny').textContent = S.user ? 'Connecté' : 'Bienvenue';
  $('#logoutBtn').hidden = !S.user;
}
export function enter(name, admin) {
  S.chosen = true; S.user = name; S.admin = admin; if (!admin) sessionPw = '';
  renderProfiles(); requestRender();
}
function logout() { sessionPw = ''; enter('', false); toast('Tu es déconnecté.'); }

function openLogin() { $('#loginId').value = ''; $('#loginPwd').value = ''; $('#loginError').hidden = true; $('#loginId').placeholder = LEGACY ? 'Ton prénom' : 'Adresse e-mail (ou prénom)'; $('#loginId').type = 'text'; $('#loginDialog').showModal(); $('#loginId').focus(); }
const loginError = m => { $('#loginError').textContent = m; $('#loginError').hidden = false; };

let claiming = false;
function showNewDialog(claim = '', email = '') {
  claiming = !!claim;
  ['newFamily', 'newEmail', 'newPwd1', 'newPwd2'].forEach(id => { $('#' + id).value = ''; });
  $('#newEmail').value = email; $('#newName').value = claim; $('#newName').readOnly = claiming; $('#newError').hidden = true;
  $('#newTitle').innerHTML = claiming ? '<i class="fa-solid fa-user-check"></i> Finaliser mon profil' : '<i class="fa-solid fa-user-plus"></i> Créer un compte';
  $('#newHint').textContent = claiming ? 'Ton profil existe déjà : complète tes informations et choisis un mot de passe pour le protéger.' : 'Ton prénom sert de nom de profil sur le site. Ton nom et ton e-mail ne sont visibles que de l\'association.';
  $('#newOk').textContent = claiming ? 'Valider' : 'Créer';
  $('#newDialog').showModal(); (claiming ? $('#newFamily') : $('#newName')).focus();
}
const newError = msg => { $('#newError').textContent = msg; $('#newError').hidden = false; };
const finishNew = () => { $('#newDialog').close(); };

export function initAuth() {
  $('#profileBtn').onclick = () => { if (!S.user) openLogin(); else document.querySelector('[data-tab=profile]')?.click(); };
  $('#logoutBtn').onclick = logout;
  $('#loginCancel').onclick = () => $('#loginDialog').close();
  $('#loginNew').onclick = () => { $('#loginDialog').close(); showNewDialog(); };
  $('#loginForm').onsubmit = async e => {
    e.preventDefault();
    const id = $('#loginId').value.trim(), pw = $('#loginPwd').value;
    if (LEGACY) {                                       // ancien système : on tape son prénom ; pas de mot de passe sauf pour les admins
      const m = S.members.find(x => x.name.toLowerCase() === noAcc(id).toLowerCase());
      if (!m) return loginError('Profil inconnu.');
      if (!m.admin) { $('#loginDialog').close(); enter(m.name, false); toast(`Bonjour ${m.name} !`); return; }
    }
    let r;
    try { r = await catalogue.login(id, pw); } catch { return loginError('Connexion au serveur impossible.'); }
    if (r.result === 'claim') { $('#loginDialog').close(); return showNewDialog(noAcc(r.nom), id.includes('@') ? id : ''); }        // ancien profil sans mot de passe
    if (r.result === 'locked') return loginError('Trop d\'essais : réessaie dans 15 minutes.');
    if (r.result !== 'success') { $('#loginPwd').select(); return loginError(LEGACY ? 'Mot de passe incorrect.' : 'E-mail ou mot de passe incorrect.'); }
    const name = noAcc(r.nom || id);
    sessionPw = pw; $('#loginDialog').close(); enter(name, r.admin === true); toast(`Bonjour ${name} !`);
  };
  $('#newCancel').onclick = () => $('#newDialog').close();
  $('#newForm').onsubmit = async e => {
    e.preventDefault();
    const name = noAcc($('#newName').value), family = $('#newFamily').value.trim(), email = $('#newEmail').value.trim(), p1 = $('#newPwd1').value;
    if (!name || !family) return newError('Renseigne ton prénom et ton nom.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) return newError('Adresse e-mail invalide.');
    if (p1.length < 6) return newError('Le mot de passe doit faire 6 caractères minimum.');
    if (p1 !== $('#newPwd2').value) return newError('Les deux mots de passe ne correspondent pas.');
    const MSGS = { email_used: 'Cette adresse e-mail est déjà utilisée : connecte-toi avec elle.', invalid_email: 'Adresse e-mail invalide.', tooshort: 'Le mot de passe doit faire 6 caractères minimum.', denied: 'Ce profil est déjà protégé : connecte-toi avec son mot de passe.' };
    let shown = name;                                                           // nom affiché : le serveur ajoute l'initiale du nom si le prénom est déjà pris
    try {
      const r = await (claiming ? catalogue.claimUser : catalogue.createUser)({ prenom: name, nom: family, email, password: p1 });
      if (r.result !== 'success') return newError(MSGS[r.result] || 'Création impossible, réessayez.');
      if (r.nom) shown = noAcc(r.nom);
    } catch { return newError('Création impossible, réessayez.'); }
    const known = S.members.find(m => m.name === shown);
    if (known) known.protege = true; else S.members.push({ name: shown, admin: false, protege: true });
    S.members.sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
    sessionPw = p1; finishNew(); enter(shown, !!known?.admin);
    toast(claiming ? `Profil finalisé, bienvenue ${shown} !` : shown !== name ? `Bienvenue ! Ton profil s'appelle « ${shown} » car « ${name} » existait déjà.` : `Bienvenue ${shown} !`);
  };
  registerActions({ 'login-prompt': openLogin });
}
