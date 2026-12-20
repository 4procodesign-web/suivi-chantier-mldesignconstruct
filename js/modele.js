/* ML Plans — le projet (données) et le placement automatique des pièces.
   Convention : coordonnées en mètres, X vers l'est (droite), Y vers le nord (haut).
   Les dimensions d'une pièce sont ses cotes INTÉRIEURES (comme au relevé). */
(function (G) {
  'use strict';
  const MLP = G.MLP = G.MLP || {};
  const { nombre, r3, nouvelId } = MLP.outils;

  const DIRECTIONS = {
    depart: 'Point de départ',
    droite: 'à droite de',
    gauche: 'à gauche de',
    nord: 'au nord de',
    sud: 'au sud de'
  };

  function projetVide() {
    return {
      app: 'ML Plans', version: 1,
      info: {
        nom: 'Nouveau projet', adresse: '', client: '',
        societe: 'ML Design & Construct', dessinePar: 'Muriel Lamy'
      },
      params: { hsp: 2.60, murExt: 0.30, cloison: 0.10 },
      pieces: [],
      ouvertures: []
    };
  }

  function nouvellePiece(nom, longueur, largeur, direction, ref, decalage) {
    return {
      id: nouvelId('p'), nom: nom || 'Pièce', longueur: longueur, largeur: largeur,
      direction: direction || 'depart', ref: ref || null,
      decalage: decalage == null ? null : decalage, x: 0, y: 0
    };
  }

  function nouvelleOuverture(type, piece, opts) {
    const o = Object.assign({
      id: nouvelId('o'), type: type, piece: piece,
      mur: 'nord', vers: null,
      largeur: type === 'porte' ? 0.90 : 1.20,
      hauteur: type === 'porte' ? 2.10 : 1.35,
      allege: type === 'porte' ? 0 : 0.90,
      decalage: null, ouvreVers: 'piece', charniere: 'gauche'
    }, opts || {});
    return o;
  }

  /** Projet d'exemple : petit appartement. */
  function exemple() {
    const p = projetVide();
    p.info.nom = 'Appartement exemple';
    p.info.adresse = 'Rue de l’Exemple 12, 4000 Liège';
    p.info.client = 'M. et Mme Exemple';
    const sejour = nouvellePiece('Séjour', 5, 4);
    const cuisine = nouvellePiece('Cuisine', 3, 3.5, 'droite', sejour.id);
    const sdb = nouvellePiece('Salle de bain', 2.4, 2, 'nord', cuisine.id);
    const hall = nouvellePiece('Hall', 2.4, 1.5, 'nord', sejour.id);
    const ch = nouvellePiece('Chambre', 3.2, 3, 'gauche', sejour.id, 1);
    p.pieces.push(sejour, cuisine, sdb, hall, ch);
    p.ouvertures.push(
      nouvelleOuverture('porte', sejour.id, { vers: cuisine.id, largeur: 0.90 }),
      nouvelleOuverture('porte', cuisine.id, { vers: sdb.id, largeur: 0.70, charniere: 'droite' }),
      nouvelleOuverture('porte', hall.id, { vers: sejour.id, largeur: 0.83, decalage: 0.5 }),
      nouvelleOuverture('porte', hall.id, { mur: 'nord', largeur: 0.93, ouvreVers: 'piece' }),
      nouvelleOuverture('porte', sejour.id, { vers: ch.id, largeur: 0.83, ouvreVers: 'autre' }),
      nouvelleOuverture('fenetre', sejour.id, { mur: 'sud', largeur: 2.40, hauteur: 1.40, allege: 0.80 }),
      nouvelleOuverture('fenetre', cuisine.id, { mur: 'est', largeur: 1.20 }),
      nouvelleOuverture('fenetre', ch.id, { mur: 'ouest', largeur: 1.40 }),
      nouvelleOuverture('fenetre', sdb.id, { mur: 'est', largeur: 0.60, hauteur: 0.60, allege: 1.60 })
    );
    return p;
  }

  /** Remet d'aplomb un projet lu dans un fichier (champs manquants, anciennes versions). */
  function normaliser(obj) {
    const base = projetVide();
    if (!obj || typeof obj !== 'object') return base;
    const p = {
      app: 'ML Plans', version: 1,
      info: Object.assign(base.info, obj.info || {}),
      params: Object.assign(base.params, obj.params || {}),
      pieces: Array.isArray(obj.pieces) ? obj.pieces : [],
      ouvertures: Array.isArray(obj.ouvertures) ? obj.ouvertures : []
    };
    p.pieces = p.pieces.map(pc => Object.assign(nouvellePiece(), pc));
    p.ouvertures = p.ouvertures.map(o => Object.assign(nouvelleOuverture(o.type === 'fenetre' ? 'fenetre' : 'porte', o.piece), o));
    return p;
  }

  /** Calcule la position (x, y) de chaque pièce d'après « à droite de », « au nord de »…
      Deux pièces voisines sont séparées par l'épaisseur d'une cloison.
      Renvoie une liste { id, nom, x, y, L, W } (L = longueur est-ouest, W = largeur nord-sud). */
  function placer(projet) {
    const cl = MLP.outils.metres(projet.params.cloison, 2, 0.10);
    const parId = {};
    projet.pieces.forEach(pc => { parId[pc.id] = pc; });
    const res = {};
    const enCours = {};

    function pos(pc) {
      if (res[pc.id]) return res[pc.id];
      const L = Math.max(0, nombre(pc.longueur, 0));
      const W = Math.max(0, nombre(pc.largeur, 0));
      let x = nombre(pc.x, 0), y = nombre(pc.y, 0);
      const ref = pc.ref && parId[pc.ref];
      if (pc.direction && pc.direction !== 'depart' && ref && !enCours[pc.id]) {
        enCours[pc.id] = true;
        const r = pos(ref);
        const d = nombre(pc.decalage, 0);
        switch (pc.direction) {
          case 'droite': x = r.x + r.L + cl; y = r.y + d; break;
          case 'gauche': x = r.x - cl - L;   y = r.y + d; break;
          case 'nord':   x = r.x + d;        y = r.y + r.W + cl; break;
          case 'sud':    x = r.x + d;        y = r.y - cl - W; break;
        }
        delete enCours[pc.id];
      }
      res[pc.id] = { id: pc.id, nom: pc.nom || '', x: r3(x), y: r3(y), L: r3(L), W: r3(W) };
      return res[pc.id];
    }
    return projet.pieces.map(pos);
  }

  MLP.modele = { DIRECTIONS, projetVide, nouvellePiece, nouvelleOuverture, exemple, normaliser, placer };
})(typeof window !== 'undefined' ? window : globalThis);
