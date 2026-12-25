/* ============================================================
   leGuideTO — lg-carte.js
   Shared base for the detailed maps (transit, parking, services).
   Needs leaflet.js. Draws land and streets from /data/fond.json, so the maps
   work without any outside tile service. From zoom 15, OpenStreetMap tiles
   are added on top when they are available.
   ============================================================ */
window.LG = (function () {
  'use strict';
  var cache = {};

  function en() { return document.documentElement.getAttribute('lang') === 'en'; }
  function tr(fr, an) { return en() ? an : fr; }
  function norme(s) { return String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function charger(u) {
    if (!cache[u]) cache[u] = fetch(u).then(function (r) { if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); });
    return cache[u];
  }
  // Encoded polyline, 5 decimals → [[lat, lng], ...]
  function dec(s) {
    var i = 0, a = 0, b = 0, o = [];
    function n() { var r = 0, d = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << d; d += 5; } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1; }
    while (i < s.length) { a += n(); b += n(); o.push([a / 1e5, b / 1e5]); }
    return o;
  }
  // Small DOM helper: el('p', {class: 'x', on: fn}, 'text' | node | [nodes])
  function el(nom, attrs, enfants) {
    var e = document.createElement(nom);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'clic') e.addEventListener('click', attrs[k]);
      else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) e.setAttribute(k, attrs[k]);
    });
    [].concat(enfants === undefined ? [] : enfants).forEach(function (c) { if (c !== null && c !== undefined) e.appendChild(typeof c === 'object' ? c : document.createTextNode(c)); });
    return e;
  }

  var ABREGE = [[/ Street\b/, ' St'], [/ Avenue\b/, ' Ave'], [/ Road\b/, ' Rd'], [/ Boulevard\b/, ' Blvd'], [/ Drive\b/, ' Dr'], [/ West$/, ' W'], [/ East$/, ' E'], [/ North$/, ' N'], [/ South$/, ' S']];
  function court(n) { ABREGE.forEach(function (r) { n = n.replace(r[0], r[1]); }); return n; }

  /* ---------- Map with land and streets ---------- */
  function carte(div, options) {
    var map = L.map(div, L.extend({
      preferCanvas: true, zoomSnap: 0.5, minZoom: 8.5, maxZoom: 18, zoomControl: false, scrollWheelZoom: false,
      maxBounds: [[42.7, -81.4], [44.7, -77.9]], maxBoundsViscosity: 0.6
    }, options || {}));
    L.control.zoom({ position: 'topright', zoomInTitle: 'Zoom +', zoomOutTitle: 'Zoom -' }).addTo(map);
    map.attributionControl.setPrefix(false);
    // The wheel zooms only after a first click, so the page can still scroll.
    map.on('click focus', function () { map.scrollWheelZoom.enable(); });
    map.on('mouseout', function () { map.scrollWheelZoom.disable(); });
    ['fond', 'rues', 'tuiles'].forEach(function (n, i) { map.createPane(n).style.zIndex = 200 + i * 20; map.getPane(n).style.pointerEvents = 'none'; });
    map.createPane('noms').style.zIndex = 640;
    map.getPane('noms').style.pointerEvents = 'none';
    var rendu = { fond: L.canvas({ pane: 'fond', padding: 0.3 }), rues: L.canvas({ pane: 'rues', padding: 0.3 }) };
    map.lgEtiquettes = etiquettes(map);

    charger('/data/fond.json').then(function (d) {
      L.polygon(d.lac.map(dec), { pane: 'fond', renderer: rendu.fond, stroke: false, fillColor: '#d9e8f2', fillOpacity: 1, interactive: false }).addTo(map);
      d.terre.forEach(function (p) { L.polygon(p.map(dec), { pane: 'fond', renderer: rendu.fond, stroke: false, fillColor: '#ebebee', fillOpacity: 1, interactive: false }).addTo(map); });
      var niveaux = [L.layerGroup(), L.layerGroup(), L.layerGroup()], noms = [];
      d.rues.forEach(function (r) {
        var pts = dec(r[2]);
        L.polyline(pts, { pane: 'rues', renderer: rendu.rues, color: '#fff', weight: [3, 2.2, 1.6][r[0]], opacity: 1, interactive: false }).addTo(niveaux[r[0]]);
        if (r[0] < 2) noms.push({ n: r[1], p: pts, v: r[0] });
      });
      function regler() {
        var z = map.getZoom();
        [10, 11.5, 13].forEach(function (seuil, i) { if (z >= seuil) niveaux[i].addTo(map); else map.removeLayer(niveaux[i]); });
        niveaux.forEach(function (g, i) { g.setStyle && g.setStyle({}); g.eachLayer(function (l) { l.setStyle({ weight: Math.max(1, [3, 2.2, 1.6][i] * Math.pow(1.45, z - 12)) }); }); });
      }
      map.on('zoomend', regler);
      regler();
      map.lgEtiquettes.ajouter(9, function () {
        var z = map.getZoom();
        if (z < 12) return [];
        return noms.filter(function (r) { return r.v === 0 || z >= 14; }).map(function (r) { return { ligne: r.p, texte: court(r.n), cls: 'lg-rue', taille: 11, pas: 420, max: 2 }; });
      });
      map.lgEtiquettes.refaire();
    }).catch(function () {});

    // Street-level detail on the live site. When the tiles cannot load, the drawn base stays visible.
    var tuiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { pane: 'tuiles', maxZoom: 19, minZoom: 15, opacity: 0.75, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' });
    var panne = 0;
    tuiles.on('tileerror', function () { if (++panne > 3) map.removeLayer(tuiles); });
    map.on('zoomend', function () { if (panne > 3) return; if (map.getZoom() >= 15) tuiles.addTo(map); else map.removeLayer(tuiles); });
    setTimeout(function () { map.invalidateSize(); }, 150);
    return map;
  }

  /* ---------- Labels that never overlap ----------
     Sources are asked in order (0 = most important). Each one returns points {lat, lng} or lines {ligne: [[lat, lng], ...]}. */
  function etiquettes(map) {
    var sources = [], groupe = L.layerGroup().addTo(map), attente = 0;
    // e = distance between the point and its label
    function boite(p, w, h, o, e) {
      var x = o === 'd' ? p.x + e : o === 'g' ? p.x - e - w : p.x - w / 2, y = o === 'b' ? p.y + e - 1 : o === 'h' ? p.y - e + 1 - h : p.y - h / 2;
      return [x, y, x + w, y + h];
    }
    function dessiner() {
      groupe.clearLayers();
      if (!map._loaded) return;
      var pris = [], t = map.getSize(), marge = 4, compte = 0;
      function libre(b) { return b[0] > marge && b[1] > marge && b[2] < t.x - marge && b[3] < t.y - marge && !pris.some(function (q) { return b[0] < q[2] + 3 && b[2] > q[0] - 3 && b[1] < q[3] + 1 && b[3] > q[1] - 1; }); }
      function poser(p, it, o) {
        var w = it.l || (String(it.texte).length * it.taille * 0.57 + (it.plein ? 12 : 4)), h = it.taille + (it.plein ? 8 : 4), b = boite(p, w, h, o, it.ecart || 8);
        if (!libre(b)) return false;
        pris.push(b);
        var s = el('span', { 'class': 'lg-nom ' + (it.cls || ''), style: 'width:' + w + 'px;height:' + h + 'px;line-height:' + h + 'px;font-size:' + it.taille + 'px;text-align:' + (it.plein || o === 'b' || o === 'h' || o === 'c' ? 'center' : o === 'g' ? 'right' : 'left') + ';' + (it.fond ? 'background:' + it.fond + ';' : '') }, it.texte);
        L.marker(map.containerPointToLatLng([b[0], b[1]]), { pane: 'noms', interactive: false, keyboard: false, icon: L.divIcon({ className: 'lg-noms', html: s.outerHTML, iconSize: [w, h], iconAnchor: [0, 0] }) }).addTo(groupe);
        compte++;
        return true;
      }
      sources.sort(function (a, b) { return a.rang - b.rang; }).forEach(function (src) {
        src.f().forEach(function (it) {
          if (compte > 260) return;
          if (it.ligne) {
            var poses = 0, cumul = it.pas * 0.45, avant = null;
            for (var i = 0; i < it.ligne.length && poses < (it.max || 3); i++) {
              var p = map.latLngToContainerPoint(it.ligne[i]);
              if (avant) {
                var d = Math.hypot(p.x - avant.x, p.y - avant.y), n = Math.max(1, Math.ceil(d / 24));
                for (var k = 1; k <= n && poses < (it.max || 3); k++) {
                  var q = { x: avant.x + (p.x - avant.x) * k / n, y: avant.y + (p.y - avant.y) * k / n };
                  if (q.x < 0 || q.y < 0 || q.x > t.x || q.y > t.y) continue;
                  cumul += d / n;
                  if (cumul >= it.pas && poser(q, it, 'c')) { cumul = 0; poses++; }
                }
              }
              avant = p;
            }
          } else {
            var c = map.latLngToContainerPoint([it.lat, it.lng]);
            if (c.x > -40 && c.y > -40 && c.x < t.x + 40 && c.y < t.y + 40) (it.cotes || ['d', 'g', 'b', 'h']).some(function (o) { return poser(c, it, o); });
          }
        });
      });
    }
    function refaire() { cancelAnimationFrame(attente); attente = requestAnimationFrame(dessiner); }
    map.on('moveend zoomend resize', refaire);
    return { ajouter: function (rang, f) { sources.push({ rang: rang, f: f }); }, refaire: refaire };
  }

  /* ---------- Find a place in Toronto ----------
     "100 Queen St W", "Bloor et Christie", "Kennedy". Uses the City's address points; nothing is sent anywhere. */
  var MOTS = { street: 'st', avenue: 'ave', av: 'ave', road: 'rd', boulevard: 'blvd', drive: 'dr', crescent: 'cres', court: 'crt', ct: 'crt', place: 'pl', west: 'w', ouest: 'w', east: 'e', est: 'e', north: 'n', nord: 'n', south: 's', sud: 's', lane: 'ln', square: 'sq', terrace: 'ter', gardens: 'gdns', circle: 'crcl', parkway: 'pkwy', saint: 'st', rue: '' };
  function simple(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).map(function (w) { return w in MOTS ? MOTS[w] : w; }).filter(Boolean).join(' '); }
  function rien() { return tr('Rien trouvé à Toronto. Essaie « 100 Queen St W », « Bloor et Christie » ou une station.', 'Nothing found in Toronto. Try “100 Queen St W”, “Bloor and Christie” or a station.'); }
  function trouver(v) {
    var m = simple(v.split(',')[0]).match(/^(\d+)[a-z]?\s+(.+)$/), coin = v.split(/\s*(?:\/|&|@|\bet\b|\band\b)\s*/i).map(simple).filter(Boolean);
    if (m) {
      return charger('/data/gratuit/adr-' + m[2][0] + '.json').then(function (d) {
        var r = d[m[2]] ? m[2] : Object.keys(d).filter(function (k) { return k.indexOf(m[2]) === 0; }).sort(function (a, b) { return d[b].length - d[a].length; })[0];
        if (!r) return null;
        var p = d[r].reduce(function (a, b) { return Math.abs(b[0] - m[1]) < Math.abs(a[0] - m[1]) ? b : a; });
        return { la: p[1], lo: p[2], nom: tr('Près du ', 'Near ') + p[0] + ' ' + r.replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }) };
      });
    }
    return charger('/data/transport.json').then(function (t) {
      var n = norme(v), s = coin.length < 2 && (t.stations.filter(function (x) { return norme(x[0]) === n || norme(x[0] + 'station') === n; })[0] || t.stations.filter(function (x) { return n.length > 3 && norme(x[0]).indexOf(n) === 0; })[0]);
      if (s) return { la: s[1], lo: s[2], nom: 'Station ' + s[0] };
      return charger('/data/gratuit/adr-x.json').then(function (d) {
        var c = coin.length > 1 ? coin : [simple(v)];
        var k = Object.keys(d).filter(function (q) { var s = q.split(' / ').map(simple); return c.every(function (x) { var w = x.split(' '); return s.some(function (y) { var v = y.split(' '); return v[0] === w[0] && w.every(function (m) { return v.indexOf(m) > -1; }); }); }) && (c.length < 2 || s.length > 1); });
        if (!k.length) return null;
        var p = d[k[c.length < 2 ? k.length >> 1 : 0]];
        return { la: p[0], lo: p[1], nom: c.length > 1 ? k[0].split(' / ').slice(0, 3).join(' / ') : v + tr('. Ajoute un numéro pour être plus précis.', '. Add a number to be more precise.') };
      });
    });
  }
  // Rejects with a sentence that can be shown to the visitor.
  function position() {
    return new Promise(function (ok, non) {
      if (!navigator.geolocation) { non(tr('Ton appareil ne donne pas sa position. Écris une adresse.', 'Your device does not share its location. Type an address.')); return; }
      navigator.geolocation.getCurrentPosition(function (p) {
        var la = p.coords.latitude, lo = p.coords.longitude;
        if (Math.abs(la - 43.72) > 0.16 || Math.abs(lo + 79.38) > 0.28) non(tr('Tu n’es pas à Toronto en ce moment. Écris une adresse.', 'You are not in Toronto right now. Type an address.'));
        else ok({ la: la, lo: lo, nom: tr('Autour de ta position. Elle reste sur ton appareil.', 'Around your location. It stays on your device.') });
      }, function () { non(tr('Position refusée ou introuvable. Écris une adresse.', 'Location refused or not found. Type an address.')); }, { enableHighAccuracy: true, timeout: 10000 });
    });
  }
  function repere(map, p) { return L.circleMarker([p.la, p.lo], { radius: 8, color: '#fff', weight: 3, fillColor: '#1a1a1a', fillOpacity: 1, interactive: false }).addTo(map); }

  // Calls back when the visitor switches between French and English.
  function surLangue(f) { var avant = en(); new MutationObserver(function () { if (en() !== avant) { avant = en(); f(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] }); }

  return { en: en, tr: tr, norme: norme, charger: charger, dec: dec, el: el, carte: carte, court: court, surLangue: surLangue, trouver: trouver, position: position, repere: repere, rien: rien };
})();
