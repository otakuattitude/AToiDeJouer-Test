// Actions de la vie du club : participer à une soirée, rejoindre une table, devenir expliqueur, signaler du matériel.
import { S, gameByKey, isGuest } from '../core/state.js';
import { toast, requestRender, registerActions, copyText } from '../core/ui.js';
import { club } from '../api/index.js';
import { whatsappMessage, icsFor } from '../domain/sessions.js';
import { needLogin } from './auth.js';
import { openTableForm } from '../views/tableForm.js';
import { copyGameLink } from '../views/fiche.js';

export const reloadClub = async () => { S.club = await club.load(S.games); requestRender(); };
/** Exécute une action du club puis recharge les données. Refuse poliment les invités. */
async function run(fn, okMsg) {
  if (isGuest()) return needLogin();
  try {
    const r = await fn();
    if (r && r.result && r.result !== 'success') toast(r.result === 'full' ? 'Plus de place.' : 'Action impossible.');
    else if (okMsg) toast(okMsg);
  } catch { toast('Erreur réseau, réessayez.'); }
  await reloadClub();
}
const sessionOf = id => S.club.sessions.find(s => s.id === id);

export function initClub() {
  registerActions({
    'session-open': el => { S.tab = 'sessions'; S.sid = +el.dataset.sid; requestRender(); scrollTo(0, 0); },
    'session-back': () => { S.sid = null; requestRender(); },
    rsvp: el => { const [id, status] = el.dataset.v.split(':'); return run(() => club.setAttendance(+id, S.user, status), { in: 'Inscrit à la soirée.', out: 'Désinscrit.', maybe: 'Noté : peut-être.' }[status]); },
    'table-join': el => run(() => club.joinTable(+el.dataset.id, S.user), 'Tu es inscrit à la table.'),
    'table-leave': el => run(() => club.leaveTable(+el.dataset.id, S.user), 'Tu as quitté la table.'),
    'table-wait': el => run(() => club.toggleWait(+el.dataset.id, S.user), 'Liste d\'attente mise à jour.'),
    'table-new': el => isGuest() ? needLogin() : openTableForm(+el.dataset.sid || undefined, el.dataset.key),
    'table-wa': el => { const t = S.club.tables.find(x => x.id === +el.dataset.id); copyText(whatsappMessage(t, sessionOf(t.sid), gameByKey(t.gameKey)), 'Annonce copiée : colle-la dans WhatsApp.'); },
    'fiche-link': el => copyGameLink(el.dataset.key),
    'master': el => run(() => club.toggleExplainer(el.dataset.key, S.user), 'Liste des expliqueurs mise à jour.'),
    'report': el => run(() => club.addReport({ gameKey: el.dataset.key, gameTitle: gameByKey(el.dataset.key).title, who: S.user, txt: 'Pièce manquante ou abîmée (à vérifier).' }), 'Signalement envoyé au bureau.'),
    ics: el => {
      const s = sessionOf(+el.dataset.id), url = URL.createObjectURL(new Blob([icsFor(s)], { type: 'text/calendar' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: `soiree-${s.date}.ics` }); a.click(); URL.revokeObjectURL(url);
    },
  });
}
export { run as runClub };
