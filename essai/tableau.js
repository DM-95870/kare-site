// Lecture d'un tableau dans une image, entièrement dans le navigateur : rien ne part du poste.
(function () {
  "use strict";
  var base = new URL("lecteur/", document.currentScript.src).href, moteur = null, suivi = function () {};

  function preparer() {
    if (!moteur) moteur = Tesseract.createWorker("eng", 1, {
      workerPath: base + "worker.min.js", corePath: base, langPath: base, workerBlobURL: false,
      logger: function (m) { suivi(m); }
    }).catch(function (e) { moteur = null; throw e; });
    return moteur;
  }

  // Gris, fond clair, agrandi : le moteur lit mieux des lettres d'environ 30 px.
  // La taille se règle sur la hauteur des lettres, pas sur celle de l'image : un premier passage la mesure.
  function gris(img) {
    var w = img.naturalWidth || img.width, un = passe(img, w < 1200 ? 2 : 1), k = un.k * 27 / un.lettre;
    return Math.abs(k / un.k - 1) < 0.12 ? un : passe(img, Math.max(0.4, Math.min(5, k)));
  }
  function passe(img, k) {
    var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    if (w * k * h * k > 9e6) k = Math.sqrt(9e6 / (w * h));
    var c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
    var x = c.getContext("2d", { willReadFrequently: true });
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(img, 0, 0, c.width, c.height);
    var W = c.width, H = c.height, d = x.getImageData(0, 0, W, H), p = d.data, n = W * H, g = new Uint8ClampedArray(n), i, y, v;
    for (i = 0; i < n; i++) g[i] = (p[4 * i] * 299 + p[4 * i + 1] * 587 + p[4 * i + 2] * 114) / 1000;
    // Le fond d'un mot est la zone unie la plus proche sur sa ligne : en-tête coloré, lignes alternées,
    // traits et mode sombre se lisent donc pareil.
    var fond = new Uint8Array(n), forts = new Uint8Array(H), h = new Uint32Array(256), uni = 40, court = 16, a, b, k0, s, e, q = W * 0.004;
    for (y = 0; y < H; y++) {
      var o = y * W, runs = [];
      for (a = 0; a < W; a = b) {
        var mi = g[o + a], ma = mi; b = a + 1;
        while (b < W) { v = g[o + b]; if (Math.max(ma, v) - Math.min(mi, v) > 12) break; if (v < mi) mi = v; if (v > ma) ma = v; b++; }
        if (b - a < court) continue;
        // Une zone courte (la marge d'une case) compte si elle est unie aussi en hauteur ; la barre d'un T ne l'est pas.
        if (b - a < uni) {
          var mx = (a + b) >> 1, mg = (mi + ma) >> 1, dessus = 0, dessous = 0;
          for (e = 1; e < 15 && y - e >= 0 && Math.abs(g[o - e * W + mx] - mg) < 13; e++) dessus++;
          for (e = 1; e < 15 && y + e < H && Math.abs(g[o + e * W + mx] - mg) < 13; e++) dessous++;
          if (dessus + dessous < 14) continue;
        }
        runs.push([a, b, (mi + ma) >> 1]);
      }
      if (!runs.length) { if (y) fond.copyWithin(o, o - W, o); else fond.fill(255, 0, W); }
      else for (i = 0, k0 = 0; i < W; i++) {
        while (k0 + 1 < runs.length && i - runs[k0][1] >= runs[k0 + 1][0] - i) k0++;
        fond[o + i] = runs[k0][2];
      }
      h.fill(0); for (i = 0; i < W; i++) h[Math.abs(g[o + i] - fond[o + i])]++;
      for (v = 255, s = 0; v > 0; v--) { s += h[v]; if (s >= q) break; } forts[y] = v;
    }
    // Un trait pâle seul sur sa ligne ne doit pas devenir aussi noir qu'une lettre.
    var plancher = Math.max(60, forts.slice().sort()[Math.floor(H * 0.97)] * 0.7);
    for (y = 0; y < H; y++) {
      var fort = plancher; for (e = Math.max(0, y - 12); e < Math.min(H, y + 13); e++) if (forts[e] > fort) fort = forts[e];
      for (i = y * W; i < (y + 1) * W; i++) g[i] = 255 - Math.max(0, Math.abs(g[i] - fond[i]) - 8) * 255 / (fort - 8);
    }
    var lettre = sansTraits(g, c.width, c.height); sansFilets(g, c.width, c.height);
    var im = { toile: c, g: g, w: W, h: H, k: k, lettre: lettre }; peindre(im); return im;
  }
  function peindre(im) {
    var x = im.toile.getContext("2d"), d = x.createImageData(im.w, im.h), p = d.data;
    for (var i = 0; i < im.g.length; i++) { p[4 * i] = p[4 * i + 1] = p[4 * i + 2] = im.g[i]; p[4 * i + 3] = 255; }
    x.putImageData(d, 0, 0);
  }

  // Les traits de la grille gênent la lecture. On les reconnaît à leur forme, comparée à celle des lettres :
  // bien plus hauts qu'elles, ou très larges et très plats.
  function sansTraits(g, w, h) {
    var n = w * h, vu = new Uint8Array(n), pile = new Int32Array(n), pieces = [], i, j, k;
    for (i = 0; i < n; i++) {
      if (vu[i] || g[i] >= 170) continue;
      var debut = 0, fin = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, pts = [];
      pile[fin++] = i; vu[i] = 1;
      while (debut < fin) {
        j = pile[debut++]; var x = j % w, y = (j - x) / w; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (var dy = -1; dy < 2; dy++) for (var dx = -1; dx < 2; dx++) {
          var xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          k = yy * w + xx; if (!vu[k] && g[k] < 170) { vu[k] = 1; pile[fin++] = k; }
        }
      }
      pieces.push({ l: x1 - x0 + 1, h: y1 - y0 + 1, bord: x0 < 2 || x1 > w - 3, pts: pile.slice(0, fin) });
    }
    var lettre = mediane(pieces.filter(function (p) { var r = p.l / p.h; return p.h > 6 && r > 0.3 && r < 2; }).map(function (p) { return p.h; })) || 24;
    pieces.forEach(function (p) {
      if (!(p.h > lettre * 2.4 || (p.l < lettre * 0.3 && p.h > lettre * 1.45) || (p.bord && p.l < lettre * 1.5) || (p.l > lettre * 4 && p.h < lettre * 0.4))) return;
      p.pts.forEach(function (i) { for (var dy = -1; dy < 2; dy++) for (var dx = -1; dx < 2; dx++) { var q = i + dy * w + dx; if (q >= 0 && q < n) g[q] = 255; } });
    });
    return lettre;
  }

  // Un trait vertical pâle passe en morceaux : il se reconnaît à sa longueur, presque toute la hauteur du tableau.
  function sansFilets(g, w, h) {
    var x, y, y0 = h, y1 = 0;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (g[y * w + x] < 140) { if (y < y0) y0 = y; y1 = y; break; }
    if (y1 - y0 < 40) return;
    var filet = []; for (x = 0; x < w; x++) { var c = 0; for (y = y0; y <= y1; y++) if (g[y * w + x] < 246) c++; if (c > (y1 - y0) * 0.72) filet.push(x); }
    filet.forEach(function (x) { for (y = 0; y < h; y++) for (var d = -2; d < 3; d++) if (x + d >= 0 && x + d < w) g[y * w + x + d] = 255; });
  }

  function mediane(l) { l = l.slice().sort(function (a, b) { return a - b; }); return l[l.length >> 1] || 0; }

  // Les groupes d'encre par projection : c'est l'image qui donne la grille, pas le moteur de lecture.
  function bandes(profil, trou, min) {
    var r = [], d = -1, fin = -1, i;
    for (i = 0; i < profil.length; i++) if (profil[i]) { if (d < 0) d = i; else if (i - fin > trou) { r.push([d, fin + 1]); d = i; } fin = i; }
    if (d >= 0) r.push([d, fin + 1]);
    return r.filter(function (b) { return b[1] - b[0] >= min; });
  }
  function grille(im, fin) {
    var w = im.w, h = im.h, g = im.g, x, y, p = new Uint32Array(h);
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) if (g[y * w + x] < 140) p[y]++;
    var lignes = bandes(p, 2, 6); if (!lignes.length) return null;
    var haut = mediane(lignes.map(function (b) { return b[1] - b[0]; }));
    lignes = lignes.filter(function (b) { return b[1] - b[0] > haut * 0.5; });
    var segments = lignes.map(function (b) {
      var q = new Uint32Array(w), y, x;
      for (y = b[0]; y < b[1]; y++) for (x = 0; x < w; x++) if (g[y * w + x] < 140) q[x]++;
      return bandes(q, haut * 0.62, 2);
    });
    if (!fin) {          // un filet oublié : bien plus fin qu'un chiffre et aussi haut que sa ligne
      var efface = 0;
      segments.forEach(function (sg, l) { sg.forEach(function (b) {
        if (b[1] - b[0] > haut * 0.26) return;
        var L = lignes[l], y, x, plein = 0; for (y = L[0]; y < L[1]; y++) for (x = b[0]; x < b[1]; x++) if (g[y * w + x] < 170) { plein++; break; }
        if (plein < (L[1] - L[0]) * 0.9) return;
        efface++; for (y = Math.max(0, L[0] - 6); y < Math.min(h, L[1] + 6); y++) for (x = Math.max(0, b[0] - 3); x < Math.min(w, b[1] + 3); x++) g[y * w + x] = 255;
      }); });
      if (efface) { peindre(im); return grille(im, true); }
    }
    var couv = new Uint16Array(w), larges = segments.filter(function (s) { return s.length > 1; });
    larges.forEach(function (s) { s.forEach(function (b) { for (var x = b[0]; x < b[1]; x++) couv[x]++; }); });
    var cols = bandes(couv, haut * 0.3, 2);
    return { lignes: lignes, segments: segments, cols: cols, haut: haut };
  }

  async function lire(img, avance) {
    var im = gris(img), gr = grille(im);
    if (!gr || gr.cols.length < 2 || gr.lignes.length < 2) return null;
    suivi = function (m) { if (avance && m.status !== "recognizing text") avance("lecteur", m.progress || 0); };
    var o = await preparer();
    var cellules = [], n = gr.cols.length;
    gr.lignes.forEach(function (b, l) {
      gr.segments[l].forEach(function (s) {
        var c = 0, best = 0; gr.cols.forEach(function (k, i) { var r = Math.min(k[1], s[1]) - Math.max(k[0], s[0]); if (r > best) { best = r; c = i; } });
        cellules.push({ l: l, c: c, x0: s[0], x1: s[1], y0: b[0], y1: b[1] });
      });
    });
    var t = gr.lignes.map(function () { return Array.from({ length: n }, function () { return { t: "", sur: 100 }; }); });
    await o.setParameters({ tessedit_pageseg_mode: "7", user_defined_dpi: "200" });
    for (var i = 0; i < cellules.length; i++) {
      var z = cellules[i], r = await cellule(o, im, z);
      var k = t[z.l][z.c]; k.t = (k.t ? k.t + " " + r.t : r.t).replace(/(\d[.,]) (?=\d)/g, "$1"); k.sur = Math.min(k.sur, r.sur);
      if (avance) avance("cellules", (i + 1) / cellules.length);
    }
    // « 15 599 » : l'espace des milliers, large dans certaines polices, avait fait deux colonnes.
    for (var c = n - 2; c >= 0; c--) {
      if (gr.cols[c + 1][0] - gr.cols[c][1] > gr.haut * 1.2) continue;
      var pleines = t.slice(1).filter(function (l) { return l[c + 1].t; });
      if (pleines.length && pleines.every(function (l) { return /^\d{3}([.,]\d+)?\D*$/.test(l[c + 1].t) && /^-?\d{1,3}$/.test(l[c].t); }))
        t.forEach(function (l) { var d = l.splice(c + 1, 1)[0]; if (d.t) { l[c].t = (l[c].t + " " + d.t).trim(); l[c].sur = Math.min(l[c].sur, d.sur); } });
    }
    return coherence(t.filter(function (l) { return l.some(function (c) { return /[^\s\-—–_|.,'"“”‘’=~]/.test(c.t) && c.t !== "?"; }); }));
  }

  async function essai(o, im, z, taille) {
    var H = z.y1 - z.y0, w = Math.round((z.x1 - z.x0) * taille / H), c = document.createElement("canvas");
    c.width = w + 40; c.height = taille + 32; var x = c.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high";
    x.drawImage(im.toile, z.x0, z.y0, z.x1 - z.x0, H, 20, 16, w, taille);
    var d = (await o.recognize(c)).data, t = (d.text || "").trim().replace(/\s+/g, " ").replace(/(\d[.,]) (?=\d)/g, "$1");
    return { t: t, sur: t ? d.confidence : 0 };
  }

  // Le signe moins se perd facilement à la lecture : on le cherche dans l'image, un petit trait plat à mi-hauteur, en tête de case.
  function moins(im, z) {
    var H = z.y1 - z.y0;
    function trait(a, b, seuil) {
      var x, y, d = -1, haut = z.y1, bas = z.y0;
      for (x = Math.max(0, a); x < b; x++) {
        var encre = false; for (y = z.y0; y < z.y1; y++) if (im.g[y * im.w + x] < seuil) { encre = true; if (y < haut) haut = y; if (y > bas) bas = y; }
        if (encre && d < 0) d = x; if (!encre && d >= 0) break;
      }
      var l = x - d, e = bas - haut + 1, m = ((haut + bas) / 2 - z.y0) / H;
      return d >= 0 && x < b && l >= H * 0.12 && l > e * 1.1 && e < H * 0.3 && l < H && m > 0.3 && m < 0.8;
    }
    return trait(z.x0, z.x1, 150) || trait(Math.round(z.x0 - H * 0.9), z.x0 - 1, 225);
  }

  // Chaque case est lue deux fois, à deux tailles : deux lectures différentes = à vérifier.
  async function cellule(o, im, z) {
    var a = await essai(o, im, z, 34), b = await essai(o, im, z, 46), r = a.sur >= b.sur ? a : b;
    if (r.sur < 60 && z.x1 - z.x0 < (z.y1 - z.y0) * 1.1) {     // un chiffre seul se lit mieux en mode « un caractère »
      await o.setParameters({ tessedit_pageseg_mode: "10" }); var u = await essai(o, im, z, 40); await o.setParameters({ tessedit_pageseg_mode: "7" });
      if (u.sur > r.sur) { r = u; a = b = u; }
    }
    if (a.t.replace(/ /g, "") !== b.t.replace(/ /g, "")) r = { t: r.t, sur: Math.min(r.sur, 50) };
    if (/^\D?\d/.test(r.t) && !/^[-–—−(]/.test(r.t) && moins(im, z)) r = { t: "-" + r.t.replace(/^[^\d$€£]/, ""), sur: 55 };
    return r.t ? r : { t: "?", sur: 0 };
  }

  // Une virgule perdue se voit à la colonne : les autres ont deux décimales, celle-ci n'en a pas.
  function coherence(t) {
    // Écriture française ou anglaise ? Un tableau à virgules (ou à espaces de milliers) où un point décimal apparaît est à relire.
    var tout = [].concat.apply([], t), aVirgule = tout.some(function (k) { return /\d,\d{1,2}(\D|$)|\d \d{3}(\D|$)/.test(k.t); });
    if (aVirgule) tout.forEach(function (k) { if (/^\D*[\d ]+\.\d{1,2}\D*$/.test(k.t)) k.sur = Math.min(k.sur, 55); });
    var n = t[0].length, c, forme = function (v) {
      var x = v.replace(/[^\d.,\/:-]/g, ""); if (!/\d/.test(x) || /[A-Za-z]{3}/.test(v)) return null;
      if (/\d[\/:-]\d/.test(x)) return "code" + x.replace(/\d/g, "9");
      var m = x.match(/[.,](\d+)$/); return "dec" + (m ? (m[1].length === 3 ? 0 : m[1].length) : 0);
    };
    for (c = 0; c < n; c++) {
      var compte = {}, total = 0;
      t.forEach(function (l) { var f = l[c].t && forme(l[c].t); if (f) { compte[f] = (compte[f] || 0) + 1; total++; } });
      var top = Object.keys(compte).sort(function (a, b) { return compte[b] - compte[a]; })[0];
      var pt = 0, vg = 0; t.forEach(function (l) { if (/^\D*\d+\.\d+\D*$/.test(l[c].t)) pt++; if (/^\D*\d+,\d+\D*$/.test(l[c].t)) vg++; });
      if (pt && vg) t.forEach(function (l) { if ((pt < vg ? /^\D*\d+\.\d+\D*$/ : /^\D*\d+,\d+\D*$/).test(l[c].t)) l[c].sur = Math.min(l[c].sur, 55); });
      var dev = 0; t.forEach(function (l) { if (/[$€£¥]/.test(l[c].t)) dev++; });
      if (dev && dev < total / 2) t.forEach(function (l) { if (/[$€£¥]/.test(l[c].t)) l[c].sur = Math.min(l[c].sur, 55); });
      // « 52.910 » : une virgule de milliers lue comme un point changerait la valeur dans Excel. Une lettre collée à un chiffre aussi.
      t.forEach(function (l) { if (/^\D*\d{1,3}\.\d{3}\D*$/.test(l[c].t) || (total >= t.length * 0.6 && /[A-Za-z][.,]?\d|\d[\])}|]/.test(l[c].t) && !/^[A-Z]{2,}/.test(l[c].t))) l[c].sur = Math.min(l[c].sur, 55); });
      if (total >= 3 && compte[top] / total >= 0.6) t.forEach(function (l) { var f = l[c].t && forme(l[c].t); if (f && f !== top) l[c].sur = Math.min(l[c].sur, 55); });
    }
    return t;
  }

  window.KareTableau = { preparer: preparer, lire: lire, _gris: gris, _grille: grille, _moins: moins };
})();
