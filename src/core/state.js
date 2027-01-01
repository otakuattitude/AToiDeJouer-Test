// État partagé du site : un seul objet, modifié par les contrôleurs, lu par les vues.
import { pref, isMobile } from './dom.js';

export const S = {
  // données du catalogue (Google Sheet)
  games: [], cats: [], members: [], ratings: {}, wishes: {}, affiche: null, loadError: '',
  // données de la vie du club (sessions, tables…) : voir api/club
  club: { sessions: [], tables: [], explainers: {}, reports: [] }, clubError: '',
  // session de l'utilisateur
  user: '', admin: false, chosen: false,
  // navigation
  tab: 'catalogue',
  sub: { foryou: 'reco', admin: 'affiche' },
  sid: null,                                       // session ouverte dans l'onglet Sessions
  view: pref.get('ludo_view', isMobile() ? 'list' : 'grid'),
  filters: { q: '', amb: '', duree: '', niveau: '', mode: '', format: '', joueurs: '', expl: '' },
};
export const gameByKey = key => S.games.find(g => g.key === key);
export const isGuest = () => !S.user;
