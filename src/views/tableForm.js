// Formulaire « Proposer une table » (fenêtre) avec aperçu de l'annonce WhatsApp.
import { S, gameByKey } from '../core/state.js';
import { $, esc } from '../core/dom.js';
import { openModal, closeModal, toast, copyText, registerActions } from '../core/ui.js';
import { club } from '../api/index.js';
import { sortSessions, dateParts, whatsappMessage, MODES } from '../domain/sessions.js';
import { reloadClub } from '../controllers/club.js';

const val = id => $('#' + id);
function read() {
  const g = gameByKey(val('tf-g').value), t = { sid: +val('tf-s').value, gameKey: g.key, gameTitle: g.title, heure: val('tf-h').value.trim() || '19h',
    total: Math.max(2, +val('tf-n').value || 4), note: val('tf-c').value.trim(), mode: val('tf-m').value, box: val('tf-b').checked, who: S.user, id: 0 };
  return { t, s: S.club.sessions.find(x => x.id === t.sid), g };
}
const preview = () => { const { t, s, g } = read(); val('tf-p').textContent = whatsappMessage({ ...t, players: [S.user] }, s, g); };

function html(sid, key) {
  const sessions = sortSessions(S.club.sessions), s0 = sid || (sessions[0] && sessions[0].id);
  return `<div class="ss-form"><div class="ss-bar"><h2>Proposer une table</h2><button class="ss-close" data-act="modal-close" aria-label="Fermer"><i class="fa-solid fa-xmark"></i></button></div>
    <div class="ss-row2"><label class="ss-f">Session<select id="tf-s">${sessions.map(s => `<option value="${s.id}"${s.id === s0 ? ' selected' : ''}>${dateParts(s.date).short} · ${esc(s.title)}</option>`).join('')}</select></label>
    <label class="ss-f">Heure de lancement<input id="tf-h" value="19h15"></label></div>
    <label class="ss-f">Jeu<select id="tf-g">${S.games.map(g => `<option value="${esc(g.key)}"${g.key === key ? ' selected' : ''}>${esc(g.title)}</option>`).join('')}</select></label>
    <div class="ss-row2"><label class="ss-f">Nombre de joueurs<input id="tf-n" type="number" min="2" max="12" value="4"></label>
    <label class="ss-f">Accompagnement<select id="tf-m">${Object.entries(MODES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label></div>
    <label class="ss-check"><input type="checkbox" id="tf-b" checked> J'apporte ma boîte</label>
    <label class="ss-f">Commentaire (facultatif)<input id="tf-c" maxlength="80" value="Ouvert aux débutants !"></label>
    <div class="ss-stack"><span class="ss-label">Aperçu de l'annonce WhatsApp</span><div class="ss-prev" id="tf-p"></div></div>
    <div class="ss-bar"><button class="btn soft" data-act="table-copy"><i class="fa-brands fa-whatsapp"></i> Copier l'annonce WhatsApp</button><span class="ss-line"><button class="btn" data-act="modal-close">Annuler</button><button class="btn primary" data-act="table-submit"><i class="fa-solid fa-paper-plane"></i> Publier la table</button></span></div></div>`;
}
export function openTableForm(sid, key) {
  if (!S.club.sessions.length) return toast('Aucune session programmée : le bureau doit en créer une.');
  openModal(() => html(sid, key || S.games[0].key), { static: true, label: 'Proposer une table' });
  preview();
}
export function initTableForm() {
  document.addEventListener('input', e => { if (e.target.id?.startsWith('tf-')) preview(); });
  document.addEventListener('change', e => {
    if (e.target.id === 'tf-g') { preview(); }
  });
  registerActions({
    'table-copy': () => { const { t, s, g } = read(); copyText(whatsappMessage({ ...t, players: [S.user] }, s, g), 'Annonce copiée : colle-la dans WhatsApp.'); },
    'table-submit': async () => {
      const { t } = read();
      let r; try { r = await club.createTable(t); } catch { return toast('Erreur réseau, réessayez.'); }
      if (r && r.result !== 'success') return toast('Table non publiée, réessayez.');
      closeModal(); S.tab = 'sessions'; S.sid = t.sid; await reloadClub(); toast('Table publiée. Copie l\'annonce pour le groupe WhatsApp.');
    },
  });
}
