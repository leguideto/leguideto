/* ============================================================
   leGuideTO — gratuit.js
   Where parking is free, for the day, time and length of stay you pick.
   Data: /data/gratuit/ — City of Toronto by-laws (Municipal Code, Chapters 910 and 950,
   permit parking areas), read on December 24, 2026.
   Rule order adapted from the open-source project ParkFreeTO (MIT licence).
   ============================================================ */
window.LGGratuit = (function () {
  'use strict';

  /* ---------- Rules ---------- */
  // Lower number wins. S no stopping, N no parking, V reserved, U unknown, P paid, R permit, Q permit likely, L time limit.
  var RANG = { S: 1, N: 2, V: 2, U: 3, P: 4, R: 5, Q: 5, L: 6 };
  function j2(n) { return (n < 10 ? '0' : '') + n; }
  function cle(d) { return d.getFullYear() + '-' + j2(d.getMonth() + 1) + '-' + j2(d.getDate()); }
  function plus(d, min) { return new Date(d.getTime() + min * 60000); }

  var feries = {};
  function joursFeries(a) {
    if (feries[a]) return feries[a];
    function nieme(m, js, n) { var d = new Date(a, m, 1); return new Date(a, m, 1 + (js - d.getDay() + 7) % 7 + 7 * (n - 1)); }
    function reporte(d) { var w = d.getDay(); return w === 6 ? new Date(a, d.getMonth(), d.getDate() + 2) : w === 0 ? new Date(a, d.getMonth(), d.getDate() + 1) : d; }
    var x = a % 19, b = Math.floor(a / 100), c = a % 100, h = (19 * x + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
    var l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((x + 11 * h + 22 * l) / 451), mois = Math.floor((h + l - 7 * m + 114) / 31), jour = (h + l - 7 * m + 114) % 31 + 1;
    var vic = new Date(a, 4, 24); while (vic.getDay() !== 1) vic.setDate(vic.getDate() - 1);
    var noel = new Date(a, 11, 25), apres = new Date(a, 11, 26), w = noel.getDay();
    if (w === 6) { noel = new Date(a, 11, 27); apres = new Date(a, 11, 28); }
    if (w === 0) { noel = new Date(a, 11, 26); apres = new Date(a, 11, 27); }
    if (w === 5) apres = new Date(a, 11, 28);
    var o = {};
    [reporte(new Date(a, 0, 1)), nieme(1, 1, 3), new Date(a, mois - 1, jour - 2), vic, reporte(new Date(a, 6, 1)), nieme(7, 1, 1), nieme(8, 1, 1), nieme(9, 1, 2), noel, apres].forEach(function (d) { o[cle(d)] = 1; });
    return (feries[a] = o);
  }
  function ferie(d) { return !!joursFeries(d.getFullYear())[cle(d)]; }

  function active(r, t, fer) {
    var w = r.w || {}, d = cle(t);
    if (r.d && d < r.d) return false;
    if (r.f && d > r.f) return false;
    if (w.dr && (d < w.dr[0] || d > w.dr[1])) return false;
    if (w.md) { var x = (t.getMonth() + 1) * 100 + t.getDate(), a = w.md[0], b = w.md[1]; if (a <= b ? (x < a || x > b) : (x < a && x > b)) return false; }
    if (w.m && !((w.m >> t.getMonth()) & 1)) return false;
    if (w.dom && (t.getDate() < w.dom[0] || t.getDate() > w.dom[1])) return false;
    var js = (t.getDay() + 6) % 7, mn = t.getHours() * 60 + t.getMinutes();
    if (fer) { if (w.xh) return false; if (w.hs) js = 6; }
    return (w.w || [[127, 0, 1440]]).some(function (p) { return ((p[0] >> js) & 1) && mn >= p[1] && mn < p[2]; });
  }
  // State of one curb at time t: {c: 'F' free | 'P' paid | 'R' permit | 'N' not allowed | 'U' unknown, m: longest stay in minutes}
  function etat(regles, t) {
    var fer = ferie(t), mieux = null, limite = 180, vu = false;
    regles.forEach(function (r) {
      if (!active(r, t, fer)) return;
      if (r.c === 'L' && r.m) limite = vu ? Math.min(limite, r.m) : r.m, vu = true;
      if (!mieux || RANG[r.c] < RANG[mieux.c]) mieux = r;
    });
    if (!mieux || mieux.c === 'L') return { c: 'F', m: limite };
    if (mieux.c === 'P') return { c: 'P', m: Math.min(mieux.m || 180, vu ? limite : Infinity), p: mieux.$ };
    return { c: mieux.c === 'R' || mieux.c === 'Q' ? 'R' : mieux.c === 'U' ? 'U' : 'N', m: 0, v: mieux.c === 'V' };
  }
  // Minutes you can stay for free from t (0 when it is not free).
  function duree(regles, t) {
    var e = etat(regles, t);
    if (e.c !== 'F') return 0;
    var n = 15 - t.getMinutes() % 15;
    while (n < e.m && etat(regles, plus(t, n)).c === 'F') n += 15;
    if (n >= e.m) return e.m;
    // It stops being free before this quarter hour ends: find the minute, and round down so we never promise too much.
    var m = Math.max(0, n - 15);
    while (m < n && etat(regles, plus(t, m)).c === 'F') m++;
    return Math.floor(m / 5) * 5;
  }

  /* ---------- Map ---------- */
  function monter(bloc) {
    var tr = LG.tr, el = LG.el;
    var COUL = { F: '#12813f', P: '#2272c3', R: '#8a5bd1', N: '#d9636b', U: '#a3a3ab' };
    var NOMS = [['F', 'Gratuit', 'Free'], ['P', 'Payant', 'Paid'], ['R', 'Permis', 'Permit'], ['N', 'Interdit', 'Not allowed'], ['U', 'À vérifier', 'To check']];
    var voir = { F: true, P: true, R: false, N: false, U: false }, quand, sejour = 60, choix = null, liste = null, carreaux = {}, dessines = [], rangFin = 0;

    function maintenant() {
      var p = {};
      new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date()).forEach(function (x) { p[x.type] = +x.value; });
      return new Date(p.year, p.month - 1, p.day, p.hour, Math.floor(p.minute / 15) * 15);
    }
    quand = maintenant();

    var jour = el('input', { type: 'date', id: 'g-jour' }), heure = el('select', { id: 'g-heure' }), pendant = el('select', { id: 'g-duree' });
    var lj = el('label', { 'for': 'g-jour' }), lh = el('label', { 'for': 'g-heure' }), ld = el('label', { 'for': 'g-duree' }), btnMaint = el('button', { type: 'button', 'class': 'lien', clic: function () { quand = maintenant(); remplir(); recalculer(); } });
    var champ = el('input', { type: 'text', maxlength: 60, 'aria-label': 'Adresse / Address' }), form = el('form', { 'class': 'carte-form', autocomplete: 'off' }, [champ, el('button', { type: 'submit', 'class': 'btn' }, '')]);
    var pres = el('button', { type: 'button', 'class': 'lien', clic: autour }), dit = el('p', { 'class': 'carte-reponse', role: 'status', 'aria-live': 'polite' });
    var boutons = el('div', { 'class': 'couches', role: 'group', 'aria-label': 'Légende / Legend' });
    var div = el('div', { 'class': 'lg-carte', role: 'application', 'aria-label': 'Carte du stationnement gratuit / Free parking map' }), avis = el('p', { 'class': 'carte-avis', hidden: 'hidden' }), pan = el('div', { 'class': 'carte-panneau', 'aria-live': 'polite' });
    [el('div', { 'class': 'moment' }, [el('div', {}, [lj, jour]), el('div', {}, [lh, heure]), el('div', {}, [ld, pendant]), btnMaint]), form, pres, dit, boutons,
      el('div', { 'class': 'carte-grille' }, [el('div', { 'class': 'carte-gauche carte-cadre2' }, [div, avis]), pan])].forEach(function (x) { bloc.appendChild(x); });
    var map = LG.carte(div).setView([43.6612, -79.4205], 15.5);
    map.attributionControl.addAttribution('Ville de Toronto');
    map.createPane('bords').style.zIndex = 430;
    map.getPane('bords').style.pointerEvents = 'none';
    var toile = el('canvas', { 'class': 'leaflet-zoom-hide' }), cx = toile.getContext('2d'), repere = null;
    map.getPane('bords').appendChild(toile);
    // Small streets are not in the drawn base: they are added in white, under the coloured sides.
    var sol = el('canvas', { 'class': 'leaflet-zoom-hide' }), sx = sol.getContext('2d');
    map.getPane('rues').appendChild(sol);
    map.lgEtiquettes.ajouter(8, function () {
      if (map.getZoom() < 16) return [];
      var vu = {}, b = map.getBounds(), o = [];
      Object.keys(carreaux).forEach(function (c) { (carreaux[c].F || []).forEach(function (f) { if (!f.n || f.cote || f.p.length < 2 || f.LA < b.getSouth() || f.la > b.getNorth() || f.LO < b.getWest() || f.lo > b.getEast()) return; var l = Math.hypot(f.LA - f.la, f.LO - f.lo); if (!vu[f.n] || vu[f.n].l < l) vu[f.n] = { l: l, p: f.p }; }); });
      Object.keys(vu).forEach(function (n) { var p = vu[n].p, a = p[0], z = p[p.length - 1]; o.push({ lat: (a[0] + z[0]) / 2, lng: (a[1] + z[1]) / 2, cotes: ['c'], texte: LG.court(n), cls: 'lg-rue', taille: 11 }); });
      return o;
    });

    function heureTexte(d) { var h = d.getHours(), m = d.getMinutes(); return LG.en() ? (h === 0 && !m ? 'midnight' : h === 12 && !m ? 'noon' : ((h + 11) % 12 + 1) + (m ? ':' + j2(m) : '') + (h < 12 ? ' a.m.' : ' p.m.')) : (h === 0 && !m ? 'minuit' : h === 12 && !m ? 'midi' : h + ' h' + (m ? ' ' + j2(m) : '')); }
    function dureeTexte(m) { var h = Math.floor(m / 60), r = m % 60; return h ? h + ' h' + (r ? ' ' + j2(r) : '') : r + ' min'; }
    function remplir() {
      jour.value = cle(quand);
      heure.innerHTML = ''; pendant.innerHTML = '';
      for (var i = 0; i < 96; i++) heure.appendChild(el('option', { value: i, selected: i === quand.getHours() * 4 + quand.getMinutes() / 15 }, heureTexte(new Date(2026, 0, 1, 0, i * 15))));
      [15, 30, 60, 120, 180].forEach(function (m) { pendant.appendChild(el('option', { value: m, selected: m === sejour }, dureeTexte(m))); });
      lj.textContent = tr('Jour', 'Day'); lh.textContent = tr('Arrivée', 'Arrival'); ld.textContent = tr('Pendant', 'For'); btnMaint.textContent = tr('Maintenant', 'Now');
      champ.placeholder = tr('Adresse, coin de rue ou station', 'Address, corner or station'); form.lastChild.textContent = tr('Chercher', 'Search'); pres.textContent = tr('Autour de ma position', 'Around my location');
      avis.textContent = tr('Zoome pour voir les rues.', 'Zoom in to see the streets.');
      boutons.innerHTML = '';
      NOMS.forEach(function (n) { boutons.appendChild(el('button', { type: 'button', 'class': 'couche-btn', 'aria-pressed': String(voir[n[0]]), clic: function () { voir[n[0]] = !voir[n[0]]; remplir(); dessiner(); } }, [el('i', { 'class': 'rond', style: 'background:' + COUL[n[0]] }), tr(n[1], n[2])])); });
    }

    /* Data: one file per area, loaded when it comes into view */
    function nomTuile(la, lo) { var n = 8192, r = la * Math.PI / 180; return [Math.floor((lo + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n)]; }
    function besoin() {
      if (!liste || map.getZoom() < 14) return;
      var b = map.getBounds(), a = nomTuile(b.getNorth(), b.getWest()), z = nomTuile(b.getSouth(), b.getEast());
      for (var x = a[0]; x <= z[0]; x++) for (var y = a[1]; y <= z[1]; y++) charger(x + '-' + y);
    }
    function charger(k) {
      if (carreaux[k] || liste.indexOf(k) < 0) return;
      carreaux[k] = { attend: true };
      LG.charger('/data/gratuit/' + k + '.json').then(function (d) {
        d.G = d.g.map(function (g) { return { r: g.map(function (i) { return d.r[i]; }) }; });
        d.F = d.f.map(function (f) { var p = LG.dec(f[4]); return { n: d.n[f[0]], cote: f[1], s: f[2], g: d.G[f[3]], p: p, e: [d.n[f[5]], d.n[f[6]]], la: Math.min.apply(null, p.map(function (q) { return q[0]; })), lo: Math.min.apply(null, p.map(function (q) { return q[1]; })), LA: Math.max.apply(null, p.map(function (q) { return q[0]; })), LO: Math.max.apply(null, p.map(function (q) { return q[1]; })) }; });
        carreaux[k] = d; calculer(d); dessiner();
      }).catch(function () { delete carreaux[k]; dit.textContent = tr('Une partie de la carte ne se charge pas. Réessaie dans un moment.', 'Part of the map did not load. Try again in a moment.'); });
    }
    function calculer(d) { d.G.forEach(function (g) { var e = etat(g.r, quand); g.c = e.c; g.ok = e.c !== 'F' || duree(g.r, quand) >= sejour; }); }
    function recalculer() { Object.keys(carreaux).forEach(function (k) { if (carreaux[k].G) calculer(carreaux[k]); }); dessiner(); panneau(); }

    /* Drawing: each side of the street is moved a little from the middle */
    function dessiner() {
      var t = map.getSize(), z = map.getZoom(), k = window.devicePixelRatio || 1;
      avis.hidden = z >= 14;
      [[toile, cx], [sol, sx]].forEach(function (c) {
        if (c[0].width !== t.x * k || c[0].height !== t.y * k) { c[0].width = t.x * k; c[0].height = t.y * k; c[0].style.width = t.x + 'px'; c[0].style.height = t.y + 'px'; }
        L.DomUtil.setPosition(c[0], map.containerPointToLayerPoint([0, 0]));
        c[1].setTransform(k, 0, 0, k, 0, 0); c[1].clearRect(0, 0, t.x, t.y);
      });
      dessines = [];
      if (z < 14) return;
      var b = map.getBounds().pad(0.05), ec = [1.6, 2.4, 4.6, 8, 14][Math.max(0, Math.min(4, Math.round(z) - 14))], ep = Math.max(1.8, Math.min(7, 2.2 + (z - 14) * 1.25)), par = {};
      sx.beginPath();
      Object.keys(carreaux).forEach(function (c) {
        (carreaux[c].F || []).forEach(function (f) {
          if (f.LA < b.getSouth() || f.la > b.getNorth() || f.LO < b.getWest() || f.lo > b.getEast()) return;
          var e = f.g.c, court = e === 'F' && !f.g.ok;
          var p = f.p.map(function (q) { return map.latLngToContainerPoint(q); });
          p.forEach(function (q, i) { if (i) sx.lineTo(q.x, q.y); else sx.moveTo(q.x, q.y); });
          if (!voir[e] && f !== choix) return;
          var s = f.cote ? 1 : -1, o = [];
          for (var i = 0; i < p.length; i++) {
            var u = p[Math.max(0, i - 1)], v = p[Math.min(p.length - 1, i + 1)], dx = v.x - u.x, dy = v.y - u.y, n = Math.hypot(dx, dy) || 1;
            o.push([p[i].x - dy / n * ec * s, p[i].y + dx / n * ec * s]);
          }
          var d = { f: f, o: o, w: e === 'N' || e === 'U' ? ep * 0.6 : ep };
          dessines.push(d);
          (par[court ? 'court' : e] = par[court ? 'court' : e] || []).push(d);
        });
      });
      sx.lineCap = 'round'; sx.lineJoin = 'round'; sx.strokeStyle = '#fff'; sx.lineWidth = Math.max(1.5, ec * 1.9); sx.stroke();
      cx.lineCap = 'butt'; cx.lineJoin = 'round';
      ['U', 'N', 'R', 'P', 'court', 'F'].forEach(function (e) {
        if (!par[e]) return;
        cx.beginPath();
        par[e].forEach(function (d) { cx.moveTo(d.o[0][0], d.o[0][1]); for (var i = 1; i < d.o.length; i++) cx.lineTo(d.o[i][0], d.o[i][1]); });
        cx.lineWidth = par[e][0].w; cx.strokeStyle = e === 'court' ? '#9fd3b4' : COUL[e]; cx.stroke();
      });
      if (choix) dessines.forEach(function (d) { if (d.f !== choix) return; [[ep + 6, '#1a1a1a'], [ep + 1, choix.g.c === 'F' && !choix.g.ok ? '#9fd3b4' : COUL[choix.g.c]]].forEach(function (q) { cx.beginPath(); cx.moveTo(d.o[0][0], d.o[0][1]); for (var i = 1; i < d.o.length; i++) cx.lineTo(d.o[i][0], d.o[i][1]); cx.lineWidth = q[0]; cx.strokeStyle = q[1]; cx.stroke(); }); });
    }
    function plusProche(p) {
      var m = 16, r = null;
      dessines.forEach(function (d) { for (var i = 1; i < d.o.length; i++) { var a = d.o[i - 1], b = d.o[i], dx = b[0] - a[0], dy = b[1] - a[1], u = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / (dx * dx + dy * dy || 1))), q = Math.hypot(p.x - a[0] - u * dx, p.y - a[1] - u * dy); if (q < m) { m = q; r = d.f; } } });
      return r;
    }

    /* Panel */
    function phrase(e) { return e.c === 'F' ? tr('Gratuit', 'Free') + (e.m < 180 ? tr(', ' + dureeTexte(e.m) + ' au maximum', ', up to ' + dureeTexte(e.m)) : tr(', 3 h au maximum', ', up to 3 h')) : e.c === 'P' ? tr('Payant', 'Paid') + (e.p ? ', ' + (LG.en() ? '$' + (e.p / 100).toFixed(2) : (e.p / 100).toFixed(2).replace('.', ',') + ' $') + tr(' l’heure', ' an hour') : '') : e.c === 'R' ? tr('Permis obligatoire', 'Permit required') : e.c === 'U' ? tr('À vérifier sur le panneau', 'Check the sign') : e.v ? tr('Place réservée', 'Reserved') : tr('Stationnement interdit', 'No parking'); }
    function panneau() {
      pan.innerHTML = '';
      function a(x) { pan.appendChild(x); }
      if (!choix) {
        a(el('h3', {}, tr('Touche un bord de rue', 'Tap a side of the street')));
        a(el('p', {}, tr('Vert : c’est gratuit au moment choisi. Vert pâle : c’est gratuit, mais moins longtemps que la durée demandée.', 'Green: free at the time you picked. Pale green: free, but for less time than you asked.')));
        a(el('p', {}, tr('Sans panneau, la règle de Toronto est de 3 heures au maximum, le jour comme la nuit.', 'With no sign, the Toronto rule is 3 hours at most, day or night.')));
        a(el('p', { 'class': 'avis' }, tr('Cette carte lit les règlements de la Ville, pas les panneaux. Environ un règlement sur dix n’a pas pu être placé. Lis toujours le panneau avant de partir.', 'This map reads City by-laws, not signs. About one by-law rule in ten could not be placed. Always read the sign before you walk away.')));
        return;
      }
      var g = choix.g, e = etat(g.r, quand), d = duree(g.r, quand), cote = { n: ['Côté nord', 'North side'], s: ['Côté sud', 'South side'], e: ['Côté est', 'East side'], o: ['Côté ouest', 'West side'] }[choix.s];
      a(el('h3', {}, choix.n || tr('Rue sans nom', 'Unnamed street')));
      if (cote) a(el('p', {}, tr(cote[0], cote[1]) + (choix.e[0] && choix.e[1] ? tr(', entre ', ', between ') + choix.e[0] + tr(' et ', ' and ') + choix.e[1] : '') + '.'));
      a(el('p', { 'class': 'verdict', style: 'color:' + (e.c === 'U' ? '#5c5c63' : e.c === 'N' ? '#b3202a' : COUL[e.c]) }, e.c === 'F' ? tr('Gratuit jusqu’à ' + heureTexte(plus(quand, d)), 'Free until ' + heureTexte(plus(quand, d))) : phrase(e)));
      if (e.c === 'F') a(el('p', {}, tr('En arrivant à ' + heureTexte(quand) + ', tu peux rester ' + dureeTexte(d) + '.', 'If you arrive at ' + heureTexte(quand) + ', you can stay ' + dureeTexte(d) + '.')));
      // The whole day, one line per change
      var debut = new Date(quand.getFullYear(), quand.getMonth(), quand.getDate()), L_ = [], avant = null;
      for (var i = 0; i < 96; i++) { var x = etat(g.r, plus(debut, i * 15 + 1)), s = phrase(x); if (s !== avant) { L_.push([i, s, x.c]); avant = s; } }
      a(el('h4', {}, tr('Ce jour-là', 'That day')));
      a(el('ul', { 'class': 'horaire' }, L_.map(function (l, i) { var fin = i + 1 < L_.length ? L_[i + 1][0] : 96; return el('li', {}, [el('i', { 'class': 'rond', style: 'background:' + COUL[l[2]] }), el('span', {}, [el('strong', {}, L_.length === 1 ? tr('Toute la journée', 'All day') : heureTexte(plus(debut, l[0] * 15)) + tr(' à ', ' to ') + heureTexte(plus(debut, fin * 15))), tr(' : ', ': ') + l[1]])]); })));
      if (g.r.some(function (r) { return r.c === 'Q' || r.c === 'R'; })) a(el('p', { 'class': 'petit' }, tr('Les heures du permis sont approximatives.', 'Permit hours are approximate.')));
      a(el('p', { 'class': 'avis' }, tr('Lu dans les règlements de la Ville. Une entrée de garage, des travaux ou la neige peuvent changer la règle : le panneau a toujours raison.', 'Read in City by-laws. A driveway, roadwork or snow can change the rule: the sign is always right.')));
      var m = choix.p[choix.p.length >> 1];
      a(el('p', {}, el('a', { href: 'https://www.google.com/maps/dir/?api=1&destination=' + m[0] + ',' + m[1], target: '_blank', rel: 'noopener' }, tr('Itinéraire', 'Directions'))));
      a(el('p', {}, [el('a', { href: 'https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=' + m[0] + ',' + m[1], target: '_blank', rel: 'noopener' }, tr('Voir la rue et ses panneaux', 'See the street and its signs')), tr(' (Street View, les images peuvent dater)', ' (Street View, images may be old)')]));
    }

    /* Search. The address never leaves the browser. */
    var MOTS = { street: 'st', avenue: 'ave', av: 'ave', road: 'rd', boulevard: 'blvd', drive: 'dr', crescent: 'cres', court: 'crt', ct: 'crt', place: 'pl', west: 'w', ouest: 'w', east: 'e', est: 'e', north: 'n', nord: 'n', south: 's', sud: 's', lane: 'ln', square: 'sq', terrace: 'ter', gardens: 'gdns', circle: 'crcl', parkway: 'pkwy', saint: 'st', rue: '' };
    function simple(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).map(function (w) { return w in MOTS ? MOTS[w] : w; }).filter(Boolean).join(' '); }
    function aller(la, lo, nom) { if (repere) map.removeLayer(repere); repere = L.circleMarker([la, lo], { radius: 8, color: '#fff', weight: 3, fillColor: '#1a1a1a', fillOpacity: 1, interactive: false }).addTo(map); choix = null; map.setView([la, lo], 16.5); panneau(); dit.textContent = nom; }
    function rien() { dit.textContent = tr('Rien trouvé à Toronto. Essaie « 100 Queen St W », « Bloor et Christie » ou une station.', 'Nothing found in Toronto. Try “100 Queen St W”, “Bloor and Christie” or a station.'); }
    function chercher(v) {
      var m = simple(v.split(',')[0]).match(/^(\d+)[a-z]?\s+(.+)$/), coin = v.split(/\s*(?:\/|&|@|\bet\b|\band\b)\s*/i).map(simple).filter(Boolean);
      dit.textContent = tr('Recherche…', 'Searching…');
      if (m) {
        return LG.charger('/data/gratuit/adr-' + m[2][0] + '.json').then(function (d) {
          var r = Object.keys(d).filter(function (k) { return k === m[2]; })[0] || Object.keys(d).filter(function (k) { return k.indexOf(m[2]) === 0; }).sort(function (a, b) { return d[b].length - d[a].length; })[0];
          if (!r) return rien();
          var p = d[r].reduce(function (a, b) { return Math.abs(b[0] - m[1]) < Math.abs(a[0] - m[1]) ? b : a; });
          aller(p[1], p[2], tr('Près du ', 'Near ') + p[0] + ' ' + r.replace(/\b[a-z]/g, function (c) { return c.toUpperCase(); }));
        });
      }
      return LG.charger('/data/transport.json').then(function (t) {
        var n = LG.norme(v), s = coin.length < 2 && (t.stations.filter(function (x) { return LG.norme(x[0]) === n || LG.norme(x[0] + 'station') === n; })[0] || t.stations.filter(function (x) { return n.length > 3 && LG.norme(x[0]).indexOf(n) === 0; })[0]);
        if (s) return aller(s[1], s[2], tr('Station ', 'Station ') + s[0]);
        return LG.charger('/data/gratuit/adr-x.json').then(function (d) {
          var c = coin.length > 1 ? coin : [simple(v)];
          var k = Object.keys(d).filter(function (q) { var s = q.split(' / ').map(simple); return c.every(function (x) { var w = x.split(' '); return s.some(function (y) { var v = y.split(' '); return v[0] === w[0] && w.every(function (m) { return v.indexOf(m) > -1; }); }); }) && (c.length < 2 || s.length > 1); });
          if (!k.length) return rien();
          var p = d[k[c.length < 2 ? k.length >> 1 : 0]];
          aller(p[0], p[1], c.length > 1 ? k[0].split(' / ').slice(0, 3).join(' / ') : v + tr('. Ajoute un numéro pour être plus précis.', '. Add a number to be more precise.'));
        });
      });
    }
    form.addEventListener('submit', function (e) { e.preventDefault(); if (champ.value.trim()) chercher(champ.value).catch(rien); });
    function autour() {
      if (!navigator.geolocation) { dit.textContent = tr('Ton appareil ne donne pas sa position.', 'Your device does not share its location.'); return; }
      dit.textContent = tr('Je cherche ta position…', 'Finding your location…');
      navigator.geolocation.getCurrentPosition(function (p) {
        if (Math.abs(p.coords.latitude - 43.72) > 0.16 || Math.abs(p.coords.longitude + 79.38) > 0.28) { dit.textContent = tr('Tu n’es pas à Toronto en ce moment. Écris une adresse.', 'You are not in Toronto right now. Type an address.'); return; }
        aller(p.coords.latitude, p.coords.longitude, tr('Autour de ta position. Elle reste sur ton appareil.', 'Around your location. It stays on your device.'));
      }, function () { dit.textContent = tr('Position refusée ou introuvable. Écris une adresse.', 'Location refused or not found. Type an address.'); }, { enableHighAccuracy: true, timeout: 10000 });
    }

    function moment() { var j = jour.value.split('-'); if (j.length !== 3) return; quand = new Date(+j[0], j[1] - 1, +j[2], Math.floor(heure.value / 4), heure.value % 4 * 15); sejour = +pendant.value; recalculer(); }
    [jour, heure, pendant].forEach(function (x) { x.addEventListener('change', moment); });
    map.on('moveend zoomend resize', function () { besoin(); dessiner(); });
    map.on('click', function (e) { choix = plusProche(e.containerPoint); dessiner(); panneau(); });
    LG.charger('/data/gratuit/index.json').then(function (d) { liste = d.t; besoin(); }).catch(function () { pan.textContent = tr('La carte n’est pas disponible pour le moment.', 'The map is not available right now.'); });
    remplir(); panneau();
    LG.surLangue(function () { if (document.contains(bloc)) { remplir(); panneau(); dit.textContent = ''; } });
    bloc.lgCarte = map;
    bloc.lgChoisir = function (f) { choix = f; dessiner(); panneau(); };
    bloc.lgDessines = function () { return dessines; };
  }

  // Two views on the page: prices, or free parking (built the first time it is opened).
  function modes() {
    var barre = document.getElementById('modes'), prix = document.getElementById('stationnement'), libre = document.getElementById('gratuit');
    if (!barre || !prix || !libre) return;
    function montrer(m) {
      prix.hidden = m !== 'prix'; libre.hidden = m !== 'gratuit';
      barre.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === m)); });
      if (m === 'gratuit' && !libre.lgCarte) monter(libre);
      var c = m === 'gratuit' ? libre.lgCarte : prix.lgCarte;
      if (c) c.invalidateSize();
    }
    barre.querySelectorAll('button').forEach(function (b) { b.addEventListener('click', function () { montrer(b.getAttribute('data-mode')); }); });
    montrer((window.__ancre || location.hash) === '#gratuit' ? 'gratuit' : 'prix');
  }
  if (typeof document !== 'undefined') modes();
  return { etat: etat, duree: duree, active: active, modes: modes };
})();
