/* ============================================================
   leGuideTO — parcs.js
   City parks, filtered by what a family looks for.
   Data: /data/parcs.json and /data/parcs-formes.json — City of Toronto open data
   (Parks and Recreation Facilities; facilities by location, December 3, 2026; Green Spaces).
   ============================================================ */
(function () {
  'use strict';
  var bloc = document.getElementById('parcs');
  if (!bloc || !window.LG || !window.L) return;
  var tr = LG.tr, el = LG.el;
  var F = [
    { b: 1, fr: 'Jeux pour enfants', en: 'Playground' }, { b: 2, fr: 'Jeux d’eau', en: 'Water play' }, { b: 4, fr: 'Toilettes', en: 'Washroom' },
    { b: 16, fr: 'Stationnement', en: 'Parking' }, { b: 8, fr: 'Eau potable', en: 'Drinking water' }, { b: 32, fr: 'Patinoire extérieure', en: 'Outdoor rink' },
    { b: 128, fr: 'Pique-nique', en: 'Picnic area' }, { b: 256, fr: 'Plage', en: 'Beach' }, { b: 64, fr: 'Chiens sans laisse', en: 'Dogs off leash' }
  ];
  var CARTE_WC = 'https://www.toronto.ca/services-payments/venues-facilities-bookings/booking-city-facilities/washrooms-drinking-water-map/';
  var D = null, masque = 5, choix = null, centre = null, repere = null;

  var champ = el('input', { type: 'text', maxlength: 60, 'aria-label': 'Adresse / Address' }), form = el('form', { 'class': 'carte-form', autocomplete: 'off' }, [champ, el('button', { type: 'submit', 'class': 'btn' }, '')]);
  var pres = el('button', { type: 'button', 'class': 'lien', clic: function () { dit.textContent = tr('Je cherche ta position…', 'Finding your location…'); LG.position().then(aller, function (m) { dit.textContent = m; }); } }), dit = el('p', { 'class': 'carte-reponse', role: 'status', 'aria-live': 'polite' });
  var invite = el('p', { 'class': 'invite' }), boutons = el('div', { 'class': 'couches', role: 'group', 'aria-label': 'Filtres / Filters' });
  var div = el('div', { 'class': 'lg-carte', role: 'application', 'aria-label': 'Carte des parcs / Parks map' }), pan = el('div', { 'class': 'carte-panneau defile', 'aria-live': 'polite' });
  [invite, boutons, form, pres, dit, el('div', { 'class': 'carte-grille' }, [el('div', { 'class': 'carte-gauche' }, div), pan])].forEach(function (x) { bloc.appendChild(x); });
  var map = LG.carte(div).setView([43.705, -79.385], 11);
  bloc.lgCarte = map;
  map.attributionControl.addAttribution('Ville de Toronto');
  map.createPane('formes').style.zIndex = 300;
  map.createPane('parcs').style.zIndex = 450;
  var fond = L.canvas({ pane: 'formes', padding: 0.3 }), dessus = L.canvas({ pane: 'parcs', padding: 0.3, tolerance: 6 }), points = L.layerGroup().addTo(map);

  function garde(p) { return (p[5] & masque) === masque; }
  function visibles() { return D.filter(garde); }
  function loin(p, c) { return Math.hypot((p[2] - c.lng) * 0.723, p[1] - c.lat) * 111320; }
  function metres(m) { return m < 950 ? Math.round(m / 50) * 50 + ' m' : (Math.round(m / 100) / 10).toFixed(1).replace('.', LG.en() ? '.' : ',') + ' km'; }

  function dessiner() {
    points.clearLayers();
    var z = map.getZoom(), r = z < 11.5 ? 4.5 : z < 13 ? 6 : 8;
    D.forEach(function (p) {
      var g = garde(p);
      if (!g && p !== choix) return;
      L.circleMarker([p[1], p[2]], { pane: 'parcs', renderer: dessus, radius: p === choix ? r + 5 : r, color: '#fff', weight: 2, fillColor: p === choix ? '#1a1a1a' : '#1f7a43', fillOpacity: 1 }).on('click', function (e) { L.DomEvent.stop(e); choisir(p, false); }).addTo(points);
    });
    map.lgEtiquettes.refaire();
  }
  function equipements(p) {
    var o = [];
    F.forEach(function (f) {
      if (!(p[5] & f.b)) return;
      if (f.b === 2) { if (p[6] & 1) o.push(tr('Jeux d’eau (splash pad)', 'Splash pad')); if (p[6] & 2) o.push(tr('Pataugeoire', 'Wading pool')); }
      else if (f.b === 32) { if (p[6] & 4) o.push(tr('Patinoire extérieure', 'Outdoor rink')); if (p[6] & 8) o.push(tr('Sentier de glace', 'Skate trail')); }
      else o.push(tr(f.fr, f.en));
    });
    return o;
  }
  function panneau() {
    pan.innerHTML = '';
    function a(x) { pan.appendChild(x); }
    if (choix) {
      var p = choix, e = equipements(p);
      a(el('h3', {}, p[0]));
      if (p[3]) a(el('p', {}, p[3]));
      a(el('h4', {}, tr('Sur place', 'What you will find')));
      a(e.length ? el('ul', {}, e.map(function (x) { return el('li', {}, x); })) : el('p', {}, tr('La Ville n’indique aucun équipement de notre liste.', 'The City lists none of the amenities we track.')));
      if (p[5] & 6) a(el('p', { 'class': 'avis' }, [(p[5] & 2 ? tr('Les jeux d’eau ouvrent l’été. ', 'Water play opens in summer. ') : '') + (p[5] & 4 ? tr('Beaucoup de toilettes ferment l’hiver. ', 'Many washrooms close in winter. ') : ''), el('a', { href: CARTE_WC, target: '_blank', rel: 'noopener' }, tr('Voir ce qui est ouvert, sur le site de la Ville', 'See what is open, on the City website'))]));
      if (p[7]) a(el('p', {}, tr('Station la plus proche : ' + p[7] + ', à environ ' + metres(p[8]) + ' à vol d’oiseau.', 'Nearest station: ' + p[7] + ', about ' + metres(p[8]) + ' away in a straight line.')));
      a(el('p', {}, el('a', { href: 'https://www.toronto.ca/explore-enjoy/parks-recreation/places-spaces/parks-and-recreation-facilities/location/?id=' + p[4], target: '_blank', rel: 'noopener' }, tr('Page du parc sur toronto.ca', 'Park page on toronto.ca'))));
      a(el('p', {}, el('a', { href: 'https://www.google.com/maps/dir/?api=1&destination=' + p[1] + ',' + p[2], target: '_blank', rel: 'noopener' }, tr('Itinéraire', 'Directions'))));
      a(el('p', {}, el('a', { href: '/stationnement#gratuit@' + p[1] + ',' + p[2] }, tr('Voir le stationnement gratuit autour', 'See free parking nearby'))));
      a(el('button', { type: 'button', 'class': 'lien', clic: function () { choisir(null); } }, tr('Retour à la liste', 'Back to the list')));
      pan.scrollTop = 0;
      return;
    }
    var v = visibles(), c = centre || map.getCenter();
    a(el('h3', {}, v.length === 1 ? tr('1 parc', '1 park') : LG.en() ? v.length.toLocaleString('en-CA') + ' parks' : v.length.toLocaleString('fr-CA') + ' parcs'));
    if (!v.length) { a(el('p', {}, tr('Aucun parc n’a tout ça. Enlève un choix.', 'No park has all of this. Remove a choice.'))); return; }
    a(el('p', {}, centre ? tr('Les plus proches de ton point de départ :', 'Closest to your starting point:') : tr('Écris ton adresse pour les classer par distance, ou touche un point.', 'Type your address to sort them by distance, or tap a dot.')));
    var L_ = centre ? v.slice().sort(function (x, y) { return loin(x, c) - loin(y, c); }) : v.filter(function (p) { return map.getBounds().contains([p[1], p[2]]); }).sort(function (x, y) { return loin(x, c) - loin(y, c); });
    a(el('ul', { 'class': 'stations' }, L_.slice(0, 12).map(function (p) { return el('li', {}, [el('button', { type: 'button', 'class': 'lien', clic: function () { choisir(p); } }, p[0]), centre ? el('span', { 'class': 'dist' }, ' ' + metres(loin(p, c))) : null]); })));
  }
  function choisir(p, bouger) { choix = p; dessiner(); panneau(); if (p && bouger !== false) map.setView([p[1], p[2]], Math.max(map.getZoom(), 15)); }
  function aller(p) {
    centre = L.latLng(p.la, p.lo); choix = null; dit.textContent = p.nom;
    if (repere) map.removeLayer(repere);
    repere = LG.repere(map, p);
    var pr = visibles().sort(function (x, y) { return loin(x, centre) - loin(y, centre); }).slice(0, 5).map(function (x) { return [x[1], x[2]]; });
    map.fitBounds(L.latLngBounds([[p.la, p.lo]].concat(pr)), { padding: [40, 40], maxZoom: 15 });
    dessiner(); panneau();
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var v = champ.value.trim();
    if (!v || !D) return;
    // A park name first, then an address, a corner or a station.
    var n = LG.norme(v), p = n.length > 3 && (D.filter(function (x) { return LG.norme(x[0]) === n; })[0] || D.filter(function (x) { return LG.norme(x[0]).indexOf(n) === 0; })[0]);
    if (p && !/^\d/.test(v) && !/\b(st|street|ave|avenue|rd|road)\b/i.test(v)) { dit.textContent = ''; choisir(p); return; }
    dit.textContent = tr('Recherche…', 'Searching…');
    LG.trouver(v).then(function (q) { if (q) aller(q); else dit.textContent = LG.rien(); }).catch(function () { dit.textContent = LG.rien(); });
  });
  function textes() {
    invite.textContent = tr('Choisis ce que tu veux trouver. La carte garde les parcs qui ont tout.', 'Pick what you want to find. The map keeps the parks that have it all.');
    champ.placeholder = tr('Adresse, station ou nom du parc', 'Address, station or park name'); form.lastChild.textContent = tr('Chercher', 'Search'); pres.textContent = tr('Autour de ma position', 'Around my location');
    boutons.innerHTML = '';
    F.forEach(function (f) { boutons.appendChild(el('button', { type: 'button', 'class': 'couche-btn', 'aria-pressed': String(!!(masque & f.b)), clic: function () { masque ^= f.b; choix = null; textes(); dessiner(); panneau(); } }, tr(f.fr, f.en))); });
  }
  LG.charger('/data/parcs-formes.json').then(function (g) { g.forEach(function (p) { L.polygon(p.map(LG.dec), { pane: 'formes', renderer: fond, stroke: false, fillColor: '#cfe6cf', fillOpacity: 0.85, interactive: false }).addTo(map); }); }).catch(function () {});
  LG.charger('/data/parcs.json').then(function (d) {
    D = d.p;
    map.lgEtiquettes.ajouter(1, function () { return (choix ? [choix] : []).concat(map.getZoom() < 12 ? [] : visibles().filter(function (p) { return p !== choix; })).map(function (p) { return { lat: p[1], lng: p[2], texte: p[0], cls: 'lg-station' + (p === choix ? ' fort' : ''), taille: p === choix ? 14 : 12, ecart: p === choix ? 17 : 11 }; }); });
    map.on('zoomend', dessiner);
    map.on('moveend', function () { if (!choix && !centre) panneau(); });
    map.on('click', function () { if (choix) choisir(null, false); });
    textes(); dessiner(); panneau();
  }).catch(function () { pan.textContent = tr('La carte n’est pas disponible pour le moment.', 'The map is not available right now.'); });
  LG.surLangue(function () { if (D && document.contains(bloc)) { textes(); panneau(); dit.textContent = ''; } });
})();
