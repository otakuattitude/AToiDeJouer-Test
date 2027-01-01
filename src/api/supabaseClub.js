// Vie du club sur Supabase. Même contrat que demoClub.js / sheetsClub.js : les écrans ne voient aucune différence.
import { rpc } from './supabaseRpc.js';

let authFn = () => ({});                                  // fournit { username, password } pour les actions admin (branché dans main.js)
const admin = () => { const a = authFn(); return { p_nom: a.username || '', p_mdp: a.password || '' }; };

export const supabaseClub = {
  isDemo: false,
  setAuth(fn) { authFn = fn; },
  async load() {
    const c = await rpc('club_lire');
    if (!c || !Array.isArray(c.sessions)) throw new Error('NOCLUB');
    return { sessions: c.sessions, tables: c.tables || [], explainers: c.explainers || {}, reports: c.reports || [] };
  },
  setAttendance: (sid, user, status) => rpc('club_inscription', { p_membre: user, p_session: sid, p_statut: status }),
  createSession: d => rpc('club_creer_session', { ...admin(), p_jour: d.date, p_titre: d.title, p_type: d.type, p_lieu: d.lieu, p_debut: d.h1, p_fin: d.h2, p_capacite: d.cap, p_note: d.note || '' }),
  updateSession: (sid, d) => rpc('club_modifier_session', { ...admin(), p_id: sid, p_jour: d.date, p_titre: d.title, p_type: d.type, p_lieu: d.lieu, p_debut: d.h1, p_fin: d.h2, p_capacite: d.cap, p_note: d.note || '' }),
  deleteSession: sid => rpc('club_supprimer_session', { ...admin(), p_id: sid }),
  createTable: d => rpc('club_creer_table', { p_membre: d.who, p_session: d.sid, p_jeu_cle: d.gameKey, p_jeu_titre: d.gameTitle, p_heure: d.heure, p_places: d.total, p_mode: d.mode, p_boite: !!d.box, p_note: d.note || '' }),
  joinTable: (tid, user) => rpc('club_rejoindre_table', { p_membre: user, p_table: tid }),
  leaveTable: (tid, user) => rpc('club_quitter_table', { p_membre: user, p_table: tid }),
  toggleWait: (tid, user) => rpc('club_attente_table', { p_membre: user, p_table: tid }),
  toggleExplainer: (gameKey, user) => rpc('club_expliqueur', { p_membre: user, p_jeu: gameKey }),
  addReport: r => rpc('club_signaler', { p_membre: r.who, p_jeu_cle: r.gameKey, p_jeu_titre: r.gameTitle, p_texte: r.txt }),
  resolveReport: id => rpc('club_traiter_signalement', { ...admin(), p_id: id }),
};
