// Admin > Calendrier : créer et supprimer des sessions.
import { S } from '../../core/state.js';
import { $, esc } from '../../core/dom.js';
import { registerActions, toast } from '../../core/ui.js';
import { club } from '../../api/index.js';
import { SESSION_TYPES, sortSessions } from '../../domain/sessions.js';
import { dateBox, typePill, icon } from '../../components/ui.js';
import { reloadClub } from '../../controllers/club.js';
import { demoNote } from '../sessions.js';

export function renderCalendar(el) {
  el.innerHTML = demoNote() + `<div class="ss-grid2 admin"><div class="card ss-stack"><span class="ss-label">Sessions programmées</span>
    ${sortSessions(S.club.sessions).map(s => `<div class="ss-item">${dateBox(s.date, true)}<span class="ss-mid"><b>${esc(s.title)}</b><span class="ss-line">${typePill(s.type)}<span class="muted">${s.attendees.length} / ${s.cap} inscrits</span></span></span>
      <button class="btn sm" data-act="session-del" data-id="${s.id}" aria-label="Supprimer ${esc(s.title)}">${icon('trash')}</button></div>`).join('') || '<p class="muted">Aucune session.</p>'}</div>
    <div class="card ss-form" id="newSession"><span class="ss-label">Nouvelle session</span>
    <label class="ss-f">Titre<input id="ns-t" value="Soirée jeux"></label>
    <div class="ss-row2"><label class="ss-f">Type<select id="ns-y">${SESSION_TYPES.map(t => `<option>${esc(t)}</option>`).join('')}</select></label><label class="ss-f">Capacité maximale<input id="ns-c" type="number" min="2" value="24"></label></div>
    <div class="ss-row2 three"><label class="ss-f">Date<input id="ns-d" type="date"></label><label class="ss-f">Début<input id="ns-a" value="19h"></label><label class="ss-f">Fin<input id="ns-b" value="22h"></label></div>
    <label class="ss-f">Lieu<input id="ns-l" value="MJC Lou Regain, Coudoux"></label>
    <button class="btn primary" data-act="session-create" style="align-self:flex-end">${icon('plus')} Créer la session</button></div></div>`;
}
export function initCalendar() {
  registerActions({
    'session-create': async () => {
      const v = id => $('#' + id).value.trim();
      if (!v('ns-d')) return toast('Choisis une date.');
      const r = await club.createSession({ title: v('ns-t') || 'Soirée jeux', type: v('ns-y'), lieu: v('ns-l'), date: v('ns-d'), h1: v('ns-a'), h2: v('ns-b'), cap: Math.max(2, +v('ns-c') || 24), note: '' });
      if (r.result === 'denied') return toast('Accès refusé : reconnecte-toi en admin.');
      if (r.result !== 'success') return toast('Création impossible.');
      toast('Session créée.'); reloadClub();
    },
    'session-del': async el => { const r = await club.deleteSession(+el.dataset.id); if (r.result !== 'success') return toast(r.result === 'denied' ? 'Accès refusé : reconnecte-toi en admin.' : 'Suppression impossible.'); toast('Session supprimée.'); reloadClub(); },
  });
}
