/* ============================================================
   leGuideTO — stationnement.js
   Price of on-street parking, block by block, and Green P car parks.
   Data: /data/stationnement.json — Toronto Municipal Code, Chapter 910
   (By-law 253-2026), placed on the map with the open-source project
   ParkFreeTO (MIT licence) and the City's open data.
   Data: /data/greenp.json — car parks and posted prices read on parking.greenp.com.
   ============================================================ */
(function () {
  'use strict';
  var bloc = document.getElementById('stationnement');
  if (!bloc || !window.LG || !window.L) return;
  var tr = LG.tr, el = LG.el;
  var PRIX = [[1.4, 2.5, '#1f8a4c', '1,50 $', '$1.50'], [2.5, 4, '#2272c3', '3,25 $', '$3.25'], [4, 5, '#8a5bd1', '4,50 $', '$4.50'], [5, 6.5, '#e07b00', '5,75 $', '$5.75'], [6.5, 9, '#b01e2e', '7 $', '$7']];
  function rang(p) { for (var i = 0; i < PRIX.length; i++) if (p >= PRIX[i][0] && p < PRIX[i][1]) return i; return 0; }
  function argent(p) { return LG.en() ? '$' + (p % 1 ? p.toFixed(2) : p) : (p % 1 ? p.toFixed(2).replace('.', ',') : p) + ' $'; }
  var D = null, H = null, G = null, choix = null, lot = null, bout = null, actifs = [true, true, true, true, true], parcs = { g: true, t: true };

  var boutons = el('div', { 'class': 'couches', role: 'group', 'aria-label': 'Prix / Price' });
  var champ = el('input', { type: 'text', list: 'rues-payantes', maxlength: 60, 'aria-label': 'Rue / Street' }), liste = el('datalist', { id: 'rues-payantes' });
  var form = el('form', { 'class': 'carte-form', autocomplete: 'off' }, [champ, liste, el('button', { type: 'submit', 'class': 'btn' }, '')]);
  var div = el('div', { 'class': 'lg-carte', role: 'application', 'aria-label': 'Carte des prix du stationnement / Parking price map' }), pan = el('div', { 'class': 'carte-panneau', 'aria-live': 'polite' });
  bloc.appendChild(boutons); bloc.appendChild(form);
  bloc.appendChild(el('div', { 'class': 'carte-grille' }, [el('div', { 'class': 'carte-gauche' }, div), pan]));
  var map = LG.carte(div).setView([43.665, -79.4], 12), traits = L.layerGroup().addTo(map), points = L.layerGroup().addTo(map);
  map.createPane('parcs').style.zIndex = 450;
  map.attributionControl.addAttribution('Ville de Toronto, Green P');
  bloc.lgCarte = map;
  var rendu = L.canvas({ tolerance: 7, padding: 0.3 }), renduParcs = L.svg({ pane: 'parcs', padding: 0.3 });

  function epais() { return Math.max(3, 3 + (map.getZoom() - 12) * 1.1); }
  // Each street r has blocks r.z: c side, e [from, to], r [[price, hours index, max hours]], p highest price, pts lines.
  function dessiner() {
    traits.clearLayers();
    D.forEach(function (r) {
      r.z.forEach(function (x) {
        if (!actifs[rang(x.p)] && choix !== r) return;
        x.pts.forEach(function (p) {
          L.polyline(p, { renderer: rendu, color: PRIX[rang(x.p)][2], weight: epais() + (x === bout ? 6 : choix === r ? 2 : 0), opacity: choix && choix !== r ? 0.2 : 0.95 }).on('click', function (e) { L.DomEvent.stop(e); choisir(r, x, false); }).addTo(traits);
        });
      });
    });
    map.lgEtiquettes.refaire();
  }
  function sorte(g) { return g[3] === 't' ? 't' : 'g'; }
  function teinte(g) { return g[3] === 't' ? '#1a1a1a' : '#0a7a3c'; }
  function parkings() {
    points.clearLayers();
    if (!G) return;
    var z = map.getZoom(), r = z < 12.5 ? 4 : z < 14 ? 6 : 9;
    G.forEach(function (g) {
      if (!parcs[sorte(g)] && g !== lot) return;
      L.circleMarker([g[1], g[2]], { pane: 'parcs', renderer: renduParcs, radius: g === lot ? r + 4 : r, color: teinte(g), weight: z < 12.5 ? 2 : 3, opacity: choix ? 0.35 : 1, fillColor: '#fff', fillOpacity: choix ? 0.5 : 1, interactive: false }).addTo(points);
      L.circleMarker([g[1], g[2]], { pane: 'parcs', renderer: renduParcs, radius: z < 12.5 ? r + 3 : r + 5, stroke: false, fillOpacity: 0 }).on('click', function (e) { L.DomEvent.stop(e); voirLot(g, false); }).addTo(points);
    });
    map.lgEtiquettes.refaire();
  }
  function voirLot(g, bouger) {
    var avant = choix;
    lot = g; choix = null; bout = null;
    if (avant) dessiner();
    parkings(); panneau();
    if (g && bouger !== false) map.setView([g[1], g[2]], Math.max(map.getZoom(), 15));
  }
  function ficheLot(g) {
    var o = [el('span', { 'class': 'etiquette' }, g[3] === 't' ? tr('Stationnement au subway', 'Subway parking lot') : g[3] === 'g' ? 'Green P, garage' : tr('Green P, dehors', 'Green P, surface lot')), el('h3', {}, g[0])];
    if (g[4]) o.push(el('p', { 'class': 'prix-rue' }, [el('strong', {}, argent(g[4])), tr(' la demi-heure', ' per half hour')]));
    if (g[6].length) o.push(el('ul', {}, g[6].map(function (p) { return el('li', {}, [el('strong', {}, tr(p[0] + ' : ', p[1] + ': ')), tr(p[2], p[3])]); })));
    if (g[7]) o.push(el('p', {}, tr('D’autres tarifs ou conditions s’ajoutent. Lis la page officielle.', 'Other rates or conditions apply. Read the official page.')));
    o.push(el('p', {}, el('a', { href: 'https://parking.greenp.com/carpark/' + g[8], target: '_blank', rel: 'noopener' }, tr('Prix du jour sur Green P', 'Today’s price on Green P'))));
    o.push(el('p', {}, el('a', { href: 'https://www.google.com/maps/dir/?api=1&destination=' + g[1] + ',' + g[2], target: '_blank', rel: 'noopener' }, tr('Itinéraire', 'Directions'))));
    o.push(el('p', { 'class': 'petit' }, tr('Prix relevés sur le site de Green P le 24 décembre 2026.', 'Prices read on the Green P website on December 24, 2026.')));
    o.push(el('button', { type: 'button', 'class': 'lien', clic: function () { voirLot(null); } }, tr('Fermer la fiche', 'Close')));
    return o;
  }
  function panneau() {
    pan.innerHTML = '';
    if (lot) { ficheLot(lot).forEach(function (x) { pan.appendChild(x); }); return; }
    if (!choix) {
      [el('h3', {}, tr('Touche une rue ou un rond', 'Tap a street or a circle')),
        el('p', {}, tr('Chaque couleur est un prix à l’heure. Il change souvent le long de la même rue : marcher cinq minutes peut coûter deux fois moins cher.', 'Each colour is an hourly price. It often changes along the same street: walking five minutes can cost half as much.')),
        el('p', {}, tr('Les ronds verts sont les stationnements Green P. Les ronds noirs sont ceux du subway : la plupart sont gratuits la fin de semaine et les jours fériés.', 'Green circles are Green P lots. Black circles are subway lots: most are free on weekends and holidays.')),
        el('p', {}, tr('Une rue sans couleur n’est pas forcément gratuite. Lis toujours le panneau.', 'A street with no colour is not always free. Always read the sign.'))].forEach(function (x) { pan.appendChild(x); });
      return;
    }
    pan.appendChild(el('h3', {}, choix.n));
    if (bout) {
      var cote = { n: ['Côté nord', 'North side'], s: ['Côté sud', 'South side'], e: ['Côté est', 'East side'], o: ['Côté ouest', 'West side'], b: ['Des deux côtés', 'Both sides'] }[bout.c];
      if (cote) pan.appendChild(el('p', {}, tr(cote[0], cote[1]) + (bout.e.length ? tr(', entre ' + bout.e[0] + ' et ' + bout.e[1], ', between ' + bout.e[0] + ' and ' + bout.e[1]) : '') + '.'));
      var avant = null;
      bout.r.forEach(function (x) {
        if (x[0] !== avant) pan.appendChild(el('p', { 'class': 'prix-rue' }, [el('i', { 'class': 'rond', style: 'background:' + PRIX[rang(x[0])][2] }), el('strong', {}, argent(x[0])), tr(' l’heure', ' an hour')]));
        avant = x[0];
        var h = x[1] < 0 ? null : H[x[1]], m = x[2] ? tr('maximum ' + String(x[2]).replace('.5', ' h 30').replace(/^(\d+)$/, '$1 h'), 'up to ' + x[2] + ' h') : '';
        if (!h) pan.appendChild(el('p', {}, tr('Heures : lis le panneau sur place', 'Hours: read the sign on site') + (m ? ' (' + m + ').' : '.')));
        else pan.appendChild(el('ul', {}, h.map(function (l) { return el('li', {}, [el('strong', {}, LG.en() ? l[1] : l[0]), (l[2] ? tr(' : ' + l[2], ': ' + l[3]) : '') + (m ? ' (' + m + ')' : '')]); })));
      });
      pan.appendChild(el('p', { 'class': 'petit' }, tr('En dehors de ces heures, d’autres règles peuvent s’appliquer : heure de pointe, permis, neige. Le panneau a toujours raison.', 'Outside these hours, other rules can apply: rush hour, permits, snow. The sign is always right.')));
    } else {
      pan.appendChild(el('p', {}, tr('Touche un tronçon coloré pour voir ses heures.', 'Tap a coloured section to see its hours.')));
      PRIX.forEach(function (p, i) {
        var n = choix.z.filter(function (x) { return rang(x.p) === i; });
        if (n.length) pan.appendChild(el('p', { 'class': 'prix-rue' }, [el('i', { 'class': 'rond', style: 'background:' + p[2] }), el('strong', {}, argent(n[0].p)), tr(' l’heure', ' an hour')]));
      });
    }
    pan.appendChild(el('button', { type: 'button', 'class': 'lien', clic: function () { choisir(null); } }, tr('Voir toutes les rues', 'See all streets')));
  }
  function choisir(r, x, bouger) {
    choix = r; bout = x || (r && r.z.length === 1 ? r.z[0] : null); lot = null; dessiner(); parkings(); panneau();
    if (r && bouger !== false) map.fitBounds(L.latLngBounds([].concat.apply([], r.z.map(function (y) { return [].concat.apply([], y.pts); }))), { padding: [30, 30], maxZoom: 15 });
  }
  function textes() {
    boutons.innerHTML = '';
    PRIX.forEach(function (p, i) { boutons.appendChild(el('button', { type: 'button', 'class': 'couche-btn', 'aria-pressed': String(actifs[i]), clic: function () { actifs[i] = !actifs[i]; choix = null; bout = null; lot = null; textes(); dessiner(); parkings(); panneau(); } }, [el('i', { 'class': 'rond', style: 'background:' + p[2] }), tr(p[3], p[4])])); });
    [['g', 'Green P', 'Green P', '#0a7a3c'], ['t', 'Au subway', 'At the subway', '#1a1a1a']].forEach(function (p) { boutons.appendChild(el('button', { type: 'button', 'class': 'couche-btn', 'aria-pressed': String(parcs[p[0]]), clic: function () { parcs[p[0]] = !parcs[p[0]]; lot = null; textes(); parkings(); panneau(); } }, [el('i', { 'class': 'rond vide', style: 'border-color:' + p[3] }), tr(p[1], p[2])])); });
    champ.placeholder = tr('Nom de la rue', 'Street name');
    form.lastChild.textContent = tr('Chercher', 'Search');
  }
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var n = LG.norme(LG.court(champ.value));
    if (!D || !n) return;
    var r = D.filter(function (x) { return LG.norme(x.n) === LG.norme(champ.value) || LG.norme(LG.court(x.n)) === n; })[0] || D.filter(function (x) { return LG.norme(x.n).indexOf(LG.norme(champ.value)) === 0; })[0] || D.filter(function (x) { return n.length > 2 && LG.norme(x.n).indexOf(LG.norme(champ.value)) > -1; })[0];
    choisir(r || null);
    if (!r) pan.insertBefore(el('p', { 'class': 'etiquette' }, tr('« ' + champ.value + ' » n’est pas dans la liste des rues payantes. Lis le panneau sur place.', '“' + champ.value + '” is not in the list of paid streets. Read the sign on site.')), pan.firstChild);
  });
  LG.charger('/data/stationnement.json').then(function (d) {
    H = d.h;
    D = d.rues.map(function (r) { return { n: r[0], z: r[1].map(function (x) { return { c: x[0], e: x[1], r: x[2], p: Math.max.apply(null, x[2].map(function (q) { return q[0]; })), pts: x[3].map(LG.dec) }; }) }; });
    D.forEach(function (r) { liste.appendChild(el('option', { value: r.n })); });
    map.lgEtiquettes.ajouter(1, function () {
      var z = map.getZoom(), o = [];
      if (z < 13 && !choix) return o;
      D.forEach(function (r) { if (choix && choix !== r) return; r.z.slice().sort(function (a, b) { return a.pts.length - b.pts.length; }).forEach(function (x) { if (!actifs[rang(x.p)] && !choix) return; x.pts.forEach(function (p) { var m = p.length > 2 ? p[p.length >> 1] : [(p[0][0] + p[p.length - 1][0]) / 2, (p[0][1] + p[p.length - 1][1]) / 2]; o.push({ lat: m[0], lng: m[1], cotes: ['c'], texte: argent(x.p), cls: 'lg-num', plein: true, fond: PRIX[rang(x.p)][2], taille: 11 }); }); }); });
      return o;
    });
    map.lgEtiquettes.ajouter(0, function () {
      if (!G || (map.getZoom() < 14 && !lot)) return [];
      return G.filter(function (g) { return g === lot || (parcs[sorte(g)] && map.getZoom() >= 14); }).map(function (g) { return { lat: g[1], lng: g[2], texte: g[3] === 't' ? 'TTC' : g[4] ? argent(g[4]) + ' / 30 min' : 'Green P', cls: 'lg-station' + (g === lot ? ' fort' : ''), taille: 12, ecart: g === lot ? 17 : 13 }; });
    });
    map.on('zoomend', parkings);
    map.on('zoomend', function () { var w = epais(); traits.eachLayer(function (t) { t.setStyle({ weight: w }); }); });
    map.on('click', function () { if (choix || lot) choisir(null, null, false); });
    textes(); dessiner(); panneau();
    LG.charger('/data/greenp.json').then(function (g) { G = g.p; parkings(); }).catch(function () {});
  }).catch(function () { pan.textContent = tr('La carte n’est pas disponible pour le moment.', 'The map is not available right now.'); });
  LG.surLangue(function () { if (D && document.contains(bloc)) { textes(); panneau(); map.lgEtiquettes.refaire(); } });
})();
