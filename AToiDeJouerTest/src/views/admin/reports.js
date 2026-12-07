// Admin > Signalements de matériel (pièce manquante ou abîmée).
import { S } from '../../core/state.js';
import { esc } from '../../core/dom.js';
import { registerActions, toast } from '../../core/ui.js';
import { club } from '../../api/index.js';
import { reloadClub } from '../../controllers/club.js';
import { demoNote } from '../sessions.js';

export function renderReports(el) {
  el.innerHTML = demoNote() + `<div class="card ss-stack"><span class="ss-label">Pièces manquantes ou abîmées</span>${S.club.reports.length ? S.club.reports.map(r => `<div class="ss-item"><span class="ss-mid"><b>${esc(r.gameTitle)}</b><span class="muted">${esc(r.txt)} · signalé par ${esc(r.who)}</span></span><button class="btn sm" data-act="report-done" data-id="${r.id}">Traité</button></div>`).join('') : '<p class="muted">Aucun signalement.</p>'}</div>`;
}
export function initReports() { registerActions({ 'report-done': async el => { await club.resolveReport(+el.dataset.id); toast('Signalement traité.'); reloadClub(); } }); }
