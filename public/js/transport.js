/* ============================================================
   leGuideTO — transport.js
   Subway, streetcar, bus and GO map. Mounts in every .lg-transport block.
   Data: /data/transport.json and /data/arrets.json, made from the official
   TTC and GO Transit schedules (City of Toronto and Metrolinx open data).
   ============================================================ */
(function () {
  'use strict';
  if (!window.LG || !window.L) return;
  var tr = LG.tr, el = LG.el;
  var MODES = [
    { k: 'r', fr: 'Subway', en: 'Subway', c: '#1a1a1a', on: true },
    { k: 's', fr: 'Streetcar', en: 'Streetcar', c: '#d3202c', on: true },
    { k: 'b', fr: 'Bus', en: 'Bus', c: '#3b6ea5', on: false },
    { k: 'g', fr: 'Trains GO', en: 'GO trains', c: '#2f7d3b', on: false },
    { k: 'n', fr: 'La nuit', en: 'Night', c: '#5b3d8f', on: false }
  ];

  function monter(bloc) {
    if (bloc.lgPret) return;
    bloc.lgPret = true;
    var actifs = {}, D = null, choix = null, arrets = null;
    MODES.forEach(function (m) { actifs[m.k] = m.on; });
    var boutons = el('div', { 'class': 'couches', role: 'group', 'aria-label': 'Transport' });
    var champ = el('input', { type: 'text', maxlength: 40, 'aria-label': 'Ligne ou station / Route or station' });
    var form = el('form', { 'class': 'carte-form', autocomplete: 'off' }, [champ, el('button', { type: 'submit', 'class': 'btn' }, tr('Chercher', 'Search'))]);
    var div = el('div', { 'class': 'lg-carte', role: 'application', 'aria-label': 'Carte de la TTC / TTC map' });
    var pan = el('div', { 'class': 'carte-panneau', 'aria-live': 'polite' });
    bloc.appendChild(boutons); bloc.appendChild(form);
    bloc.appendChild(el('div', { 'class': 'carte-grille' }, [el('div', { 'class': 'carte-gauche' }, div), pan]));

    var map = LG.carte(div).setView([43.705, -79.385], 11);
    map.attributionControl.addAttribution('TTC, Metrolinx');
    ['lignes', 'dessus', 'arrets', 'stations'].forEach(function (n, i) { map.createPane(n).style.zIndex = 410 + i * 20; });
    // Routes are on a canvas (fast); what sits above is SVG, so a tap between two stations still reaches the route.
    var R = { lignes: L.canvas({ pane: 'lignes', tolerance: 6, padding: 0.3 }) };
    ['dessus', 'arrets', 'stations'].forEach(function (n) { R[n] = L.svg({ pane: n, padding: 0.3 }); });
    var couches = {}, dessus = L.layerGroup().addTo(map), gStations = L.layerGroup().addTo(map), gArrets = L.layerGroup().addTo(map);

    function modeDe(l) { var n = +l.n; return n >= 300 && n < 400 ? 'n' : l.m; }
    function couleur(l) { return l.c || (modeDe(l) === 'n' ? '#5b3d8f' : l.m === 's' ? '#d3202c' : l.m === 'g' ? '#2f7d3b' : '#3b6ea5'); }
    function trait(l) { var z = map.getZoom(), k = Math.min(1.6, Math.max(0.75, 1 + (z - 12) * 0.12)); return (l.m === 'r' ? 5 : l.m === 's' ? 3 : l.m === 'g' ? 3 : 2) * k; }

    function dessiner() {
      Object.keys(couches).forEach(function (k) { map.removeLayer(couches[k]); });
      couches = {};
      ['b', 'n', 'g', 's', 'r'].forEach(function (k) {
        if (!actifs[k]) return;
        var g = couches[k] = L.layerGroup();
        D.lignes.forEach(function (l) {
          if (modeDe(l) !== k) return;
          l.pts.forEach(function (p) {
            if (k === 'r') L.polyline(p, { pane: 'lignes', renderer: R.lignes, color: '#fff', weight: trait(l) + 4, opacity: choix ? 0.4 : 1, interactive: false }).addTo(g);
            var t = L.polyline(p, { pane: 'lignes', renderer: R.lignes, color: couleur(l), weight: trait(l), opacity: choix ? 0.22 : (k === 'b' ? 0.7 : 1) }).addTo(g);
            t.lg = l;
            t.on('click', function (e) { L.DomEvent.stop(e); choisir({ ligne: l }); });
            t.on('mouseover', function () { if (!choix) t.setStyle({ weight: trait(l) + 2.5 }); });
            t.on('mouseout', function () { if (!choix) t.setStyle({ weight: trait(l) }); });
          });
        });
        g.addTo(map);
      });
      stations();
      surligner();
      map.lgEtiquettes.refaire();
    }
    function stations() {
      gStations.clearLayers();
      var z = map.getZoom(), r = z < 11.5 ? 3 : z < 13 ? 4.5 : 6;
      function point(s, c, gros, quoi) {
        L.circleMarker([s[1], s[2]], { pane: 'stations', renderer: R.stations, radius: r + (gros ? 1.5 : 0), color: c, weight: gros ? 2.5 : 2, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(gStations);
        // larger invisible target for fingers
        L.circleMarker([s[1], s[2]], { pane: 'stations', renderer: R.stations, radius: z < 12.5 ? r + 3 : 14, stroke: false, fillOpacity: 0 }).on('click', function (e) { L.DomEvent.stop(e); choisir(quoi); }).addTo(gStations);
      }
      if (actifs.g) D.gares.forEach(function (s) { point(s, '#2f7d3b', false, { gare: s }); });
      if (actifs.r) D.stations.forEach(function (s) { point(s, s[3].length > 1 ? '#1a1a1a' : D.rapide[s[3][0]].c, s[3].length > 1, { station: s }); });
    }
    function surligner() {
      dessus.clearLayers();
      gArrets.clearLayers();
      if (choix && choix.ligne) {
        var l = choix.ligne;
        l.pts.forEach(function (p) {
          L.polyline(p, { pane: 'dessus', renderer: R.dessus, color: '#fff', weight: 10, interactive: false }).addTo(dessus);
        });
        l.pts.forEach(function (p) {
          L.polyline(p, { pane: 'dessus', renderer: R.dessus, color: couleur(l), weight: 6, interactive: false }).addTo(dessus);
        });
      }
      montrerArrets();
    }
    function montrerArrets() {
      gArrets.clearLayers();
      var l = choix && choix.ligne && (choix.ligne.m === 's' || choix.ligne.m === 'b') ? choix.ligne : null, z = map.getZoom();
      if (!(l && z >= 13) && !(z >= 15.5 && (actifs.s || actifs.b || actifs.n))) return;
      if (!arrets) { LG.charger('/data/arrets.json').then(function (a) { arrets = a; montrerArrets(); }).catch(function () {}); return; }
      var v = map.getBounds().pad(0.05);
      arrets.forEach(function (a) {
        if (!v.contains([a[1], a[2]])) return;
        if (l ? a[3].indexOf(l.n) < 0 : !a[3].some(function (n) { return D.parNum[n] && actifs[modeDe(D.parNum[n])]; })) return;
        L.circleMarker([a[1], a[2]], { pane: 'arrets', renderer: R.arrets, radius: z < 14 ? 2.5 : 4, color: '#1a1a1a', weight: z < 14 ? 1 : 1.5, fillColor: '#fff', fillOpacity: 1 })
          .bindPopup(function () { return el('div', { 'class': 'map-popup' }, [el('strong', {}, a[0].replace(/ At /i, ' / ')), el('div', { 'class': 'numeros' }, a[3].map(pastille))]); })
          .addTo(gArrets);
      });
    }

    /* ---------- Panel ---------- */
    function pastille(n) {
      var l = D.parNum[n];
      if (!l) return null;
      return el('button', { type: 'button', 'class': 'num', style: 'background:' + couleur(l), title: l.nom, clic: function () { choisir({ ligne: l }, true); } }, l.m === 'g' ? l.nom : n);
    }
    function bouton(texte, f) { return el('button', { type: 'button', 'class': 'lien', clic: f }, texte); }
    function tete(l) {
      var t = l.m === 'r' ? (+l.n > 4 ? tr('Train léger', 'Light rail') : 'Subway') : l.m === 's' ? 'Streetcar' : l.m === 'g' ? (l.n === 'UP' ? tr('Train vers l’aéroport', 'Airport train') : 'GO') : 'Bus';
      var n = +l.n;
      if (n >= 300 && n < 400) t += tr(' de nuit', ', night'); else if (n >= 900) t += ' express';
      return t;
    }
    function panneau() {
      pan.innerHTML = '';
      if (!choix) {
        [el('h3', {}, tr('Touche une ligne ou une station', 'Tap a route or a station')),
          el('p', {}, tr('Écris un numéro (504, 29) ou une station (Kennedy) pour la trouver. Zoome pour voir les noms, les numéros et les arrêts.', 'Type a number (504, 29) or a station (Kennedy) to find it. Zoom in to see names, numbers and stops.')),
          el('ul', { 'class': 'lignes' }, D.lignes.filter(function (l) { return l.m === 'r'; }).map(function (l) { return el('li', {}, [pastille(l.n), el('span', {}, l.nom)]); })),
          el('p', {}, [tr('Ontario Line : en construction, sans date d’ouverture officielle. ', 'Ontario Line: under construction, with no official opening date. '), el('a', { href: 'https://www.toronto.ca/services-payments/streets-parking-transportation/transit-in-toronto/transit-expansion/ontario-line/', target: '_blank', rel: 'noopener' }, tr('Ville de Toronto', 'City of Toronto'))]),
          el('h4', {}, tr('Les numéros', 'The numbers')),
          el('p', {}, tr('300 à 399 : la nuit. 500 à 512 : streetcars. 900 et plus : bus express.', '300 to 399: night service. 500 to 512: streetcars. 900 and up: express buses.'))
        ].forEach(function (x) { pan.appendChild(x); });
      } else if (choix.ligne) {
        var l = choix.ligne, A = [el('span', { 'class': 'etiquette' }, tete(l)), el('h3', {}, l.m === 'g' ? l.nom : l.n + ' ' + l.nom)];
        if (l.de) A.push(el('p', {}, tr('Entre ', 'Between ') + l.de + tr(' et ', ' and ') + l.a + '.'));
        if (l.s) A.push(el('h4', {}, l.s.length + ' stations'), el('ol', { 'class': 'stations' }, l.s.map(function (n) { return el('li', {}, bouton(n, function () { choisir({ station: D.parStation[n] }, true); })); })));
        else if (l.m !== 'g') {
          var S = D.stations.filter(function (s) { return s[4].indexOf(l.n) > -1; });
          if (S.length) A.push(el('h4', {}, tr('Stations de subway sur le trajet', 'Subway stations along the way')), el('ul', { 'class': 'stations' }, S.map(function (s) { return el('li', {}, bouton(s[0], function () { choisir({ station: s }, true); })); })));
          A.push(el('p', {}, el('a', { href: 'https://www.ttc.ca/routes-and-schedules/' + l.n + '/0', target: '_blank', rel: 'noopener' }, tr('Horaire de la ligne ' + l.n + ' sur ttc.ca', 'Route ' + l.n + ' schedule on ttc.ca'))));
        } else {
          A.push(el('ul', { 'class': 'stations' }, D.gares.filter(function (g) { return g[3].indexOf(l.n) > -1; }).map(function (g) { return el('li', {}, bouton(g[0], function () { choisir({ gare: g }, true); })); })));
          A.push(el('p', {}, el('a', { href: l.n === 'UP' ? 'https://www.upexpress.com' : 'https://www.gotransit.com', target: '_blank', rel: 'noopener' }, tr('Horaires et prix', 'Schedules and fares'))));
        }
        A.push(bouton(tr('Voir toutes les lignes', 'See all routes'), function () { choisir(null); }));
        A.forEach(function (x) { pan.appendChild(x); });
      } else {
        var g = choix.gare, s = choix.station || g, B = [el('span', { 'class': 'etiquette' }, g ? tr('Gare GO', 'GO station') : s[3].every(function (n) { return +n > 4; }) ? tr('Station de train léger', 'Light rail stop') : tr('Station de subway', 'Subway station')), el('h3', {}, s[0])];
        B.push(el('div', { 'class': 'numeros' }, s[3].map(pastille)));
        if (!g && s[4].length) {
          var jour = s[4].filter(function (n) { return D.parNum[n] && modeDe(D.parNum[n]) !== 'n'; }), nuit = s[4].filter(function (n) { return D.parNum[n] && modeDe(D.parNum[n]) === 'n'; });
          if (jour.length) B.push(el('h4', {}, tr('Bus et streetcars à côté', 'Buses and streetcars nearby')), el('div', { 'class': 'numeros' }, jour.map(pastille)));
          if (nuit.length) B.push(el('h4', {}, tr('La nuit', 'At night')), el('div', { 'class': 'numeros' }, nuit.map(pastille)));
        }
        B.push(bouton(tr('Voir toutes les lignes', 'See all routes'), function () { choisir(null); }));
        B.forEach(function (x) { pan.appendChild(x); });
      }
    }
    function allumer(k) { if (!actifs[k]) { actifs[k] = true; peindreBoutons(); } }
    function choisir(c, bouger) {
      choix = c;
      if (c && c.ligne) {
        allumer(modeDe(c.ligne));
        dessiner(); panneau();
        map.fitBounds(L.latLngBounds([].concat.apply([], c.ligne.pts)), { padding: [24, 24], maxZoom: 14 });
      } else {
        if (c) allumer(c.gare ? 'g' : 'r');
        dessiner(); panneau();
        if (c) { var s = c.station || c.gare; if (bouger || map.getZoom() < 14) map.setView([s[1], s[2]], Math.max(14.5, map.getZoom())); else map.panTo([s[1], s[2]]); }
        else map.setView([43.705, -79.385], 11);
      }
    }
    function peindreBoutons() {
      boutons.innerHTML = '';
      MODES.forEach(function (m) {
        boutons.appendChild(el('button', { type: 'button', 'class': 'couche-btn', 'aria-pressed': String(actifs[m.k]), clic: function () { actifs[m.k] = !actifs[m.k]; choix = null; peindreBoutons(); dessiner(); panneau(); } }, [el('i', { 'class': 'rond', style: 'background:' + m.c }), tr(m.fr, m.en)]));
      });
      champ.placeholder = tr('Numéro ou station', 'Route or station');
      form.lastChild.textContent = tr('Chercher', 'Search');
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!D) return;
      var n = LG.norme(champ.value), num = n.replace(/^(bus|streetcar|ligne|line|route|subway|tram)/, '');
      if (!n) return;
      if (/^(aeroport|airport|pearson|up|upexpress)/.test(n)) { choisir({ ligne: D.parNum.UP }); return; }
      if (D.parNum[num]) { choisir({ ligne: D.parNum[num] }); return; }
      var t = function (L_) { return L_.filter(function (s) { return LG.norme(s[0]) === n; })[0] || L_.filter(function (s) { return n.length > 2 && LG.norme(s[0]).indexOf(n) > -1; })[0]; };
      var s = t(D.stations), g = t(D.gares);
      if (s) { choisir({ station: s }, true); return; }
      if (g) { choisir({ gare: g }, true); return; }
      var l = D.lignes.filter(function (x) { return n.length > 2 && LG.norme(x.nom).indexOf(n) > -1; })[0];
      if (l) { choisir({ ligne: l }); return; }
      choix = null; dessiner(); panneau();
      pan.insertBefore(el('p', { 'class': 'etiquette' }, tr('Rien trouvé pour « ' + champ.value + ' ».', 'Nothing found for “' + champ.value + '”.')), pan.firstChild);
    });

    LG.charger('/data/transport.json').then(function (d) {
      D = { stations: d.stations, gares: d.gares, rapide: {}, parNum: {}, parStation: {}, lignes: [] };
      d.rapide.forEach(function (l) { l.m = 'r'; D.rapide[l.n] = l; });
      d.go.forEach(function (l) { l.m = 'g'; });
      d.rapide.concat(d.surface, d.go).forEach(function (l) { if (!l.pts) l.pts = l.t.map(LG.dec); D.parNum[l.m === 'g' ? l.n : l.n] = l; D.lignes.push(l); });
      D.stations.forEach(function (s) { D.parStation[s[0]] = s; });
      var E = map.lgEtiquettes;
      E.ajouter(0, function () { return choix && (choix.station || choix.gare) ? [{ lat: (choix.station || choix.gare)[1], lng: (choix.station || choix.gare)[2], texte: (choix.station || choix.gare)[0], cls: 'lg-station fort', taille: 14, ecart: 13 }] : []; });
      E.ajouter(1, function () {
        return D.lignes.filter(function (l) { return choix && choix.ligne ? l === choix.ligne : l.m === 'r' && actifs.r; }).map(function (l) { return { ligne: l.pts[0], texte: l.m === 'g' ? l.nom : l.n, cls: 'lg-num', plein: true, fond: couleur(l), taille: 13, pas: 300, max: 3 }; });
      });
      E.ajouter(2, function () {
        if (!actifs.r) return [];
        var z = map.getZoom(), l = choix && choix.ligne;
        return D.stations.filter(function (s) { return choix && choix.station === s ? false : l && l.s ? l.s.indexOf(s[0]) > -1 : z >= 12 || s[3].length > 1 || D.rapide[s[3][0]].s[0] === s[0] || D.rapide[s[3][0]].s.slice(-1)[0] === s[0]; })
          .sort(function (a, b) { return b[3].length - a[3].length; })
          .map(function (s) { return { lat: s[1], lng: s[2], texte: s[0], cls: 'lg-station', taille: 12, ecart: z < 13 ? 8 : s[3].length > 1 ? 12 : 10 }; });
      });
      E.ajouter(3, function () { return actifs.g && map.getZoom() >= 10.5 ? D.gares.map(function (s) { return { lat: s[1], lng: s[2], texte: s[0], cls: 'lg-station go', taille: 12 }; }) : []; });
      E.ajouter(4, function () {
        if (choix && choix.ligne) return [];
        var z = map.getZoom();
        return D.lignes.filter(function (l) { var k = modeDe(l); return actifs[k] && ((k === 's' && z >= 11) || (k === 'g' && z >= 9) || (k !== 'r' && k !== 'g' && z >= 12)); })
          .sort(function (a, b) { return (b.m === 's') - (a.m === 's'); })
          .map(function (l) { return { ligne: l.pts[0], texte: l.m === 'g' ? l.nom : l.n, cls: 'lg-num', plein: true, fond: couleur(l), taille: 11, pas: l.m === 's' ? 260 : 340, max: 2 }; });
      });
      var zAvant = null;
      map.on('zoomend', function () { var z = map.getZoom(); if (z !== zAvant) { zAvant = z; stations(); Object.keys(couches).forEach(function (k) { couches[k].eachLayer(function (t) { if (t.lg) t.setStyle({ weight: trait(t.lg) }); }); }); } });
      map.on('moveend', montrerArrets);
      map.on('click', function () { if (choix) choisir(null); });
      peindreBoutons(); dessiner(); panneau();
    }).catch(function () { pan.textContent = tr('La carte n’est pas disponible pour le moment. Voir ', 'The map is not available right now. See ') + 'ttc.ca.'; });
    LG.surLangue(function () { if (D && document.contains(bloc)) { peindreBoutons(); panneau(); map.lgEtiquettes.refaire(); } });
    bloc.lgCarte = map;
  }

  window.LGTransport = { monter: monter };
  document.querySelectorAll('.lg-transport:not([data-attend])').forEach(monter);
})();
