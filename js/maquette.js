/* ML Plans — maquette 3D : transforme le dessin 2D en « blocs » (boîtes) à vraie échelle, en mètres.
   Murs montés jusqu'à la hauteur sous plafond, allèges sous les fenêtres, linteaux au-dessus
   des portes et des fenêtres, vitres, sols des pièces.
   Ce fichier ne dépend pas de la bibliothèque 3D : les mêmes blocs serviront aux exports SketchUp.
   Axes : X vers l'est, Y vers le nord, Z vers le haut. */
(function (G) {
  'use strict';
  const MLP = G.MLP = G.MLP || {};
  const { metres, r3 } = MLP.outils;

  const EP_VITRE = 0.02;      // épaisseur d'une vitre
  const EP_SOL = 0.02;        // épaisseur des sols (juste pour les voir)

  /** Hauteurs (allège, haut) d'une ouverture, bornées par la hauteur sous plafond. */
  function hauteursOuverture(o, hsp) {
    const fenetre = o.type === 'fenetre';
    const allege = fenetre ? Math.max(0, metres(o.allege, 10, 0.9)) : 0;
    const h = metres(o.hauteur, 10, fenetre ? 1.35 : 2.10);
    return { allege: Math.min(allege, hsp), haut: Math.min(allege + Math.max(0, h), hsp) };
  }

  /** dessin (MLP.dessin.generer) → { blocs: [{ type, x0, y0, z0, x1, y1, z1, nom? }], hsp } */
  function construire(dessin) {
    const hsp = dessin.hsp > 0 ? dessin.hsp : 2.6;
    const gr = dessin.grille;
    const blocs = [];
    const bloc = (type, x0, y0, z0, x1, y1, z1, nom) => {
      if (x1 - x0 < 1e-6 || y1 - y0 < 1e-6 || z1 - z0 < 1e-6) return;
      const b = { type, x0: r3(x0), y0: r3(y0), z0: r3(z0), x1: r3(x1), y1: r3(y1), z1: r3(z1) };
      if (nom) b.nom = nom;
      blocs.push(b);
    };

    // 1) murs : cases de la grille, regroupées en bandes est-ouest pour limiter le nombre de blocs
    const cle = (i, j) => gr.plein[i][j] ? 'mur' : (gr.trou[i][j] >= 0 ? 'trou' + gr.trou[i][j] : null);
    const nx = gr.xs.length - 1, ny = gr.ys.length - 1;
    for (let j = 0; j < ny; j++) {
      let i = 0;
      while (i < nx) {
        const k0 = cle(i, j);
        if (!k0) { i++; continue; }
        let k = i;
        while (k < nx && cle(k, j) === k0) k++;
        const x0 = gr.xs[i], x1 = gr.xs[k], y0 = gr.ys[j], y1 = gr.ys[j + 1];
        if (k0 === 'mur') {
          bloc('mur', x0, y0, 0, x1, y1, hsp);
        } else {
          const g = dessin.ouvertures[gr.trou[i][j]];
          const h = hauteursOuverture(g.o, hsp);
          bloc('allege', x0, y0, 0, x1, y1, h.allege);
          bloc('linteau', x0, y0, h.haut, x1, y1, hsp);
          if (g.o.type === 'fenetre') {
            // vitre au milieu de l'épaisseur du mur
            if (g.vertical) { const m = (x0 + x1) / 2; bloc('vitre', m - EP_VITRE / 2, y0, h.allege, m + EP_VITRE / 2, y1, h.haut); }
            else { const m = (y0 + y1) / 2; bloc('vitre', x0, m - EP_VITRE / 2, h.allege, x1, m + EP_VITRE / 2, h.haut); }
          }
        }
        i = k;
      }
    }

    // 2) sols des pièces
    dessin.pieces.forEach(p => bloc('sol', p.x, p.y, -EP_SOL, p.x + p.L, p.y + p.W, 0, p.nom));

    return { blocs, hsp };
  }

  /** Volume total d'un type de bloc (m³) — utile pour les vérifications. */
  function volume(blocs, type) {
    return blocs.filter(b => !type || b.type === type)
      .reduce((s, b) => s + (b.x1 - b.x0) * (b.y1 - b.y0) * (b.z1 - b.z0), 0);
  }

  /* ---------- faces pour les exports (SketchUp…) ----------
     Les murs sont décrits comme une seule « peau » fermée, sans faces cachées à l'intérieur :
     pour chaque case de la grille, on connaît les hauteurs pleines (ex. allège 0→0,90 et
     linteau 2,25→2,60) ; un côté de case n'est dessiné que là où la case voisine est vide. */

  /** Hauteurs pleines d'une case de mur : liste de [bas, haut]. */
  function tranches(dessin, hsp, i, j) {
    const gr = dessin.grille;
    if (gr.plein[i][j]) return [[0, hsp]];
    const t = gr.trou[i][j];
    if (t < 0 || t === undefined) return [];
    const h = hauteursOuverture(dessin.ouvertures[t].o, hsp);
    return [[0, h.allege], [h.haut, hsp]].filter(z => z[1] - z[0] > 1e-6);
  }

  /** Parties de [a, b] qui ne sont pas couvertes par la liste d'intervalles. */
  function soustraire(a, b, liste) {
    let restes = [[a, b]];
    liste.forEach(([c, d]) => {
      const n = [];
      restes.forEach(([u, v]) => {
        if (d <= u || c >= v) { n.push([u, v]); return; }
        if (c > u) n.push([u, c]);
        if (d < v) n.push([d, v]);
      });
      restes = n;
    });
    return restes.filter(z => z[1] - z[0] > 1e-6);
  }

  /** dessin → { faces: [{ groupe, matiere, pts: [4 points {x,y,z}] }], hsp }.
      Points dans le sens inverse des aiguilles d'une montre vus de l'extérieur (normale vers l'extérieur). */
  function faces(dessin) {
    const hsp = dessin.hsp > 0 ? dessin.hsp : 2.6;
    const gr = dessin.grille;
    const res = [];
    const P = (x, y, z) => ({ x: r3(x), y: r3(y), z: r3(z) });
    const quad = (groupe, matiere, pts) => res.push({ groupe, matiere, pts });
    if (gr && gr.xs.length > 1) {
      const nx = gr.xs.length - 1, ny = gr.ys.length - 1;
      const T = [];
      for (let i = 0; i < nx; i++) { T.push([]); for (let j = 0; j < ny; j++) T[i].push(tranches(dessin, hsp, i, j)); }
      const voisin = (i, j) => (i >= 0 && j >= 0 && i < nx && j < ny) ? T[i][j] : [];
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const x0 = gr.xs[i], x1 = gr.xs[i + 1], y0 = gr.ys[j], y1 = gr.ys[j + 1];
        T[i][j].forEach(([z0, z1]) => {
          quad('Murs', 'mur', [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)]);   // dessus
          quad('Murs', 'mur', [P(x0, y1, z0), P(x1, y1, z0), P(x1, y0, z0), P(x0, y0, z0)]);   // dessous
          soustraire(z0, z1, voisin(i + 1, j)).forEach(([a, b]) =>
            quad('Murs', 'mur', [P(x1, y0, a), P(x1, y1, a), P(x1, y1, b), P(x1, y0, b)]));
          soustraire(z0, z1, voisin(i - 1, j)).forEach(([a, b]) =>
            quad('Murs', 'mur', [P(x0, y1, a), P(x0, y0, a), P(x0, y0, b), P(x0, y1, b)]));
          soustraire(z0, z1, voisin(i, j + 1)).forEach(([a, b]) =>
            quad('Murs', 'mur', [P(x1, y1, a), P(x0, y1, a), P(x0, y1, b), P(x1, y1, b)]));
          soustraire(z0, z1, voisin(i, j - 1)).forEach(([a, b]) =>
            quad('Murs', 'mur', [P(x0, y0, a), P(x1, y0, a), P(x1, y0, b), P(x0, y0, b)]));
        });
      }
    }
    // vitres (fines boîtes) et sols (une face par pièce, à hauteur 0)
    const m = construire(dessin);
    m.blocs.filter(b => b.type === 'vitre').forEach(b => {
      const { x0, y0, z0, x1, y1, z1 } = b;
      quad('Vitres', 'vitre', [P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)]);
      quad('Vitres', 'vitre', [P(x0, y1, z0), P(x1, y1, z0), P(x1, y0, z0), P(x0, y0, z0)]);
      quad('Vitres', 'vitre', [P(x1, y0, z0), P(x1, y1, z0), P(x1, y1, z1), P(x1, y0, z1)]);
      quad('Vitres', 'vitre', [P(x0, y1, z0), P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1)]);
      quad('Vitres', 'vitre', [P(x1, y1, z0), P(x0, y1, z0), P(x0, y1, z1), P(x1, y1, z1)]);
      quad('Vitres', 'vitre', [P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1)]);
    });
    dessin.pieces.forEach((p, k) => {
      quad('Sol ' + (p.nom || 'pièce ' + (k + 1)), 'sol', [P(p.x, p.y, 0), P(p.x + p.L, p.y, 0), P(p.x + p.L, p.y + p.W, 0), P(p.x, p.y + p.W, 0)]);
    });
    return { faces: res, hsp };
  }

  /** Volume enfermé par des faces (théorème de la divergence) — sert à vérifier que la peau est fermée et bien orientée. */
  function volumeFaces(liste) {
    let v = 0;
    liste.forEach(f => {
      const [a, b, c, d] = f.pts;
      [[a, b, c], [a, c, d]].forEach(([p, q, r]) => {
        v += (p.x * (q.y * r.z - q.z * r.y) - p.y * (q.x * r.z - q.z * r.x) + p.z * (q.x * r.y - q.y * r.x)) / 6;
      });
    });
    return v;
  }

  MLP.maquette = { construire, volume, hauteursOuverture, faces, volumeFaces };
})(typeof window !== 'undefined' ? window : globalThis);
