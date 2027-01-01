// Profils : choix du profil, mot de passe admin, création de profil. Les 3 fenêtres sont dans index.html.
import { S } from '../core/state.js';
import { $, $$, esc, noAcc } from '../core/dom.js';
import { toast, requestRender, registerActions } from '../core/ui.js';
import { catalogue } from '../api/index.js';

let pending = '', sessionPw = '';                       // le mot de passe admin reste en mémoire le temps de la session, jamais stocké
export const adminPassword = () => sessionPw;
export const setAdminPassword = pw => { sessionPw = pw; };
export const askWho = () => $('#pickDialog').showModal();
export function needLogin() { toast('Choisis ton profil pour noter ou participer.'); askWho(); }

export function renderProfiles() {
  const opts = S.members.map(m => `<option value="${esc(m.name)}">${esc(m.name)}${m.admin ? ' (admin)' : ''}</option>`).join('');
  $('#profileSelect').innerHTML = '<option value="__guest__">Invité (lecture seule)</option>' + opts + '<option value="__new__">+ Créer mon profil…</option>';
  $('#profileSelect').value = S.user || '__guest__'; $('#pickSelect').innerHTML = opts;
}
export function enter(name, admin) {
  S.chosen = true; S.user = name; S.admin = admin; if (!admin) sessionPw = '';
  renderProfiles(); requestRender();
}
function selectProfile(name) {
  const m = S.members.find(x => x.name === name); if (!m) return;
  if (m.admin) { pending = name; $('#pwUser').textContent = name; $('#pwInput').value = ''; $('#pwError').hidden = true; $('#pwDialog').showModal(); $('#pwInput').focus(); }
  else enter(name, false);
}
const backFromDialog = () => { if (!S.chosen) askWho(); else renderProfiles(); };
const showNewDialog = () => { $('#newName').value = ''; $('#newError').hidden = true; $('#newDialog').showModal(); };
const newError = msg => { $('#newError').textContent = msg; $('#newError').hidden = false; };

export function initAuth() {
  $('#pickDialog').addEventListener('cancel', e => { e.preventDefault(); $('#pickDialog').close(); if (!S.chosen) enter('', false); });   // Échap = continuer en invité
  $('#pickGuest').onclick = () => { $('#pickDialog').close(); enter('', false); };
  $('#pickForm').onsubmit = e => { e.preventDefault(); $('#pickDialog').close(); selectProfile($('#pickSelect').value); };
  $('#pickNew').onclick = () => { $('#pickDialog').close(); showNewDialog(); };
  $('#profileSelect').onchange = e => {
    if (e.target.value === '__guest__') enter('', false);
    else if (e.target.value === '__new__') showNewDialog();
    else selectProfile(e.target.value);
  };
  $('#pwCancel').onclick = () => { $('#pwDialog').close(); backFromDialog(); };
  $('#pwDialog').addEventListener('cancel', () => setTimeout(backFromDialog));
  $('#pwForm').onsubmit = async e => {
    e.preventDefault();
    const pw = $('#pwInput').value;
    let ok = false;
    try { ok = await catalogue.login(pending, pw); } catch { toast('Connexion au serveur impossible.'); return; }
    if (ok) { sessionPw = pw; $('#pwDialog').close(); enter(pending, true); }
    else { $('#pwError').hidden = false; $('#pwInput').select(); }
  };
  $('#newCancel').onclick = () => { $('#newDialog').close(); backFromDialog(); };
  $('#newDialog').addEventListener('cancel', () => setTimeout(backFromDialog));
  $('#newForm').onsubmit = async e => {
    e.preventDefault();
    const name = noAcc($('#newName').value);
    if (!name) return;
    if (S.members.some(m => m.name.toLowerCase() === name.toLowerCase())) return newError('Ce prénom existe déjà.');
    try {
      const r = await catalogue.createUser(name);
      if (r.result === 'exists') return newError('Ce prénom existe déjà.');
      if (r.result !== 'success') throw new Error(r.result);
    } catch { return newError('Création impossible, réessayez.'); }
    S.members.push({ name, admin: false }); S.members.sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
    $('#newDialog').close(); enter(name, false); toast(`Bienvenue ${name} !`);
  };
  registerActions({ 'login-prompt': askWho });
}
