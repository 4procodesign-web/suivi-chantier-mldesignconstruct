/* ML Plans — affichage du plan 2D dans la page (SVG).
   Le dessin est en mètres ; l'axe Y est inversé pour l'écran (le nord en haut). */
(function (G) {
  'use strict';
  const MLP = G.MLP = G.MLP || {};
  const NS = 'http://www.w3.org/2000/svg';
  const { echapper } = MLP.outils;

  const STYLE = {
    MURS: { trait: '#1d1d1b', epais: 1.4 },
    OUVERTURES: { trait: '#2b5fa8', epais: 1 },
    COTES: { trait: '#b0413e', epais: 0.7 },
    TEXTES: { trait: '#1d1d1b', epais: 1 }
  };

  const f = v => (Math.round(v * 10000) / 10000).toString();

  /** Construit le contenu SVG (texte) du dessin. selection = id de pièce à surligner. */
  function svgContenu(dessin, selection) {
    const parts = [];
    // sols des pièces (clic pour sélectionner)
    dessin.pieces.forEach(p => {
      const sel = p.id === selection;
      parts.push('<rect class="sol' + (sel ? ' choisi' : '') + '" data-piece="' + p.id + '" x="' + f(p.x) + '" y="' + f(-(p.y + p.W)) +
        '" width="' + f(p.L) + '" height="' + f(p.W) + '"/>');
    });
    // murs pleins : cases de la grille regroupées par bandes horizontales
    const gr = dessin.grille;
    let d = '';
    for (let j = 0; j < gr.ys.length - 1; j++) {
      let i = 0;
      while (i < gr.xs.length - 1) {
        if (!gr.plein[i][j]) { i++; continue; }
        let k = i;
        while (k < gr.xs.length - 1 && gr.plein[k][j]) k++;
        d += 'M' + f(gr.xs[i]) + ' ' + f(-gr.ys[j + 1]) + 'H' + f(gr.xs[k]) + 'V' + f(-gr.ys[j]) + 'H' + f(gr.xs[i]) + 'Z';
        i = k;
      }
    }
    parts.push('<path class="murplein" d="' + d + '"/>');
    // primitives
    dessin.prims.forEach(p => {
      const st = STYLE[p.l] || STYLE.TEXTES;
      if (p.t === 'line') {
        parts.push('<line x1="' + f(p.x1) + '" y1="' + f(-p.y1) + '" x2="' + f(p.x2) + '" y2="' + f(-p.y2) +
          '" stroke="' + st.trait + '" stroke-width="' + st.epais + '" vector-effect="non-scaling-stroke"/>');
      } else if (p.t === 'arc') {
        const a0 = p.a0 * Math.PI / 180, a1 = p.a1 * Math.PI / 180;
        const x0 = p.cx + p.r * Math.cos(a0), y0 = p.cy + p.r * Math.sin(a0);
        const x1 = p.cx + p.r * Math.cos(a1), y1 = p.cy + p.r * Math.sin(a1);
        const balayage = ((p.a1 - p.a0) % 360 + 360) % 360;
        // l'écran retourne le plan haut/bas : l'arc tourné dans le sens trigonométrique
        // devient « sens des aiguilles » pour le SVG, d'où le drapeau de balayage à 0
        parts.push('<path d="M' + f(x0) + ' ' + f(-y0) + 'A' + f(p.r) + ' ' + f(p.r) + ' 0 ' + (balayage > 180 ? 1 : 0) + ' 0 ' +
          f(x1) + ' ' + f(-y1) + '" fill="none" stroke="' + st.trait + '" stroke-width="0.8" stroke-dasharray="4 3" vector-effect="non-scaling-stroke"/>');
      } else if (p.t === 'text') {
        const tr = p.rot ? ' transform="rotate(' + (-p.rot) + ' ' + f(p.x) + ' ' + f(-p.y) + ')"' : '';
        parts.push('<text x="' + f(p.x) + '" y="' + f(-p.y) + '" font-size="' + f(p.h * 1.35) + '" fill="' + st.trait +
          '" text-anchor="middle" dominant-baseline="central"' + (p.gras ? ' font-weight="600"' : '') + tr + '>' + echapper(p.txt) + '</text>');
      }
    });
    // flèche du nord
    if (dessin.bornes) {
      const b = dessin.bornes, x = b.maxX - 0.3, y = b.maxY - 0.2;
      parts.push('<g class="nord"><path d="M' + f(x) + ' ' + f(-y) + 'l-0.15 0.45h0.3z" fill="#1d1d1b"/>' +
        '<text x="' + f(x) + '" y="' + f(-y + 0.68) + '" font-size="0.22" text-anchor="middle" dominant-baseline="central">N</text></g>');
    }
    return parts.join('');
  }

  function rendre(svg, dessin, selection) {
    svg.innerHTML = svgContenu(dessin, selection);
  }

  /** Cadre de vue (viewBox) qui montre tout le dessin. */
  function cadreComplet(dessin) {
    const b = dessin.bornes;
    if (!b) return { x: -1, y: -9, w: 12, h: 10 };
    return { x: b.minX, y: -(b.maxY + 0.4), w: b.maxX - b.minX + 0.4, h: b.maxY - b.minY + 0.4 };
  }

  MLP.plan2d = { rendre, cadreComplet, svgContenu, NS };
})(typeof window !== 'undefined' ? window : globalThis);
