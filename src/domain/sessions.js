// Règles de la vie du club : dates, places, annonce WhatsApp, export agenda. Aucune dépendance au DOM.
export const SESSION_TYPES = ['Soirée classique', 'JDR · D&D', 'Événement spécial'];
export const MODES = { explain: "Je connais et j'explique les règles", discover: 'On découvre les règles ensemble' };

const D = iso => new Date(iso + 'T12:00:00Z');
/** Morceaux de date en français pour l'affichage (VEN / 11 / DÉC, « vendredi 11 décembre »…). */
export function dateParts(iso) {
  const d = D(iso), o = { timeZone: 'UTC' };
  return {
    w: d.toLocaleDateString('fr-FR', { ...o, weekday: 'short' }).replace('.', '').toUpperCase(),
    d: d.getUTCDate(),
    m: d.toLocaleDateString('fr-FR', { ...o, month: 'short' }).replace('.', '').toUpperCase(),
    long: d.toLocaleDateString('fr-FR', { ...o, weekday: 'long', day: 'numeric', month: 'long' }),
    short: d.toLocaleDateString('fr-FR', { ...o, weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, ''),
  };
}
export const sortSessions = list => [...list].sort((a, b) => a.date.localeCompare(b.date));
export const placesLeft = t => t.total - t.players.length;
export const isFull = s => s.attendees.length >= s.cap;

const siteLink = () => (typeof location !== 'undefined' && location.origin !== 'null' ? location.origin + location.pathname : '');
export function whatsappMessage(table, session, game) {
  const left = placesLeft(table), p = dateParts(session.date);
  const places = left > 0 ? `${left} place${left > 1 ? 's' : ''} libre${left > 1 ? 's' : ''} sur ${table.total}` : 'Complète';
  return `Table ouverte ${p.long} !\n${game ? game.title : table.gameTitle} · ${table.heure}\n${places}${table.note ? '\n' + table.note : ''}\nJe m'inscris sur le site : ${siteLink()}#session-${session.id}`;
}

/** Contenu d'un fichier .ics (agenda) pour une session. Heures lues dans « 19h » / « 22h30 ». */
export function icsFor(s) {
  const hm = h => { const m = /(\d{1,2})\s*h\s*(\d{2})?/i.exec(h || ''); return m ? [+m[1], +(m[2] || 0)] : [19, 0]; };
  const stamp = (iso, [h, mi]) => iso.replace(/-/g, '') + 'T' + String(h).padStart(2, '0') + String(mi).padStart(2, '0') + '00';
  const esc = t => String(t).replace(/[,;\\]/g, m => '\\' + m).replace(/\n/g, '\\n');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//A toi de jouer//FR', 'BEGIN:VEVENT', `UID:session-${s.id}@atoidejouer`,
    `DTSTART;TZID=Europe/Paris:${stamp(s.date, hm(s.h1))}`, `DTEND;TZID=Europe/Paris:${stamp(s.date, hm(s.h2 === 'minuit' ? '23h59' : s.h2))}`,
    `SUMMARY:${esc(s.title)}`, `LOCATION:${esc(s.lieu)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
