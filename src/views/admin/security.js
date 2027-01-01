// Admin > Sécurité : changer son mot de passe (vérifié côté serveur).
import { S } from '../../core/state.js';
import { $ } from '../../core/dom.js';
import { registerActions, toast } from '../../core/ui.js';
import { catalogue } from '../../api/index.js';
import { setAdminPassword } from '../../controllers/auth.js';

export function renderSecurity(el) {
  el.innerHTML = `<div class="card admincard"><h2><i class="fa-solid fa-shield-halved"></i> Espace Administrateur</h2>
    <p class="muted">Gestion de la sécurité de votre compte administrateur.</p>
    <div class="pwform"><h3><i class="fa-solid fa-key"></i> Modifier mon mot de passe admin</h3>
    <div><label for="oldPwd">Ancien mot de passe</label><input id="oldPwd" type="password" autocomplete="current-password"></div>
    <div><label for="newPwd">Nouveau mot de passe (6 caractères min.)</label><input id="newPwd" type="password" autocomplete="new-password"></div>
    <div><label for="confPwd">Confirmer le nouveau mot de passe</label><input id="confPwd" type="password" autocomplete="new-password"></div>
    <button class="btn danger" data-act="pw-change">Mettre à jour le mot de passe</button></div></div>`;
}
export function initSecurity() {
  registerActions({ 'pw-change': async () => {
    if (!S.admin) return;
    const o = $('#oldPwd').value, n = $('#newPwd').value, c = $('#confPwd').value;
    if (n !== c) return toast('Les nouveaux mots de passe ne correspondent pas.');
    if (n.length < 6) return toast('6 caractères minimum.');
    try {
      const r = await catalogue.updatePassword(S.user, o, n);
      if (r.result === 'success') { setAdminPassword(n); ['oldPwd', 'newPwd', 'confPwd'].forEach(id => { $('#' + id).value = ''; }); toast('Mot de passe mis à jour.'); }
      else if (r.result === 'denied') toast('Ancien mot de passe incorrect.');
      else toast('Mise à jour refusée.');
    } catch { toast('Erreur réseau, réessayez.'); }
  } });
}
