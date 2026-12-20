/* ML Plans — croquis au doigt (ou à la souris) : tracer, déplacer, étirer une pièce.
   Aimantation : tous les 5 cm, et « collé » aux pièces voisines (alignement des murs,
   ou pièce juste à côté avec l'épaisseur d'une cloison entre les deux).
   Ce fichier ne fait que des calculs (testables) ; l'écran est géré dans app.js.
   Coordonnées en mètres, X vers l'est, Y vers le nord. */
(function (G) {
  'use strict';
  const MLP = G.MLP = G.MLP || {};
  const { r3, metres } = MLP.outils;

  const PAS = 0.05;      // aimantation tous les 5 cm
  const MIN = 0.30;      // plus petite pièce acceptée (30 cm)

  const grille = v => r3(Math.round(v / PAS) * PAS);

  /** Pièces qui dépendent (directement ou non) de la pièce `id` : elles bougent avec elle. */
  function dependantes(projet, id) {
    const res = new Set();
    let ajout = true;
    while (ajout) {
      ajout = false;
      projet.pieces.forEach(p => {
        if (!res.has(p.id) && p.ref && (p.ref === id || res.has(p.ref)) && p.direction !== 'depart') { res.add(p.id); ajout = true; }
      });
    }
    return res;
  }

  /** Positions auxquelles un bord peut « coller », selon le bord :
      x0 = mur ouest, x1 = mur est, y0 = mur sud, y1 = mur nord.
      Un mur se colle soit dans l'alignement du même mur d'une autre pièce,
      soit contre le mur opposé de la pièce voisine, avec une cloison entre les deux. */
  function cibles(projet, exceptId) {
    const cl = metres(projet.params.cloison, 2, 0.10);
    const exclues = exceptId ? dependantes(projet, exceptId) : new Set();
    if (exceptId) exclues.add(exceptId);
    const c = { x0: [], x1: [], y0: [], y1: [] };
    MLP.modele.placer(projet).forEach(p => {
      if (exclues.has(p.id) || !(p.L > 0 && p.W > 0)) return;
      c.x0.push(r3(p.x), r3(p.x + p.L + cl));
      c.x1.push(r3(p.x + p.L), r3(p.x - cl));
      c.y0.push(r3(p.y), r3(p.y + p.W + cl));
      c.y1.push(r3(p.y + p.W), r3(p.y - cl));
    });
    return c;
  }

  /** Cible la plus proche (à moins de `tol`), sinon la grille de 5 cm. */
  function accrocher(v, liste, tol) {
    let best = null;
    liste.forEach(c => { const d = Math.abs(c - v); if (d <= tol && (!best || d < best.d)) best = { v: c, d: d }; });
    return best ? best.v : grille(v);
  }
  /** Comme accrocher, mais renvoie aussi l'écart (null si rien d'assez proche). */
  function ecartCible(v, liste, tol) {
    let best = null;
    liste.forEach(c => { const d = c - v; if (Math.abs(d) <= tol && (best === null || Math.abs(d) < Math.abs(best))) best = d; });
    return best;
  }

  /** Rectangle tracé entre deux points. null s'il est trop petit (simple toucher). */
  function rectangle(a, b, projet, tol) {
    const c = cibles(projet, null);
    const x0 = accrocher(Math.min(a.x, b.x), c.x0, tol), x1 = accrocher(Math.max(a.x, b.x), c.x1, tol);
    const y0 = accrocher(Math.min(a.y, b.y), c.y0, tol), y1 = accrocher(Math.max(a.y, b.y), c.y1, tol);
    if (x1 - x0 < MIN || y1 - y0 < MIN) return null;
    return { x: x0, y: y0, L: r3(x1 - x0), W: r3(y1 - y0) };
  }

  /** Déplacer une pièce (rect = sa position de départ) de dx, dy. */
  function deplacer(rect, dx, dy, projet, id, tol) {
    const c = cibles(projet, id);
    function axe(debut, taille, l0, l1) {
      const e1 = ecartCible(debut, l0, tol), e2 = ecartCible(debut + taille, l1, tol);
      if (e1 === null && e2 === null) return grille(debut);
      if (e2 === null || (e1 !== null && Math.abs(e1) <= Math.abs(e2))) return r3(debut + e1);
      return r3(debut + e2);
    }
    return { x: axe(rect.x + dx, rect.L, c.x0, c.x1), y: axe(rect.y + dy, rect.W, c.y0, c.y1), L: rect.L, W: rect.W };
  }

  /** Étirer un bord (nord, sud, est, ouest) jusqu'au point pt. */
  function etirer(rect, bord, pt, projet, id, tol) {
    const c = cibles(projet, id);
    let x0 = rect.x, x1 = rect.x + rect.L, y0 = rect.y, y1 = rect.y + rect.W;
    if (bord === 'est') x1 = Math.max(accrocher(pt.x, c.x1, tol), x0 + MIN);
    if (bord === 'ouest') x0 = Math.min(accrocher(pt.x, c.x0, tol), x1 - MIN);
    if (bord === 'nord') y1 = Math.max(accrocher(pt.y, c.y1, tol), y0 + MIN);
    if (bord === 'sud') y0 = Math.min(accrocher(pt.y, c.y0, tol), y1 - MIN);
    return { x: r3(x0), y: r3(y0), L: r3(x1 - x0), W: r3(y1 - y0) };
  }

  /** Le point est-il sur un bord de la pièce ? → 'nord' | 'sud' | 'est' | 'ouest' | null */
  function poignee(rect, pt, tol) {
    const dansX = pt.x >= rect.x - tol && pt.x <= rect.x + rect.L + tol;
    const dansY = pt.y >= rect.y - tol && pt.y <= rect.y + rect.W + tol;
    const choix = [];
    if (dansY) {
      choix.push({ bord: 'est', d: Math.abs(pt.x - (rect.x + rect.L)) });
      choix.push({ bord: 'ouest', d: Math.abs(pt.x - rect.x) });
    }
    if (dansX) {
      choix.push({ bord: 'nord', d: Math.abs(pt.y - (rect.y + rect.W)) });
      choix.push({ bord: 'sud', d: Math.abs(pt.y - rect.y) });
    }
    const ok = choix.filter(c => c.d <= tol).sort((a, b) => a.d - b.d);
    return ok.length ? ok[0].bord : null;
  }

  /** Pièce sous le point (positions calculées par placer). */
  function pieceSous(positions, pt) {
    for (let i = positions.length - 1; i >= 0; i--) {
      const p = positions[i];
      if (pt.x >= p.x && pt.x <= p.x + p.L && pt.y >= p.y && pt.y <= p.y + p.W) return p;
    }
    return null;
  }

  /** Donne à une pièce une position et une taille dessinées (elle devient « point de départ »). */
  function appliquer(projet, id, rect) {
    const pc = projet.pieces.find(p => p.id === id);
    if (!pc) return null;
    Object.assign(pc, { direction: 'depart', ref: null, decalage: null,
      x: r3(rect.x), y: r3(rect.y), longueur: r3(rect.L), largeur: r3(rect.W) });
    return pc;
  }

  /** Nouvelle pièce dessinée. */
  function nouvelle(projet, rect, nom) {
    const pc = MLP.modele.nouvellePiece(nom || 'Pièce ' + (projet.pieces.length + 1), r3(rect.L), r3(rect.W), 'depart');
    pc.x = r3(rect.x); pc.y = r3(rect.y);
    projet.pieces.push(pc);
    return pc;
  }

  MLP.croquis = { PAS, MIN, grille, cibles, accrocher, rectangle, deplacer, etirer, poignee, pieceSous, appliquer, nouvelle, dependantes };
})(typeof window !== 'undefined' ? window : globalThis);
