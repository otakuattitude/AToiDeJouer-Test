// Onglet Catalogue : recherche, filtres, affichage grille / liste. Le squelette est dessiné une fois, seuls les résultats se redessinent.
import { S } from '../core/state.js';
import { $, $$, esc, keyOf } from '../core/dom.js';
import { pref } from '../core/dom.js';
import { registerActions } from '../core/ui.js';
import { gamesHtml } from '../components/games.js';
import { fitsPlayers } from '../domain/games.js';

const NO_FILTERS = { q: '', amb: '', duree: '', niveau: '', mode: '', format: '', joueurs: '', expl: '' };

const SKELETON = `
<div class="card" id="filtersCard">
  <div class="searchrow">
    <div class="searchbox"><i class="fa-solid fa-search"></i><input id="search" type="search" placeholder="Rechercher un jeu (ex : Catane, Codenames…)" aria-label="Recherche"></div>
    <button id="filterToggle" class="btn" data-act="filters-toggle" aria-expanded="false" aria-controls="filterSelects"><i class="fa-solid fa-sliders"></i> Filtres <span id="filterBadge" class="fbadge" hidden></span></button>
    <button id="resetFilters" class="btn blue" data-act="filters-reset"><i class="fa-solid fa-rotate-right"></i> Réinitialiser</button>
  </div>
  <div class="selects" id="filterSelects">
    <select id="fAmbiance" aria-label="Ambiance"></select><select id="fDuree" aria-label="Durée"></select><select id="fNiveau" aria-label="Niveau"></select>
    <select id="fMode" aria-label="Mode"></select><select id="fFormat" aria-label="Format"></select>
    <select id="fJoueurs" aria-label="Nombre de joueurs"></select><select id="fExpl" aria-label="Expliqueur"></select>
  </div>
</div>
<div class="card viewbar">
  <span class="vtitle">Affichage du catalogue</span>
  <div class="seg" role="group" aria-label="Type d'affichage">
    <button class="vbtn" data-act="view" data-view="grid"><i class="fa-solid fa-border-all"></i> Grille (Tuiles)</button>
    <button class="vbtn" data-act="view" data-view="list"><i class="fa-solid fa-list"></i> Liste (Tableau)</button>
  </div>
</div>
<div id="catalogue"></div>`;

const FIELDS = { search: 'q', fAmbiance: 'amb', fDuree: 'duree', fNiveau: 'niveau', fMode: 'mode', fFormat: 'format', fJoueurs: 'joueurs', fExpl: 'expl' };

function fill(sel, label, values, current) {
  const v = [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }));
  $(sel).innerHTML = `<option value="">${label}</option>` + v.map(x => `<option value="${esc(x)}"${x === current ? ' selected' : ''}>${esc(x)}</option>`).join('');
}
function mount(el) {
  el.innerHTML = SKELETON;
  const G = S.games, f = S.filters;
  fill('#fAmbiance', 'Ambiance (Toutes)', G.flatMap(g => g.amb), f.amb); fill('#fDuree', 'Durée (Toutes)', G.map(g => g.duree), f.duree);
  fill('#fNiveau', 'Niveau (Tous)', G.map(g => g.niveau), f.niveau); fill('#fMode', 'Mode (Tous)', G.flatMap(g => g.modes), f.mode);
  fill('#fFormat', 'Format (Tous)', G.flatMap(g => g.formats), f.format);
  $('#fJoueurs').innerHTML = '<option value="">Joueurs (Tous)</option>' + [1, 2, 3, 4, 5, 6, 7, 8].map(n => `<option value="${n}"${String(n) === f.joueurs ? ' selected' : ''}>${n} joueur${n > 1 ? 's' : ''}${n === 8 ? ' et +' : ''}</option>`).join('');
  $('#fExpl').innerHTML = `<option value="">Expliqueur (Indifférent)</option><option value="oui"${f.expl === 'oui' ? ' selected' : ''}>Avec un expliqueur au club</option>`;
  $('#search').value = f.q;
}
export function filteredGames() {
  const { q, amb, duree, niveau, mode, format, joueurs, expl } = S.filters, k = keyOf(q), ex = S.club.explainers || {};
  return S.games.filter(g => (!k || g.key.includes(k)) && (!amb || g.amb.includes(amb)) && (!duree || g.duree === duree) && (!niveau || g.niveau === niveau) && (!mode || g.modes.includes(mode)) && (!format || g.formats.includes(format)) && (!joueurs || fitsPlayers(g, +joueurs)) && (!expl || (ex[g.key] || []).length > 0));
}
export function renderCatalogue(el) {
  if (!$('#filtersCard', el)) mount(el);
  if (S.loadError) { $('#catalogue').innerHTML = S.loadError; return; }
  const list = filteredGames(), nf = Object.entries(S.filters).filter(([k, v]) => k !== 'q' && v).length;
  $('#navCount').textContent = list.length;
  $('#filterBadge').textContent = nf; $('#filterBadge').hidden = !nf;
  $$('.vbtn').forEach(b => b.classList.toggle('active', b.dataset.view === S.view));
  $('#catalogue').innerHTML = gamesHtml(list, S.view);
}
export function initCatalogue(redraw) {
  document.addEventListener('input', e => { const k = FIELDS[e.target.id]; if (k) { S.filters[k] = e.target.value; redraw(); } });
  registerActions({
    view: el => { S.view = el.dataset.view; pref.set('ludo_view', S.view); redraw(); },
    'filters-reset': () => { S.filters = { ...NO_FILTERS }; $('#search').value = ''; $$('#filterSelects select').forEach(s => { s.value = ''; }); redraw(); },
    'filters-toggle': el => { const o = $('#filtersCard').classList.toggle('filters-open'); el.setAttribute('aria-expanded', o); },
  });
}
