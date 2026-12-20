/* ML Plans — calcul du dessin 2D à partir du projet.
   Produit une liste de « primitives » (lignes, arcs, textes) rangées par calque.
   Le même dessin sert à l'affichage à l'écran, à l'export DXF et (plus tard) au PDF.

   Méthode pour les murs : chaque pièce est « gonflée » de l'épaisseur du mur extérieur ;
   la zone gonflée moins l'intérieur des pièces et moins les ouvertures = les murs.
   On découpe tout en petites cases (grille) et on ne garde que le contour : le tracé
   des murs est donc propre, sans traits en double aux jonctions. */
(function (G) {
  'use strict';
  const MLP = G.MLP = G.MLP || {};
  const { nombre, metres, r3, fmt, clamp } = MLP.outils;

  const CALQUES = {
    MURS: { couleur: 7 },        // blanc/noir
    OUVERTURES: { couleur: 5 },  // bleu
    COTES: { couleur: 1 },       // rouge
    TEXTES: { couleur: 7 }
  };

  const NORMALE = { nord: [0, 1], sud: [0, -1], est: [1, 0], ouest: [-1, 0] };
  const NOM_MUR = { nord: 'nord', sud: 'sud', est: 'est', ouest: 'ouest' };

  /** Cherche le mur commun entre deux pièces A et B (côté de A qui fait face à B). */
  function murCommun(A, B, maxGap) {
    const ovY0 = Math.max(A.y, B.y), ovY1 = Math.min(A.y + A.W, B.y + B.W);
    const ovX0 = Math.max(A.x, B.x), ovX1 = Math.min(A.x + A.L, B.x + B.L);
    const essais = [
      { cote: 'est',   gap: B.x - (A.x + A.L), f0: A.x + A.L, f1: B.x,       r0: ovY0, r1: ovY1 },
      { cote: 'ouest', gap: A.x - (B.x + B.L), f0: A.x,       f1: B.x + B.L, r0: ovY0, r1: ovY1 },
      { cote: 'nord',  gap: B.y - (A.y + A.W), f0: A.y + A.W, f1: B.y,       r0: ovX0, r1: ovX1 },
      { cote: 'sud',   gap: A.y - (B.y + B.W), f0: A.y,       f1: B.y + B.W, r0: ovX0, r1: ovX1 }
    ];
    let best = null;
    for (const e of essais) {
      if (e.gap < -0.001 || e.gap > maxGap + 0.001) continue;
      if (e.r1 - e.r0 < 0.10) continue;
      if (!best || e.gap < best.gap) best = e;
    }
    return best;
  }

  /** Mur extérieur d'une pièce (nord, sud, est, ouest). */
  function murExterieur(A, cote, e) {
    const n = NORMALE[cote] || NORMALE.nord;
    const horiz = (cote === 'nord' || cote === 'sud');
    let f0;
    if (cote === 'est') f0 = A.x + A.L;
    else if (cote === 'ouest') f0 = A.x;
    else if (cote === 'sud') f0 = A.y;
    else f0 = A.y + A.W;
    return {
      cote: NORMALE[cote] ? cote : 'nord', f0: f0, f1: f0 + (horiz ? n[1] : n[0]) * e,
      r0: horiz ? A.x : A.y, r1: horiz ? A.x + A.L : A.y + A.W
    };
  }

  /** Géométrie d'une porte ou d'une fenêtre. */
  function geomOuverture(o, parId, e, avert) {
    const nomType = o.type === 'fenetre' ? 'Fenêtre' : 'Porte';
    const A = parId[o.piece];
    if (!A) return null;
    let m;
    if (o.vers) {
      const B = parId[o.vers];
      if (!B) return null;
      m = murCommun(A, B, 2 * e);
      if (!m) {
        avert.push(nomType + ' entre « ' + A.nom + ' » et « ' + B.nom + ' » : ces deux pièces ne se touchent pas.');
        return null;
      }
    } else {
      m = murExterieur(A, o.mur, e);
    }
    const dispo = m.r1 - m.r0;
    let w = metres(o.largeur, 10, 0.9);
    if (w > dispo) {
      avert.push(nomType + ' de « ' + A.nom + ' » : plus large que le mur (' + fmt(w) + ' m > ' + fmt(dispo) + ' m).');
      w = dispo;
    }
    let s0 = (o.decalage === null || o.decalage === undefined || o.decalage === '')
      ? (m.r0 + m.r1) / 2 - w / 2
      : m.r0 + metres(o.decalage, 10, 0);
    s0 = clamp(s0, m.r0, m.r1 - w);
    const s1 = s0 + w;
    const vertical = (m.cote === 'est' || m.cote === 'ouest');   // le mur court nord-sud
    const a = Math.min(m.f0, m.f1), b = Math.max(m.f0, m.f1);
    const rect = vertical ? { x0: a, x1: b, y0: s0, y1: s1 } : { x0: s0, x1: s1, y0: a, y1: b };
    return { o: o, m: m, s0: s0, s1: s1, w: w, vertical: vertical, rect: rect, n: NORMALE[m.cote] };
  }

  function dansRect(x, y, r) { return x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1; }

  function uniques(vals) {
    const s = {};
    vals.forEach(v => { s[r3(v).toFixed(3)] = r3(v); });
    return Object.keys(s).map(k => s[k]).sort((a, b) => a - b);
  }

  /** Grille des murs : cases pleines = mur. Renvoie aussi le contour (segments). */
  function grilleMurs(pieces, ouvertures, e) {
    const gonfles = pieces.map(p => ({ x0: p.x - e, y0: p.y - e, x1: p.x + p.L + e, y1: p.y + p.W + e }));
    const interieurs = pieces.map(p => ({ x0: p.x, y0: p.y, x1: p.x + p.L, y1: p.y + p.W }));
    const trous = ouvertures.map(g => g.rect);
    const toutes = gonfles.concat(interieurs, trous);
    const xs = uniques([].concat(...toutes.map(r => [r.x0, r.x1])));
    const ys = uniques([].concat(...toutes.map(r => [r.y0, r.y1])));
    const nx = xs.length - 1, ny = ys.length - 1;
    // mur[i][j] : mur plein (sans tenir compte des ouvertures) ; trou[i][j] : indice de l'ouverture
    const mur = [], trou = [], plein = [];
    for (let i = 0; i < nx; i++) {
      mur.push([]); trou.push([]); plein.push([]);
      const cx = (xs[i] + xs[i + 1]) / 2;
      for (let j = 0; j < ny; j++) {
        const cy = (ys[j] + ys[j + 1]) / 2;
        const estMur = gonfles.some(r => dansRect(cx, cy, r)) && !interieurs.some(r => dansRect(cx, cy, r));
        const t = estMur ? trous.findIndex(r => dansRect(cx, cy, r)) : -1;
        mur[i].push(estMur); trou[i].push(t); plein[i].push(estMur && t < 0);
      }
    }
    const P = (i, j) => (i >= 0 && j >= 0 && i < nx && j < ny) ? plein[i][j] : false;
    const segments = [];
    // traits verticaux
    for (let i = 0; i <= nx; i++) {
      let debut = null;
      for (let j = 0; j <= ny; j++) {
        const bord = j < ny && P(i - 1, j) !== P(i, j);
        if (bord && debut === null) debut = j;
        if (!bord && debut !== null) { segments.push([xs[i], ys[debut], xs[i], ys[j]]); debut = null; }
      }
    }
    // traits horizontaux
    for (let j = 0; j <= ny; j++) {
      let debut = null;
      for (let i = 0; i <= nx; i++) {
        const bord = i < nx && P(i, j - 1) !== P(i, j);
        if (bord && debut === null) debut = i;
        if (!bord && debut !== null) { segments.push([xs[debut], ys[j], xs[i], ys[j]]); debut = null; }
      }
    }
    return { xs, ys, mur, trou, plein, segments };
  }

  /** Une cote : trait, petits traits obliques aux extrémités, texte au milieu. */
  function cote(prims, x1, y1, x2, y2, texte, h) {
    const l = 'COTES';
    prims.push({ t: 'line', l, x1, y1, x2, y2 });
    const k = 0.05;
    prims.push({ t: 'line', l, x1: x1 - k, y1: y1 - k, x2: x1 + k, y2: y1 + k });
    prims.push({ t: 'line', l, x1: x2 - k, y1: y2 - k, x2: x2 + k, y2: y2 + k });
    const vertical = Math.abs(x2 - x1) < 1e-9;
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    if (vertical) prims.push({ t: 'text', l, x: mx - h * 0.9, y: my, h, txt: texte, rot: 90 });
    else prims.push({ t: 'text', l, x: mx, y: my + h * 0.9, h, txt: texte, rot: 0 });
  }

  function ajouterPorte(prims, g) {
    const o = g.o, n = g.n, w = g.w;
    const versPiece = (o.ouvreVers !== 'autre');
    const d = versPiece ? [-n[0], -n[1]] : [n[0], n[1]];      // sens d'ouverture
    const face = versPiece ? g.m.f0 : g.m.f1;                  // face du mur côté ouverture
    const P = s => g.vertical ? [face, s] : [s, face];
    const E0 = P(g.s0), E1 = P(g.s1);
    // Vu depuis la pièce où la porte s'ouvre, en regardant la porte : la gauche
    const f = [-d[0], -d[1]];
    const gaucheVec = [-f[1], f[0]];
    const mid = [(E0[0] + E1[0]) / 2, (E0[1] + E1[1]) / 2];
    const e0aGauche = ((E0[0] - mid[0]) * gaucheVec[0] + (E0[1] - mid[1]) * gaucheVec[1]) > 0;
    const charniereGauche = (o.charniere !== 'droite');
    const H = (e0aGauche === charniereGauche) ? E0 : E1;
    const Q = (H === E0) ? E1 : E0;
    const F = [H[0] + d[0] * w, H[1] + d[1] * w];
    prims.push({ t: 'line', l: 'OUVERTURES', x1: H[0], y1: H[1], x2: F[0], y2: F[1] });
    const deg = v => ((Math.atan2(v[1], v[0]) * 180 / Math.PI) + 360) % 360;
    const aQ = deg([Q[0] - H[0], Q[1] - H[1]]), aD = deg(d);
    const diff = ((aD - aQ) % 360 + 360) % 360;
    const a0 = diff <= 180 ? aQ : aD, a1 = diff <= 180 ? aD : aQ;
    prims.push({ t: 'arc', l: 'OUVERTURES', cx: H[0], cy: H[1], r: w, a0: r3(a0), a1: r3(a1) });
  }

  function ajouterFenetre(prims, g) {
    const fA = g.m.f0, fB = g.m.f1, fm = (fA + fB) / 2;
    const L = (f) => g.vertical
      ? { t: 'line', l: 'OUVERTURES', x1: f, y1: g.s0, x2: f, y2: g.s1 }
      : { t: 'line', l: 'OUVERTURES', x1: g.s0, y1: f, x2: g.s1, y2: f };
    prims.push(L(fA), L(fB), L(fm - 0.02), L(fm + 0.02));
  }

  /** Point d'entrée : projet → dessin complet. */
  function generer(projet) {
    const e = metres(projet.params.murExt, 2, 0.30);
    const avert = [];
    const toutes = MLP.modele.placer(projet);
    const pieces = toutes.filter(p => p.L > 0 && p.W > 0);
    toutes.filter(p => !(p.L > 0 && p.W > 0)).forEach(p => avert.push('« ' + (p.nom || 'Pièce sans nom') + ' » : longueur ou largeur manquante.'));
    const parId = {};
    pieces.forEach(p => { parId[p.id] = p; });

    // pièces qui se chevauchent
    for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
      const a = pieces[i], b = pieces[j];
      const ox = Math.min(a.x + a.L, b.x + b.L) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.W, b.y + b.W) - Math.max(a.y, b.y);
      if (ox > 0.01 && oy > 0.01) avert.push('« ' + a.nom + ' » et « ' + b.nom + ' » se chevauchent.');
    }

    const ouv = [];
    (projet.ouvertures || []).forEach(o => {
      const g = geomOuverture(o, parId, e, avert);
      if (g) ouv.push(g);
    });

    const grille = grilleMurs(pieces, ouv, e);
    const prims = [];
    grille.segments.forEach(s => prims.push({ t: 'line', l: 'MURS', x1: s[0], y1: s[1], x2: s[2], y2: s[3] }));
    ouv.forEach(g => { if (g.o.type === 'fenetre') ajouterFenetre(prims, g); else ajouterPorte(prims, g); });

    // noms, surfaces et cotes intérieures
    let surfaceTotale = 0;
    pieces.forEach(p => {
      const s = p.L * p.W;
      surfaceTotale += s;
      const cx = p.x + p.L / 2, cy = p.y + p.W / 2;
      const hN = clamp(Math.min(p.L, p.W) * 0.09, 0.12, 0.22);
      prims.push({ t: 'text', l: 'TEXTES', x: cx, y: cy + hN * 0.8, h: hN, txt: p.nom || '', rot: 0, gras: true });
      prims.push({ t: 'text', l: 'TEXTES', x: cx, y: cy - hN * 0.8, h: hN * 0.75, txt: fmt(s) + ' m²', rot: 0 });
      const dc = Math.min(0.30, p.W / 4), dv = Math.min(0.30, p.L / 4);
      cote(prims, p.x, p.y + p.W - dc, p.x + p.L, p.y + p.W - dc, fmt(p.L), 0.11);
      cote(prims, p.x + dv, p.y, p.x + dv, p.y + p.W, fmt(p.W), 0.11);
    });

    // cotes extérieures totales
    let bornes = null;
    if (grille.segments.length) {
      const xs = grille.xs, ys = grille.ys;
      const minX = xs[0], maxX = xs[xs.length - 1], minY = ys[0], maxY = ys[ys.length - 1];
      const yc = minY - 0.60, xc = minX - 0.60;
      prims.push({ t: 'line', l: 'COTES', x1: minX, y1: minY - 0.10, x2: minX, y2: yc - 0.10 });
      prims.push({ t: 'line', l: 'COTES', x1: maxX, y1: minY - 0.10, x2: maxX, y2: yc - 0.10 });
      cote(prims, minX, yc, maxX, yc, fmt(maxX - minX), 0.14);
      prims.push({ t: 'line', l: 'COTES', x1: minX - 0.10, y1: minY, x2: xc - 0.10, y2: minY });
      prims.push({ t: 'line', l: 'COTES', x1: minX - 0.10, y1: maxY, x2: xc - 0.10, y2: maxY });
      cote(prims, xc, minY, xc, maxY, fmt(maxY - minY), 0.14);
      bornes = { minX: xc - 0.5, minY: yc - 0.5, maxX: maxX + 0.4, maxY: maxY + 0.4 };
    }

    return {
      prims, grille, pieces, ouvertures: ouv, avert, bornes,
      surfaceTotale: r3(surfaceTotale), epaisseurExt: e,
      hsp: nombre(projet.params.hsp, 2.6)
    };
  }

  MLP.dessin = { CALQUES, generer, murCommun };
})(typeof window !== 'undefined' ? window : globalThis);
