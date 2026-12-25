/* ============================================================
   leGuideTO — services.js
   Map of services in French: organizations, French-language schools, libraries.
   Data: /data/services.json — schools: Ontario Ministry of Education (2024–2025),
   libraries: Toronto Public Library, organizations: their own websites.
   ============================================================ */
(function () {
  'use strict';
  var bloc = document.getElementById('services');
  if (!bloc || !window.LG || !window.L) return;
  var tr = LG.tr, el = LG.el;
  var CAT = [
    { k: 'aide', fr: 'Nouveaux arrivants', en: 'Newcomers', c: '#d3202c' }, { k: 'emploi', fr: 'Emploi', en: 'Employment', c: '#e07b00' },
    { k: 'famille', fr: 'Familles', en: 'Families', c: '#d9488f' }, { k: 'ecole', fr: 'Écoles en français', en: 'French-language schools', c: '#2272c3' },
    { k: 'etudes', fr: 'Collège et université', en: 'College and university', c: '#0c8a8a' }, { k: 'culture', fr: 'Culture', en: 'Culture', c: '#8a5bd1' }, { k: 'biblio', fr: 'Bibliothèques', en: 'Libraries', c: '#1f8a4c' }
  ], PAR = {};
  CAT.forEach(function (c) { PAR[c.k] = c; });
  var D = null, filtre = null, choix = null;
  var boutons = el('div', { 'class': 'couches', role: 'group', 'aria-label': 'Services' });
  var div = el('div', { 'class': 'lg-carte', role: 'application', 'aria-label': 'Carte des services en français / Map of services in French' }), pan = el('div', { 'class': 'carte-panneau defile', 'aria-live': 'polite' });
  bloc.appendChild(boutons);
  bloc.appendChild(el('div', { 'class': 'carte-grille' }, [el('div', { 'class': 'carte-gauche' }, div), pan]));
  var map = LG.carte(div).setView([43.705, -79.385], 11), points = L.layerGroup().addTo(map), rendu = L.canvas({ tolerance: 8, padding: 0.3 });

  function visibles() { return D.filter(function (s) { return !filtre || s.c === filtre; }); }
  function dessiner() {
    points.clearLayers();
    visibles().concat(choix ? [choix] : []).forEach(function (s) {
      L.circleMarker([s.la, s.lo], { renderer: rendu, radius: s === choix ? 11 : 7.5, color: '#fff', weight: 2, fillColor: PAR[s.c].c, fillOpacity: 1 }).on('click', function (e) { L.DomEvent.stop(e); choisir(s, false); }).addTo(points);
    });
    map.lgEtiquettes.refaire();
  }
  function fiche(s) {
    return [el('span', { 'class': 'etiquette', style: 'color:' + PAR[s.c].c }, tr(PAR[s.c].fr, PAR[s.c].en)), el('h3', {}, s.n), el('p', {}, tr(s.f, s.e)), el('p', {}, s.a),
      s.t ? el('p', {}, el('a', { href: 'tel:+' + (s.t[1] === '-' ? '' : '1') + s.t.replace(/-/g, '') }, s.t)) : null,
      el('p', {}, el('a', { href: 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent((s.c === 'ecole' ? 'École ' : '') + s.n + ', ' + s.a + ', Toronto'), target: '_blank', rel: 'noopener' }, tr('Itinéraire', 'Directions'))),
      el('p', {}, el('a', { href: s.w, target: '_blank', rel: 'noopener' }, tr('Site web', 'Website'))),
      el('button', { type: 'button', 'class': 'lien', clic: function () { choisir(null); } }, tr('Voir toute la liste', 'See the whole list'))];
  }
  function panneau() {
    pan.innerHTML = '';
    if (choix) { fiche(choix).forEach(function (x) { if (x) pan.appendChild(x); }); pan.scrollTop = 0; return; }
    CAT.forEach(function (c) {
      var L_ = visibles().filter(function (s) { return s.c === c.k; });
      if (!L_.length) return;
      pan.appendChild(el('h4', {}, [el('i', { 'class': 'rond', style: 'background:' + c.c }), tr(c.fr, c.en)]));
      pan.appendChild(el('ul', { 'class': 'stations' }, L_.map(function (s) { return el('li', {}, el('button', { type: 'button', 'class': 'lien', clic: function () { choisir(s); } }, s.n)); })));
    });
  }
  function choisir(s, bouger) {
    choix = s; dessiner(); panneau();
    if (s && bouger !== false) map.setView([s.la, s.lo], Math.max(map.getZoom(), 14.5));
    if (!s) cadrer();
  }
  function cadrer() { var v = visibles(); if (v.length > 1) map.fitBounds(L.latLngBounds(v.map(function (s) { return [s.la, s.lo]; })), { padding: [34, 34], maxZoom: 14 }); else if (v.length) map.setView([v[0].la, v[0].lo], 14.5); }
  function textes() {
    boutons.innerHTML = '';
    [{ k: null, fr: 'Tout', en: 'All' }].concat(CAT).forEach(function (c) { boutons.appendChild(el('button', { type: 'button', 'class': 'couche-btn', 'aria-pressed': String(filtre === c.k), clic: function () { filtre = c.k; choix = null; textes(); dessiner(); panneau(); cadrer(); } }, [c.c ? el('i', { 'class': 'rond', style: 'background:' + c.c }) : null, tr(c.fr, c.en)])); });
  }
  LG.charger('/data/services.json').then(function (d) {
    D = d;
    map.lgEtiquettes.ajouter(1, function () { return (choix ? [choix] : []).concat(visibles().filter(function (s) { return s !== choix; })).map(function (s) { return { lat: s.la, lng: s.lo, texte: s.n, cls: 'lg-station' + (s === choix ? ' fort' : ''), taille: s === choix ? 14 : 12, ecart: s === choix ? 15 : 11 }; }); });
    map.on('click', function () { if (choix) { choix = null; dessiner(); panneau(); } });
    textes(); dessiner(); panneau(); cadrer();
  }).catch(function () { pan.textContent = tr('La carte n’est pas disponible pour le moment. Voir l’annuaire.', 'The map is not available right now. See the directory.'); });
  LG.surLangue(function () { if (D && document.contains(bloc)) { textes(); panneau(); } });
})();
