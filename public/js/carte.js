/* ============================================================
   leGuideTO — carte.js
   Interactive map of Toronto (same data as the "Torontois 101" reels).
   Data: /data/carte-toronto.json
     City of Toronto Open Data (158 neighbourhoods, former municipalities, TTC lines)
     Statistics Canada 2021 (postal code areas)
   No external library, no tiles: plain SVG.
   ============================================================ */
(function () {
  'use strict';
  var root = document.getElementById('carte');
  if (!root) return;

  var NS = 'http://www.w3.org/2000/svg';
  var FSA = { M1: '#ff9696', M2: '#ffc378', M3: '#f8e16e', M4: '#96c8ff', M5: '#b9a5ff', M6: '#8cdca0', M8: '#ffa5d7', M9: '#a5e1e1' };
  var VILLE = { 'Ancienne ville de Toronto': '#b9a5ff', 'East York': '#96c8ff', 'York': '#f8e16e', 'North York': '#ffc378', 'Scarborough': '#ff9696', 'Etobicoke': '#a5e1e1' };
  var DOUX = ['#ffd9d9', '#ffe6c7', '#fdf3bd', '#d6e9ff', '#e4dcff', '#d3f2da', '#ffdff0', '#d8f2f2'];
  var LIGNE = { '1': '#f0b400', '2': '#00a050', '4': '#a51e87', '5': '#f07d00', '6': '#8c8c8c', OL: '#0073c8' };
  var REGION = {
    Peel: ['#ffc88c', 'Mississauga', 'Brampton', 'Caledon'],
    Halton: ['#afdea5', 'Oakville', 'Burlington', 'Milton', 'Halton Hills'],
    York: ['#cdb9f0', 'Vaughan', 'Markham', 'Richmond Hill', 'Aurora', 'Newmarket', 'King', 'Whitchurch-Stouffville', 'East Gwillimbury', 'Georgina'],
    Durham: ['#a9d3f5', 'Pickering', 'Ajax', 'Whitby', 'Oshawa', 'Clarington', 'Uxbridge', 'Scugog', 'Brock']
  };
  var PETITES = { Aurora: 1, Newmarket: 1, 'East Gwillimbury': 1, 'Whitchurch-Stouffville': 1, Ajax: 1, 'Halton Hills': 1, 'Richmond Hill': 1 };

  var svg = root.querySelector('svg'), panneau = document.getElementById('carte-panneau');
  var retour = document.getElementById('carte-retour'), recherche = document.getElementById('carte-code');
  var reponse = document.getElementById('carte-reponse'), liste = document.getElementById('carte-quartiers');
  var D = null, vue = [0, 0, 1000, 737], anim = 0, etat = { couche: 'codes', secteur: null, code: null };

  function en() { return document.documentElement.getAttribute('lang') === 'en'; }
  function tr(fr, an) { return en() ? an : fr; }
  function norme(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
  function el(nom, attrs, parent) {
    var e = document.createElementNS(NS, nom);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function texte(parent, x, y, s, cls) {
    var t = el('text', { x: x, y: y, 'class': cls }, parent);
    t.textContent = s;
    return t;
  }

  /* ---------- Camera ---------- */
  function poserVue(v) {
    vue = v;
    svg.setAttribute('viewBox', v.map(function (n) { return n.toFixed(2); }).join(' '));
    svg.style.setProperty('--p', (v[2] / Math.max(svg.clientWidth, 1)).toFixed(4) + 'px');
  }
  function volerVers(v) {
    cancelAnimationFrame(anim);
    var a = vue.slice(), t0 = null;
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) { poserVue(v); return; }
    function pas(t) {
      if (t0 === null) t0 = t;
      var k = Math.min(1, (t - t0) / 650), e = k * k * (3 - 2 * k);
      poserVue(a.map(function (n, i) { return n + (v[i] - n) * e; }));
      if (k < 1) anim = requestAnimationFrame(pas);
    }
    anim = requestAnimationFrame(pas);
  }
  function hauteur() { return etat.couche === 'gta' ? D.hg : D.h; }
  function entiere() { return [0, 0, D.w, hauteur()]; }
  function cadrer(b, marge) {
    var r = D.w / hauteur(), w = b.width * marge, h = b.height * marge;
    if (w / h < r) w = h * r; else h = w / r;
    return [b.x + b.width / 2 - w / 2, b.y + b.height / 2 - h / 2, w, h];
  }

  /* ---------- Labels that never overlap ---------- */
  // Each label tries several positions around its point (in screen pixels) and is hidden when none is free.
  var AUTOUR = [[0, 16, 'middle'], [0, -16, 'middle'], [10, 0, 'start'], [-10, 0, 'end'], [10, 13, 'start'], [-10, 13, 'end'], [10, -13, 'start'], [-10, -13, 'end']];
  function placer(p, pris, textes, taille, places) {
    textes.forEach(function (t) {
      var x = +t.getAttribute('x') / p, y = +t.getAttribute('y') / p, w = t.textContent.length * taille * 0.58, h = taille * 1.25, bon = null;
      places.some(function (o) {
        var g = x + o[0] - (o[2] === 'middle' ? w / 2 : o[2] === 'end' ? w : 0), b = [g, y + o[1] - h / 2, g + w, y + o[1] + h / 2];
        var libre = !pris.some(function (q) { return b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]; });
        if (libre) { bon = o; pris.push(b); }
        return libre;
      });
      t.style.visibility = bon ? '' : 'hidden';
      if (bon) { t.style.textAnchor = bon[2]; t.style.transform = 'translate(calc(var(--p) * ' + bon[0] + '), calc(var(--p) * ' + bon[1] + '))'; }
    });
  }
  function toutPlacer(v) {
    var p = v[2] / Math.max(svg.clientWidth, 1), pris = [], ici = [[0, 0, 'middle']];
    function tous(sel) { return Array.prototype.slice.call(svg.querySelectorAll(sel)); }
    if (etat.couche === 'codes' && etat.secteur) {
      tous('.repere.on circle').forEach(function (c) { var x = c.getAttribute('cx') / p, y = c.getAttribute('cy') / p; pris.push([x - 7, y - 7, x + 7, y + 7]); });
      placer(p, pris, tous('.repere.on .nom'), 12.5, AUTOUR);
      placer(p, pris, tous('.code.on'), 12, ici);
    } else if (etat.couche === 'gta') {
      placer(p, pris, tous('.ville.to').concat(tous('.ville:not(.to):not(.petite)'), tous('.ville.petite')), 12, [[0, 0, 'middle'], [0, 10, 'middle'], [0, -10, 'middle']]);
    }
  }

  /* ---------- Drawing ---------- */
  function vider() { while (svg.firstChild) svg.removeChild(svg.firstChild); }
  function zone(parent, d, couleur, titre, clic) {
    var p = el('path', { d: d, fill: couleur, 'class': 'z' }, parent);
    if (titre) el('title', {}, p).textContent = titre;
    if (clic) { p.classList.add('clic'); p.addEventListener('click', clic); }
    return p;
  }

  function dessiner() {
    vider();
    var c = etat.couche, g = el('g', {}, svg), h = el('g', {}, svg);
    root.setAttribute('data-couche', c);
    svg.parentNode.style.aspectRatio = D.w + ' / ' + hauteur();
    if (c === 'codes') {
      D.codes.forEach(function (o) {
        var p = zone(g, o.d, FSA[o.c.slice(0, 2)], o.c, function () { choisir(o.s, o.c); });
        p.setAttribute('data-c', o.c); p.setAttribute('data-s', o.s);
      });
      D.secteurs.forEach(function (s) { el('path', { d: s.d, 'class': 'contour', 'data-s': s.k }, h); });
      D.zones.forEach(function (z) { texte(h, z.l[0], z.l[1], z.c, 'gros'); });
      D.codes.forEach(function (o) { texte(h, o.l[0], o.l[1], o.c, 'code').setAttribute('data-s', o.s); });
      Object.keys(D.reperes).forEach(function (s) {
        D.reperes[s].forEach(function (r) {
          var q = el('g', { 'class': 'repere' + (r[4] ? ' fr' : ''), 'data-s': s }, h);
          el('circle', { cx: r[2], cy: r[3] }, q);
          texte(q, r[2], r[3], tr(r[0], r[1]), 'nom');
        });
      });
      marquer();
    } else if (c === 'villes') {
      D.villes.forEach(function (o) {
        zone(g, o.d, VILLE[o.n], o.n);
        texte(h, o.l[0], o.l[1], o.n === 'Ancienne ville de Toronto' ? tr('Ancienne ville', 'Former City') : o.n, 'moyen');
      });
    } else if (c === 'quartiers') {
      D.quartiers.forEach(function (o, i) {
        zone(g, o.d, DOUX[(i * 5) % 8], o.n, function () { quartier(o); }).setAttribute('data-n', o.n);
      });
    } else if (c === 'metro') {
      D.villes.forEach(function (o) { zone(g, o.d, '#f3f3f4'); });
      ['OL', '6', '5', '4', '2', '1'].forEach(function (k) {
        el('path', { d: D.lignes[k], 'class': 'ligne blanc' }, h);
        el('path', { d: D.lignes[k], 'class': 'ligne' + (k === 'OL' ? ' futur' : ''), stroke: LIGNE[k] }, h);
      });
      D.badges.forEach(function (b) {
        var q = el('g', { 'class': 'badge-ligne' }, h);
        el('circle', { cx: b[1], cy: b[2], fill: LIGNE[b[0]] }, q);
        texte(q, b[1], b[2], b[0] === 'OL' ? 'O' : b[0], 'num');
      });
    } else {
      D.gta.forEach(function (o) {
        var r = Object.keys(REGION).filter(function (k) { return REGION[k].indexOf(o.n) > 0; })[0];
        zone(g, o.d, r ? REGION[r][0] : '#ff6b72', o.n);
        texte(h, o.l[0], o.l[1], o.n, 'ville' + (PETITES[o.n] ? ' petite' : '') + (r ? '' : ' to'));
      });
    }
  }

  function marquer() {
    var s = etat.secteur;
    svg.classList.toggle('zoom', !!s);
    svg.querySelectorAll('[data-s]').forEach(function (e) { e.classList.toggle('on', e.getAttribute('data-s') === s); });
    svg.querySelectorAll('[data-c]').forEach(function (e) { e.classList.toggle('vise', e.getAttribute('data-c') === etat.code); });
    retour.hidden = !s;
  }

  /* ---------- Panel ---------- */
  function montrer(id) {
    panneau.querySelectorAll('article').forEach(function (a) { a.hidden = a.id !== id; });
    panneau.scrollTop = 0;
  }
  function choisir(s, code) {
    if (etat.couche !== 'codes') changer('codes', true);
    etat.secteur = s; etat.code = code || null;
    document.querySelectorAll('.secteur-btn').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-s') === s); });
    marquer();
    montrer(s ? 'z-' + s : 'z-codes');
    dire(code ? D.codes.filter(function (o) { return o.c === code; })[0] : null);
    if (!s) { volerVers(entiere()); return; }
    var v = cadrer(svg.querySelector('.contour.on').getBBox(), 1.12);
    toutPlacer(v);
    volerVers(v);
  }
  function dire(o) {
    reponse.innerHTML = '';
    if (!o) return;
    var b = document.createElement('strong');
    b.textContent = o.c;
    reponse.appendChild(b);
    reponse.appendChild(document.createTextNode(tr(' touche ces quartiers officiels : ', ' overlaps these official neighbourhoods: ') + o.q.join(', ') + '.'));
  }
  function quartier(o) {
    montrer('z-quartiers');
    var f = document.getElementById('fiche-quartier');
    f.innerHTML = '';
    var h = document.createElement('h4'), p = document.createElement('p'), b = document.createElement('button');
    h.textContent = o.n;
    p.textContent = tr('Avant 1998 : ', 'Before 1998: ') + (en() && o.v === 'Ancienne ville de Toronto' ? 'former City of Toronto' : o.v) + '. ' + tr('Codes postaux : ', 'Postal codes: ') + o.c.join(', ') + '.';
    b.type = 'button'; b.className = 'lien'; b.textContent = tr('Voir ce secteur sur la carte →', 'See this area on the map →');
    b.addEventListener('click', function () { choisir(o.s, null); });
    f.appendChild(h); f.appendChild(p); f.appendChild(b);
    svg.querySelectorAll('[data-n]').forEach(function (e) { e.classList.toggle('vise', e.getAttribute('data-n') === o.n); });
  }
  function changer(c, silence) {
    etat.couche = c; etat.secteur = null; etat.code = null;
    document.querySelectorAll('.couche-btn').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-couche') === c); });
    document.querySelectorAll('.secteur-btn').forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
    document.getElementById('carte-secteurs').hidden = c !== 'codes';
    reponse.innerHTML = '';
    cancelAnimationFrame(anim);
    svg.classList.remove('zoom');
    dessiner();
    poserVue(entiere());
    toutPlacer(vue);
    retour.hidden = true;
    if (!silence) montrer('z-' + c);
  }

  /* ---------- Search: postal code or neighbourhood name ---------- */
  function chercher() {
    var v = recherche.value.trim();
    if (!v) return;
    var code = v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
    if (/^[A-Z]\d[A-Z]$/.test(code)) {
      var o = D.codes.filter(function (x) { return x.c === code; })[0];
      if (o) { choisir(o.s, code); return; }
      changer(code[0] === 'L' ? 'gta' : 'codes');
      reponse.textContent = code[0] === 'M' ? tr('Ce code commence par M, donc il est à Toronto, mais il n’a pas de zone sur la carte.', 'This code starts with M, so it is in Toronto, but it has no area on the map.')
        : code[0] === 'L' ? tr('Un code qui commence par L n’est pas dans la Ville de Toronto. Il est dans une des villes autour.', 'A code starting with L is not in the City of Toronto. It is in one of the cities around it.')
          : tr('Ce code n’est pas à Toronto.', 'This code is not in Toronto.');
      return;
    }
    var n = norme(v);
    // Areas and popular names that are not official neighbourhoods (Midtown, Leslieville, Greektown...).
    var s = null;
    document.querySelectorAll('.secteur-btn').forEach(function (b) { if (norme(b.getAttribute('data-fr')) === n || norme(b.getAttribute('data-en')) === n) s = b.getAttribute('data-s'); });
    if (!s && n.length > 3) Object.keys(D.reperes).forEach(function (k) { D.reperes[k].forEach(function (x) { if (!s && (norme(x[0]).indexOf(n) > -1 || norme(x[1]).indexOf(n) > -1)) s = k; }); });
    var q = D.quartiers.filter(function (x) { return norme(x.n) === n; })[0] || (n.length > 2 && D.quartiers.filter(function (x) { return norme(x.n).indexOf(n) > -1; })[0]);
    if (q) { changer('quartiers', true); quartier(q); return; }
    if (s) { choisir(s); return; }
    reponse.textContent = tr('Rien trouvé. Essaie les 3 premiers caractères de ton code postal, par exemple M4K.', 'Nothing found. Try the first 3 characters of your postal code, for example M4K.');
  }

  document.getElementById('carte-form').addEventListener('submit', function (e) { e.preventDefault(); if (D) chercher(); });
  document.querySelectorAll('.couche-btn').forEach(function (b) { b.addEventListener('click', function () { if (D) changer(b.getAttribute('data-couche')); }); });
  document.querySelectorAll('.secteur-btn').forEach(function (b) { b.addEventListener('click', function () { if (D) choisir(b.getAttribute('data-s')); }); });
  retour.addEventListener('click', function () { choisir(null); });
  window.addEventListener('resize', function () { if (D) { poserVue(vue); toutPlacer(vue); } });

  // Redraw labels when the language changes (main.js sets <html lang>).
  new MutationObserver(function () {
    if (!D) return;
    var v = vue; dessiner(); poserVue(v); toutPlacer(v);
    if (etat.code) dire(D.codes.filter(function (o) { return o.c === etat.code; })[0]); else reponse.innerHTML = '';
    document.getElementById('fiche-quartier').innerHTML = '';
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  fetch('/data/carte-toronto.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (d) {
    D = d;
    D.quartiers.map(function (q) { return q.n; }).sort().forEach(function (n) { var o = document.createElement('option'); o.value = n; liste.appendChild(o); });
    changer('codes');
    var ancre = function () { var a = location.hash.replace('#', ''); if (D.secteurs.some(function (s) { return s.k === a; })) choisir(a); };
    window.addEventListener('hashchange', ancre);
    ancre();
  }).catch(function () {
    root.querySelector('.carte-cadre').innerHTML = '<p class="carte-panne">' + tr('La carte ne s’affiche pas pour le moment. Les fiches restent disponibles à côté.', 'The map is not available right now. You can still read the cards beside it.') + '</p>';
    panneau.querySelectorAll('article').forEach(function (a) { a.hidden = false; });
  });
})();
