/* ML Plans — export DXF 2D (format AutoCAD R12, le plus largement lisible).
   Unités : mètres. Calques : MURS, OUVERTURES, COTES, TEXTES.
   Les accents sont écrits en codes \U+00E9 (compris par AutoCAD) pour que le fichier reste en ASCII pur. */
(function (G) {
  'use strict';
  const MLP = G.MLP = G.MLP || {};

  function num(v) {
    const n = Math.round(Number(v) * 10000) / 10000;
    return (Object.is(n, -0) ? 0 : n).toString();
  }

  /** Remplace tout caractère non-ASCII par son code \U+XXXX. */
  function texteDxf(s) {
    let out = '';
    for (const ch of String(s == null ? '' : s)) {
      const c = ch.codePointAt(0);
      if (c >= 32 && c < 127) out += ch;
      else if (c < 32) out += ' ';
      else out += '\\U+' + c.toString(16).toUpperCase().padStart(4, '0');
    }
    return out;
  }

  /** Transforme un dessin (voir dessin.js) en texte DXF. */
  function depuisDessin(dessin) {
    const L = [];
    const g = (code, val) => { L.push(String(code)); L.push(String(val)); };
    const b = dessin.bornes || { minX: 0, minY: 0, maxX: 10, maxY: 10 };

    // --- EN-TÊTE ---
    g(0, 'SECTION'); g(2, 'HEADER');
    g(9, '$ACADVER'); g(1, 'AC1009');
    g(9, '$INSBASE'); g(10, 0); g(20, 0); g(30, 0);
    g(9, '$EXTMIN'); g(10, num(b.minX)); g(20, num(b.minY)); g(30, 0);
    g(9, '$EXTMAX'); g(10, num(b.maxX)); g(20, num(b.maxY)); g(30, 0);
    g(9, '$LIMMIN'); g(10, num(b.minX)); g(20, num(b.minY));
    g(9, '$LIMMAX'); g(10, num(b.maxX)); g(20, num(b.maxY));
    g(9, '$LUNITS'); g(70, 2);
    g(9, '$LUPREC'); g(70, 2);
    g(9, '$INSUNITS'); g(70, 6);       // 6 = mètres
    g(9, '$MEASUREMENT'); g(70, 1);    // métrique
    g(9, '$DWGCODEPAGE'); g(3, 'ANSI_1252');
    g(0, 'ENDSEC');

    // --- TABLES : type de ligne, calques, style de texte ---
    g(0, 'SECTION'); g(2, 'TABLES');
    g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 1);
    g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, '0.0');
    g(0, 'ENDTAB');
    const calques = Object.assign({ '0': { couleur: 7 } }, MLP.dessin.CALQUES);
    const noms = Object.keys(calques);
    g(0, 'TABLE'); g(2, 'LAYER'); g(70, noms.length);
    noms.forEach(n => { g(0, 'LAYER'); g(2, n); g(70, 0); g(62, calques[n].couleur); g(6, 'CONTINUOUS'); });
    g(0, 'ENDTAB');
    g(0, 'TABLE'); g(2, 'STYLE'); g(70, 1);
    g(0, 'STYLE'); g(2, 'STANDARD'); g(70, 0); g(40, '0.0'); g(41, '1.0'); g(50, '0.0'); g(71, 0); g(42, '0.2'); g(3, 'txt'); g(4, '');
    g(0, 'ENDTAB');
    g(0, 'ENDSEC');

    g(0, 'SECTION'); g(2, 'BLOCKS'); g(0, 'ENDSEC');

    // --- ENTITÉS ---
    g(0, 'SECTION'); g(2, 'ENTITIES');
    dessin.prims.forEach(p => {
      if (p.t === 'line') {
        g(0, 'LINE'); g(8, p.l);
        g(10, num(p.x1)); g(20, num(p.y1)); g(30, 0);
        g(11, num(p.x2)); g(21, num(p.y2)); g(31, 0);
      } else if (p.t === 'arc') {
        g(0, 'ARC'); g(8, p.l);
        g(10, num(p.cx)); g(20, num(p.cy)); g(30, 0);
        g(40, num(p.r)); g(50, num(p.a0)); g(51, num(p.a1));
      } else if (p.t === 'text') {
        g(0, 'TEXT'); g(8, p.l);
        g(10, num(p.x)); g(20, num(p.y)); g(30, 0);
        g(40, num(p.h)); g(1, texteDxf(p.txt));
        if (p.rot) g(50, num(p.rot));
        g(7, 'STANDARD');
        g(72, 4);                                   // 4 = « Milieu » (centré en largeur et hauteur)
        g(11, num(p.x)); g(21, num(p.y)); g(31, 0);
      }
    });
    g(0, 'ENDSEC');
    g(0, 'EOF');
    return L.join('\r\n') + '\r\n';
  }

  function depuisProjet(projet) {
    return depuisDessin(MLP.dessin.generer(projet));
  }

  MLP.dxf = { depuisDessin, depuisProjet, texteDxf };
})(typeof window !== 'undefined' ? window : globalThis);
