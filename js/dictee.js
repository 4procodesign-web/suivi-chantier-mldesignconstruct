/* ML Plans — comprendre une phrase dictée (ou tapée) et la transformer en pièces, portes, fenêtres.
   Tout se fait ici, par des règles simples : aucune IA, aucun service payant.

   Exemples compris :
     « Séjour 4 mètres 50 sur 3 mètres 20 »
     « Cuisine 3 m sur 3,50 à droite du séjour »
     « Salle de bain deux mètres quarante par deux mètres au nord de la cuisine »
     « Chambre 2, 320 sur 300 à l'ouest du séjour, décalée de 1 mètre »
     « Porte de 90 entre le séjour et la cuisine »
     « Porte de 93 dans le mur nord du hall, s'ouvre vers l'extérieur, charnière à droite »
     « Fenêtre de 1 m 20 sur 1 m 35 au sud du séjour, allège 90 »
     « Hauteur sous plafond 2 mètres 70 »   « Supprimer la cuisine »
   Plusieurs phrases à la suite : séparez par un point, « puis » ou « ensuite ». */
(function (G) {
  'use strict';
  const MLP = G.MLP = G.MLP || {};
  const { metres, fmt, r3 } = MLP.outils;
  const M = MLP.modele;

  /* ================= 1. Découper le texte en mots ================= */

  const sansAccent = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
  const ELISIONS = { "d'": 'de', "l'": 'le', "s'": 'se', "qu'": 'que', "j'": 'je', "n'": 'ne', "c'": 'ce', "m'": 'me' };

  function normaliserMot(o) {
    const n = sansAccent(o.toLowerCase());
    return ELISIONS[n] || n;
  }

  /** Texte → liste de mots { o: tel qu'écrit, n: en minuscules sans accents }. */
  function decouper(texte) {
    let s = String(texte || '').replace(/[’`´]/g, "'").replace(/×/g, ' x ');
    s = s.replace(/(\d)[.,](?=\d)/g, '$1\u0001');          // 4,50 et 4.50 : virgule décimale gardée
    s = s.replace(/[,.;:!?"«»()\[\]\/]/g, ' ').replace(/\u0001/g, ',');
    s = s.replace(/-/g, ' ').replace(/'/g, "' ");
    s = s.replace(/(\d)([^\d\s,'])/g, '$1 $2').replace(/([^\d\s,'])(\d)/g, '$1 $2');   // 4m50 → 4 m 50
    return s.split(/\s+/).filter(Boolean).map(o => ({ o: o, n: normaliserMot(o) }));
  }

  /* ================= 2. Nombres écrits en toutes lettres (belge) ================= */

  const UNITES = { zero: 0, un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9 };
  const DIX = { dix: 10, onze: 11, douze: 12, treize: 13, quatorze: 14, quinze: 15, seize: 16 };
  const DIZAINES = { vingt: 20, vingts: 20, trente: 30, quarante: 40, cinquante: 50, soixante: 60,
    septante: 70, octante: 80, huitante: 80, nonante: 90 };
  const U_M = new Set(['m', 'metre', 'metres', 'mt', 'mts', 'mtr']);
  const U_CM = new Set(['cm', 'centimetre', 'centimetres', 'centi', 'cms']);
  const estUnite = n => U_M.has(n) || U_CM.has(n);
  const estChiffre = n => /^\d+(?:,\d+)?$/.test(n);
  const estMotNombre = n => n in UNITES || n in DIX || n in DIZAINES || n === 'cent' || n === 'cents' || n === 'mille';

  /** Ajoute un mot-nombre au nombre en cours. Renvoie false si le mot commence un AUTRE nombre
      (ex. « quatre cinquante » = 4 puis 50, pas 54). */
  function ajouterMot(run, type, v) {
    const bas = run.courant % 100, d = run.dernier;
    const debut = d === null || d === 'cent' || d === 'mille';
    switch (type) {
      case 'u':
        if (!(debut || d === 'diz' || (d === 'd10' && run.dv === 10))) return false;
        run.courant += v; break;
      case 'd10':
        if (!(debut || (d === 'diz' && (bas === 60 || bas === 80)))) return false;
        run.courant += v; break;
      case 'diz':
        if (v === 20 && d === 'u' && run.dv === 4 && bas === 4) { run.courant += 76; break; }   // quatre-vingt
        if (!debut) return false;
        run.courant += v; break;
      case 'cent':
        if (d === null || d === 'mille') run.courant += 100;
        else if (d === 'u' && run.courant < 10) run.courant *= 100;
        else return false;
        break;
      case 'mille':
        if (d === null) run.total += 1000;
        else if (run.courant > 0 && run.courant < 1000 && run.total === 0) { run.total = run.courant * 1000; run.courant = 0; }
        else return false;
        break;
    }
    run.dernier = type; run.dv = v;
    return true;
  }

  /** Remplace « quatre-vingt-dix », « septante-cinq », « deux cent cinquante »… par des chiffres. */
  function convertirNombres(mots) {
    const res = [];
    let run = null;
    const nouveau = () => ({ total: 0, courant: 0, dernier: null, dv: null });
    const vider = () => {
      if (run) { const v = String(run.total + run.courant); res.push({ o: v, n: v }); run = null; }
    };
    for (let i = 0; i < mots.length; i++) {
      const n = mots[i].n, suiv = mots[i + 1] ? mots[i + 1].n : '';
      if (n === 'et' && run && (suiv === 'un' || suiv === 'une' || suiv === 'onze')) continue;   // soixante et onze
      let type = null, v = null;
      if (n === 'un' || n === 'une') {
        // « une porte » reste un mot ; « un mètre », « chambre un 3 m » deviennent 1
        if (run || estUnite(suiv) || estChiffre(suiv) || (estMotNombre(suiv) && suiv !== 'un' && suiv !== 'une')) { type = 'u'; v = 1; }
      } else if (n in UNITES) { type = 'u'; v = UNITES[n]; }
      else if (n in DIX) { type = 'd10'; v = DIX[n]; }
      else if (n in DIZAINES) { type = 'diz'; v = DIZAINES[n]; }
      else if (n === 'cent' || n === 'cents') type = 'cent';
      else if (n === 'mille') type = 'mille';
      if (type === null) { vider(); res.push(mots[i]); continue; }
      if (!run) run = nouveau();
      if (!ajouterMot(run, type, v)) { vider(); run = nouveau(); ajouterMot(run, type, v); }
    }
    vider();
    return res;
  }

  function mots(texte) { return convertirNombres(decouper(texte)); }

  /* ================= 3. Lire une mesure ================= */

  /** Lit une mesure qui commence au mot i : « 4 mètres 50 », « 4,50 m », « 90 cm », « 4 virgule 5 », « 4 50 ».
      Renvoie { val, fin, explicite } ; explicite = l'unité a été dite (sinon on devinera m ou cm). */
  function lireQuantite(tk, i) {
    const t = tk[i];
    if (!t || !estChiffre(t.n)) return null;
    let a = parseFloat(t.n.replace(',', '.'));
    let j = i + 1;
    if (tk[j] && tk[j].n === 'virgule' && tk[j + 1] && /^\d+$/.test(tk[j + 1].n)) {
      a = parseFloat(t.n + '.' + tk[j + 1].n); j += 2;
    }
    const u = tk[j] && tk[j].n;
    if (u && U_M.has(u)) {
      j++;
      const c = tk[j];
      // « 4 mètres 50 » : les centimètres qui suivent (mais pas « 2 m 3 m »)
      if (c && /^\d{1,2}$/.test(c.n) && !(tk[j + 1] && U_M.has(tk[j + 1].n))) {
        a += parseInt(c.n, 10) / 100; j++;
        if (tk[j] && U_CM.has(tk[j].n)) j++;
      }
      return { val: r3(a), fin: j, explicite: true };
    }
    if (u && U_CM.has(u)) return { val: r3(a / 100), fin: j + 1, explicite: true };
    // « quatre cinquante » → 4 50 → 4,50 m
    if (j === i + 1 && /^\d+$/.test(t.n) && a <= 20 && tk[j] && /^\d{2}$/.test(tk[j].n) &&
        !(tk[j + 1] && estUnite(tk[j + 1].n))) {
      return { val: r3(a + parseInt(tk[j].n, 10) / 100), fin: j + 1, explicite: true };
    }
    return { val: a, fin: j, explicite: false };
  }

  /** Valeur en mètres : sans unité, un grand nombre est lu en centimètres (comme dans les formulaires). */
  function enMetres(q, seuil) { return q.explicite ? q.val : metres(q.val, seuil, null); }

  const SEPARATEURS = new Set(['sur', 'par', 'x', 'fois']);

  /** Cherche « A sur B » (deux mesures). */
  function trouverDimensions(tk, de, pris, avantOk) {
    for (let k = de + 1; k < tk.length; k++) {
      if (pris[k] || !SEPARATEURS.has(tk[k].n)) continue;
      const b = lireQuantite(tk, k + 1);
      if (!b) continue;
      for (let s = de; s < k; s++) {
        if (pris[s]) continue;
        const a = lireQuantite(tk, s);
        if (a && a.fin === k && (!avantOk || avantOk(s))) return { debut: s, fin: b.fin, a: a, b: b };
      }
    }
    return null;
  }

  /* ================= 4. Retrouver une pièce par son nom ================= */

  const ARTICLES = new Set(['le', 'la', 'les', 'de', 'du', 'des', 'a', 'au', 'aux', 'dans', 'en', 'cote', 'pour']);

  function cleNom(nom) {
    const t = mots(nom).map(m => m.n);
    while (t.length > 1 && ARTICLES.has(t[0])) t.shift();
    return t.join(' ');
  }

  /** Lit un nom de pièce à partir du mot i. Renvoie { piece, fin } ou { inconnu: 'texte', fin }. */
  function lirePiece(tk, i, projet) {
    while (i < tk.length && ARTICLES.has(tk[i].n)) i++;
    if (i >= tk.length) return null;
    const pieces = projet.pieces.map(p => ({ p: p, cle: cleNom(p.nom) }));
    const max = Math.min(6, tk.length - i);
    // 1) nom exact, le plus long possible
    for (let L = max; L >= 1; L--) {
      const cle = tk.slice(i, i + L).map(m => m.n).join(' ');
      const trouve = pieces.filter(x => x.cle === cle);
      if (trouve.length) return { piece: trouve[0].p, fin: i + L };
    }
    // 2) début de nom, s'il n'y a qu'une pièce possible (« chambre » pour « Chambre 1 »)
    for (let L = max; L >= 1; L--) {
      const cle = tk.slice(i, i + L).map(m => m.n).join(' ');
      const trouve = pieces.filter(x => x.cle.indexOf(cle + ' ') === 0);
      if (trouve.length === 1) return { piece: trouve[0].p, fin: i + L };
    }
    let f = i;
    while (f < tk.length && !ARRETS.has(tk[f].n)) f++;
    return { inconnu: tk.slice(i, Math.max(f, i + 1)).map(m => m.o).join(' '), fin: Math.max(f, i + 1) };
  }
  const ARRETS = new Set(['et', 'vers', 'decale', 'decalee', 'decalage', 'se', 'ouvre', 'ouvrant', 'qui',
    'charniere', 'charnieres', 'gonds', 'paumelles', 'avec', 'allege', 'hauteur', 'largeur', 'puis']);

  /* ================= 5. Orientation (nord, à droite de…) ================= */

  const ORIENT = { nord: 'nord', sud: 'sud', est: 'est', ouest: 'ouest', haut: 'nord', bas: 'sud',
    dessus: 'nord', dessous: 'sud', droite: 'est', gauche: 'ouest' };
  const AVANT_EST = new Set(['le', 'mur', 'cote', 'facade', 'au']);

  function trouverOrientation(tk, de, a, pris) {
    for (let k = de; k < a; k++) {
      if (pris[k]) continue;
      const n = tk[k].n;
      if (!(n in ORIENT)) continue;
      if (n === 'est' && !(k > 0 && AVANT_EST.has(tk[k - 1].n))) continue;   // « la cuisine est à droite »
      let debut = k;
      while (debut > de && ['a', 'au', 'en', 'le', 'la', 'mur', 'dans', 'cote', 'sur'].indexOf(tk[debut - 1].n) >= 0) debut--;
      return { idx: k, debut: debut, cote: ORIENT[n] };
    }
    return null;
  }
  const COTE_VERS_DIRECTION = { est: 'droite', ouest: 'gauche', nord: 'nord', sud: 'sud' };
  const DIRECTION_TEXTE = { droite: 'à droite de', gauche: 'à gauche de', nord: 'au nord de', sud: 'au sud de' };

  function marquer(pris, a, b) { for (let k = a; k < b; k++) pris[k] = true; }
  const guillemets = s => '« ' + s + ' »';
  const m2 = v => fmt(v) + ' m';
  function majuscule(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  /** « décalée de 1 mètre (vers le sud) » */
  function lireDecalage(tk, pris) {
    for (let k = 0; k < tk.length; k++) {
      if (pris[k] || ['decale', 'decalee', 'decales', 'decalees', 'decalage'].indexOf(tk[k].n) < 0) continue;
      let j = k + 1;
      while (tk[j] && ['de', 'avec', 'un', 'une'].indexOf(tk[j].n) >= 0) j++;
      const q = lireQuantite(tk, j);
      if (!q) return { erreur: 'Je n’ai pas compris la valeur du décalage.' };
      let v = enMetres(q, 50), fin = q.fin;
      if (tk[fin] && tk[fin].n === 'vers') {
        let j2 = fin + 1;
        while (tk[j2] && ['le', 'la', 'l', 'a'].indexOf(tk[j2].n) >= 0) j2++;
        if (tk[j2] && ['sud', 'ouest', 'bas', 'gauche'].indexOf(tk[j2].n) >= 0) { v = -v; fin = j2 + 1; }
        else if (tk[j2] && ['nord', 'est', 'haut', 'droite'].indexOf(tk[j2].n) >= 0) fin = j2 + 1;
      }
      marquer(pris, k, fin);
      return { val: v };
    }
    return null;
  }

  /* ================= 6. Les différentes sortes de phrases ================= */

  const DEBUT_PIECE = new Set(['ajoute', 'ajouter', 'ajoutez', 'cree', 'creer', 'creez', 'nouvelle', 'nouveau',
    'une', 'un', 'le', 'la', 'les', 'et', 'alors']);
  const FIN_NOM = new Set(['fait', 'fais', 'mesure', 'mesurant', 'qui', 'de', 'est', 'se', 'trouve', 'avec', 'en', 'et']);

  function phrasePiece(tk, P) {
    const pris = [];
    let i0 = 0;
    while (i0 < tk.length && (DEBUT_PIECE.has(tk[i0].n) || (tk[i0].n === 'piece' && tk[i0 + 1] && tk[i0 + 1].n !== 'de'))) i0++;
    const dims = trouverDimensions(tk, i0, pris);
    if (dims) marquer(pris, dims.debut, dims.fin);
    const dec = lireDecalage(tk, pris);
    if (dec && dec.erreur) return { ok: false, resume: dec.erreur };
    const orient = trouverOrientation(tk, dims ? dims.fin : i0, tk.length, pris);

    let finNom = dims ? dims.debut : (orient ? orient.debut : tk.length);
    while (finNom > i0 && FIN_NOM.has(tk[finNom - 1].n)) finNom--;
    const nom = majuscule(tk.slice(i0, finNom).map(m => m.o).join(' '));

    let L = null, W = null;
    if (dims) {
      L = enMetres(dims.a, 50); W = enMetres(dims.b, 50);
      if (!(L > 0 && W > 0 && L < 100 && W < 100)) return { ok: false, resume: 'Dimensions impossibles (' + fmt(L) + ' × ' + fmt(W) + ' m).' };
    }

    const existante = nom ? P.pieces.find(p => cleNom(p.nom) === cleNom(nom)) : null;

    let place = null;
    if (orient) {
      const ref = lirePiece(tk, orient.idx + 1, P);
      if (!ref) return { ok: false, resume: 'Dites par rapport à quelle pièce (ex. « à droite du séjour »).' };
      if (ref.inconnu) return { ok: false, resume: 'Je ne trouve pas la pièce ' + guillemets(ref.inconnu) + '. ' + listePieces(P) };
      if (existante && ref.piece.id === existante.id) return { ok: false, resume: 'Une pièce ne peut pas être placée par rapport à elle-même.' };
      if (existante && dependDe(P, ref.piece, existante.id)) {
        return { ok: false, resume: guillemets(ref.piece.nom) + ' est déjà placée par rapport à ' + guillemets(existante.nom) +
          ' : dites plutôt où placer ' + guillemets(ref.piece.nom) + '.' };
      }
      place = { direction: COTE_VERS_DIRECTION[orient.cote], ref: ref.piece };
    }

    if (existante) {
      const changes = [];
      if (dims) { existante.longueur = L; existante.largeur = W; changes.push(m2(L) + ' × ' + m2(W)); }
      if (place) {
        existante.direction = place.direction; existante.ref = place.ref.id;
        changes.push(DIRECTION_TEXTE[place.direction] + ' ' + guillemets(place.ref.nom));
      }
      if (dec) { existante.decalage = dec.val; changes.push(texteDecalage(dec.val, existante.direction)); }
      if (!changes.length) return { ok: false, resume: 'La pièce ' + guillemets(existante.nom) + ' existe déjà : dites ses dimensions ou sa place.' };
      return { ok: true, resume: 'Pièce ' + guillemets(existante.nom) + ' modifiée : ' + changes.join(', ') };
    }

    if (!dims) {
      return { ok: false, resume: nom
        ? 'Je n’ai pas trouvé les dimensions de ' + guillemets(nom) + ' (ex. « 4 mètres 50 sur 3 mètres 20 »).'
        : 'Je n’ai pas compris. Exemple : « Séjour 4 mètres 50 sur 3 mètres 20 à droite de la cuisine ».' };
    }
    const nomFinal = nom || 'Pièce ' + (P.pieces.length + 1);
    let note = '';
    if (!place && P.pieces.length) {
      place = { direction: 'droite', ref: P.pieces[P.pieces.length - 1] };
      note = 'Place non dite : mise à droite de ' + guillemets(place.ref.nom) + '.';
    }
    const pc = M.nouvellePiece(nomFinal, L, W, place ? place.direction : 'depart', place ? place.ref.id : null, dec ? dec.val : null);
    P.pieces.push(pc);
    return {
      ok: true, note: note,
      resume: 'Nouvelle pièce ' + guillemets(nomFinal) + ' : ' + m2(L) + ' × ' + m2(W) +
        (place ? ', ' + DIRECTION_TEXTE[place.direction] + ' ' + guillemets(place.ref.nom) : ' (point de départ)') +
        (dec ? ', ' + texteDecalage(dec.val, place ? place.direction : 'droite') : '')
    };
  }

  /** La pièce `p` est-elle (directement ou non) placée par rapport à la pièce `id` ? */
  function dependDe(P, p, id) {
    const vus = {};
    while (p && p.ref && !vus[p.id]) {
      if (p.ref === id) return true;
      vus[p.id] = true;
      p = P.pieces.find(x => x.id === p.ref);
    }
    return false;
  }

  /** « décalée de 0,50 m vers le sud » */
  function texteDecalage(v, direction) {
    const lateral = direction === 'nord' || direction === 'sud';
    const sens = v >= 0 ? (lateral ? 'vers l’est' : 'vers le nord') : (lateral ? 'vers l’ouest' : 'vers le sud');
    return 'décalée de ' + m2(Math.abs(v)) + ' ' + sens;
  }

  function listePieces(P) {
    return P.pieces.length ? 'Pièces : ' + P.pieces.map(p => p.nom).join(', ') + '.' : 'Aucune pièce pour l’instant.';
  }

  /** Porte ou fenêtre. */
  function phraseOuverture(tk, P) {
    const pris = [];
    const n = tk.map(m => m.n);
    let type = 'porte', porteFenetre = false;
    const iPorte = n.indexOf('porte'), iFen = n.indexOf('fenetre');
    if (iPorte >= 0 && iFen === iPorte + 1) { type = 'fenetre'; porteFenetre = true; marquer(pris, iPorte, iFen + 1); }
    else if (iPorte >= 0 && (iFen < 0 || iPorte < iFen)) { marquer(pris, iPorte, iPorte + 1); }
    else { type = 'fenetre'; marquer(pris, iFen, iFen + 1); }
    const motCle = porteFenetre ? iFen : (type === 'porte' ? iPorte : iFen);
    const nomType = porteFenetre ? 'Porte-fenêtre' : (type === 'porte' ? 'Porte' : 'Fenêtre');

    // charnière à droite / gauche
    let charniere = null;
    for (let k = 0; k < tk.length; k++) {
      if (['charniere', 'charnieres', 'gonds', 'paumelles'].indexOf(n[k]) < 0) continue;
      for (let j = k + 1; j < Math.min(k + 4, tk.length); j++) {
        if (n[j] === 'droite' || n[j] === 'gauche') { charniere = n[j]; marquer(pris, k, j + 1); break; }
      }
    }
    // s'ouvre vers / dans …
    let sens = null;
    for (let k = 0; k < tk.length; k++) {
      if (pris[k] || ['ouvre', 'ouvrant', 'ouvrante', 'ouverture', 'ouvrent'].indexOf(n[k]) < 0) continue;
      let debut = k;
      while (debut > 0 && ['se', 'qui'].indexOf(n[debut - 1]) >= 0) debut--;
      let j = k + 1;
      while (tk[j] && ['vers', 'dans', 'cote', 'sur', 'du', 'de', 'la', 'le', 'a', 'l', 'en'].indexOf(n[j]) >= 0) j++;
      if (n[j] === 'exterieur' || n[j] === 'dehors') { sens = { ext: true }; marquer(pris, debut, j + 1); }
      else if (n[j] === 'interieur' || n[j] === 'dedans') { sens = { int: true }; marquer(pris, debut, j + 1); }
      else {
        const r = lirePiece(tk, j, P);
        if (r && r.piece) { sens = { piece: r.piece }; marquer(pris, debut, r.fin); }
        else return { ok: false, resume: 'Je n’ai pas compris de quel côté s’ouvre la porte.' };
      }
      break;
    }
    // hauteur, allège, décalage
    const valeurs = {};
    for (let k = 0; k < tk.length; k++) {
      const cle = { hauteur: 'hauteur', allege: 'allege', largeur: 'largeur' }[n[k]];
      if (!cle || pris[k]) continue;
      let j = k + 1;
      while (tk[j] && ['de', 'a', 'en'].indexOf(n[j]) >= 0) j++;
      const q = lireQuantite(tk, j);
      if (!q) continue;
      valeurs[cle] = enMetres(q, 10);
      marquer(pris, k, q.fin);
    }
    const dec = lireDecalage(tk, pris);
    if (dec && dec.erreur) return { ok: false, resume: dec.erreur };

    // largeur (× hauteur) : juste après « porte de … », pas un numéro de pièce (« chambre 2 »)
    const avantOk = s => s > 0 && ['de', 'en', 'd', 'porte', 'fenetre', 'largeur', 'mesurant', 'fait'].indexOf(n[s - 1]) >= 0;
    const dims = trouverDimensions(tk, motCle + 1, pris, avantOk);
    if (dims) {
      valeurs.largeur = enMetres(dims.a, 10); valeurs.hauteur = enMetres(dims.b, 10);
      marquer(pris, dims.debut, dims.fin);
    } else if (valeurs.largeur == null) {
      for (let s = motCle + 1; s < tk.length; s++) {
        if (pris[s] || !avantOk(s)) continue;
        const q = lireQuantite(tk, s);
        if (q) { valeurs.largeur = enMetres(q, 10); marquer(pris, s, q.fin); break; }
      }
    }

    // où ?
    let piece = null, vers = null, mur = null;
    const iEntre = n.findIndex((m, k) => m === 'entre' && !pris[k]);
    const iVers = n.findIndex((m, k) => m === 'vers' && !pris[k]);
    const orient = trouverOrientation(tk, 0, tk.length, pris);
    if (iEntre >= 0) {
      const A = lirePiece(tk, iEntre + 1, P);
      if (!A || A.inconnu) return { ok: false, resume: 'Je ne trouve pas la pièce ' + guillemets(A ? A.inconnu : '?') + '. ' + listePieces(P) };
      let j = A.fin;
      if (n[j] === 'et') j++;
      const B = lirePiece(tk, j, P);
      if (!B || B.inconnu) return { ok: false, resume: 'Je ne trouve pas la pièce ' + guillemets(B ? B.inconnu : '?') + '. ' + listePieces(P) };
      piece = A.piece; vers = B.piece;
    } else if (orient) {
      const r = lirePiece(tk, orient.idx + 1, P);
      if (r && r.inconnu) return { ok: false, resume: 'Je ne trouve pas la pièce ' + guillemets(r.inconnu) + '. ' + listePieces(P) };
      if (r) piece = r.piece;
      else if (P.pieces.length === 1) piece = P.pieces[0];
      else return { ok: false, resume: 'Dites dans quelle pièce (ex. « mur nord du hall »).' };
      mur = orient.cote;
    } else if (iVers >= 0) {
      let A = null;
      for (let k = motCle + 1; k < iVers && !A; k++) {
        if (pris[k]) continue;
        const r = lirePiece(tk, k, P);
        if (r && r.piece && r.fin <= iVers) A = r.piece;
      }
      const B = lirePiece(tk, iVers + 1, P);
      if (!A || !B || B.inconnu) return { ok: false, resume: 'Je n’ai pas compris entre quelles pièces. ' + listePieces(P) };
      piece = A; vers = B.piece;
    } else {
      return { ok: false, resume: 'Dites où : « entre le séjour et la cuisine » ou « dans le mur nord du hall ».' };
    }
    if (vers && piece.id === vers.id) return { ok: false, resume: 'Les deux pièces sont les mêmes.' };
    if (type === 'fenetre' && vers) return { ok: false, resume: 'Une fenêtre se place dans un mur extérieur (ex. « fenêtre au sud du séjour »).' };

    const opts = { };
    if (vers) opts.vers = vers.id; else opts.mur = mur;
    let note = '';
    if (porteFenetre) { opts.allege = 0; opts.hauteur = 2.15; }
    if (valeurs.largeur != null) opts.largeur = valeurs.largeur;
    else note = 'Largeur non dite : ' + m2(type === 'porte' ? 0.90 : 1.20) + ' par défaut.';
    if (valeurs.hauteur != null) opts.hauteur = valeurs.hauteur;
    if (valeurs.allege != null) opts.allege = valeurs.allege;
    if (dec) opts.decalage = dec.val;
    if (charniere) opts.charniere = charniere;
    if (sens) {
      if (sens.ext) opts.ouvreVers = 'autre';
      else if (sens.int) opts.ouvreVers = 'piece';
      else if (sens.piece.id === piece.id) opts.ouvreVers = 'piece';
      else if (vers && sens.piece.id === vers.id) opts.ouvreVers = 'autre';
      else return { ok: false, resume: 'La porte ne peut pas s’ouvrir vers ' + guillemets(sens.piece.nom) + '.' };
    }
    const o = M.nouvelleOuverture(type, piece.id, opts);
    if (!(o.largeur > 0 && o.largeur < 10)) return { ok: false, resume: 'Largeur impossible.' };
    P.ouvertures.push(o);

    const morceaux = [nomType + ' de ' + m2(o.largeur) + (valeurs.hauteur != null || porteFenetre ? ' × ' + m2(o.hauteur) : '')];
    morceaux.push(vers ? 'entre ' + guillemets(piece.nom) + ' et ' + guillemets(vers.nom) : 'mur ' + mur + ' de ' + guillemets(piece.nom));
    if (type === 'fenetre' && !porteFenetre) morceaux.push('allège ' + m2(o.allege));
    if (dec) morceaux.push('à ' + m2(dec.val) + ' du coin');
    if (type === 'porte' && (sens || charniere)) {
      morceaux.push('s’ouvre ' + (o.ouvreVers === 'autre' ? (vers ? 'vers ' + guillemets(vers.nom) : 'vers l’extérieur') : 'dans ' + guillemets(piece.nom)) +
        ', charnière à ' + o.charniere);
    }
    return { ok: true, resume: morceaux.join(', '), note: note };
  }

  function phraseSupprimer(tk, P) {
    const n = tk.map(m => m.n);
    if (n.indexOf('porte') >= 0 || n.indexOf('fenetre') >= 0) {
      return { ok: false, resume: 'Pour supprimer une porte ou une fenêtre, utilisez l’onglet « Portes & fenêtres » (bouton ✕).' };
    }
    let i = 1;
    while (tk[i] && (ARTICLES.has(n[i]) || n[i] === 'piece')) i++;
    const r = lirePiece(tk, i, P);
    if (!r || r.inconnu) return { ok: false, resume: 'Je ne trouve pas la pièce ' + guillemets(r ? r.inconnu : '?') + '. ' + listePieces(P) };
    const id = r.piece.id;
    const pos = M.placer(P);
    P.pieces.forEach(p => {
      if (p.ref === id) {          // les pièces placées par rapport à elle restent où elles sont
        const q = pos.find(z => z.id === p.id);
        p.x = q.x; p.y = q.y; p.ref = null; p.direction = 'depart';
      }
    });
    const nbOuv = P.ouvertures.filter(o => o.piece === id || o.vers === id).length;
    P.pieces = P.pieces.filter(p => p.id !== id);
    P.ouvertures = P.ouvertures.filter(o => o.piece !== id && o.vers !== id);
    return { ok: true, resume: 'Pièce ' + guillemets(r.piece.nom) + ' supprimée' + (nbOuv ? ' (et ' + nbOuv + ' porte(s)/fenêtre(s))' : '') };
  }

  function phraseParametre(tk, P, cle) {
    let q = null;
    for (let k = 0; k < tk.length && !q; k++) q = lireQuantite(tk, k);
    if (!q) return { ok: false, resume: 'Je n’ai pas entendu de valeur.' };
    let v;
    if (cle === 'hsp') {
      v = enMetres(q, 10);
      if (!(v > 1.5 && v < 10)) return { ok: false, resume: 'Hauteur sous plafond impossible : ' + m2(v) + '.' };
      P.params.hsp = v;
      return { ok: true, resume: 'Hauteur sous plafond : ' + m2(v) };
    }
    v = q.explicite ? q.val : (q.val < 2 ? q.val : q.val / 100);
    if (!(v > 0 && v < 2)) return { ok: false, resume: 'Épaisseur impossible.' };
    P.params[cle] = v;
    return { ok: true, resume: (cle === 'murExt' ? 'Murs extérieurs' : 'Cloisons') + ' : ' + fmt(v * 100, 0) + ' cm' };
  }

  const INFOS = [
    { cle: 'nom', titre: 'Nom du projet', re: /^\s*(?:le\s+)?(?:nom\s+du\s+projet|projet)\s*:?\s*(?:est\s+|s['’]appelle\s+)?(.+)$/i },
    { cle: 'client', titre: 'Client', re: /^\s*(?:le\s+|la\s+)?client(?:e)?\s*:?\s*(?:est\s+|s['’]appelle\s+)?(.+)$/i },
    { cle: 'adresse', titre: 'Adresse', re: /^\s*(?:l['’]\s*)?adresse\s*:?\s*(?:est\s+)?(.+)$/i }
  ];

  /* ================= 7. Interpréter tout un texte ================= */

  const VERBES_SUPPR = new Set(['supprimer', 'supprime', 'supprimez', 'efface', 'effacer', 'effacez',
    'enleve', 'enlever', 'enlevez', 'retire', 'retirer', 'retirez']);

  function interpreterPhrase(texte, P) {
    for (const info of INFOS) {
      const m = texte.match(info.re);
      if (m && m[1].trim()) {
        P.info[info.cle] = m[1].trim();
        return { ok: true, resume: info.titre + ' : ' + guillemets(P.info[info.cle]) };
      }
    }
    const tk = mots(texte);
    if (!tk.length) return null;
    const n = tk.map(m => m.n);
    if (n.indexOf('plafond') >= 0 || (n[0] === 'hauteur' && n.indexOf('porte') < 0 && n.indexOf('fenetre') < 0)) return phraseParametre(tk, P, 'hsp');
    if (VERBES_SUPPR.has(n[0])) return phraseSupprimer(tk, P);
    if (n.indexOf('porte') >= 0 || n.indexOf('fenetre') >= 0) return phraseOuverture(tk, P);
    const n0 = ARTICLES.has(n[0]) ? 1 : 0;
    if ((n[n0] === 'mur' || n[n0] === 'murs') && (n.indexOf('exterieur') >= 0 || n.indexOf('exterieurs') >= 0 || n.indexOf('facade') >= 0)) return phraseParametre(tk, P, 'murExt');
    if (n[n0] === 'epaisseur' && n.indexOf('murs') >= 0) return phraseParametre(tk, P, 'murExt');
    if (n[n0] === 'cloison' || n[n0] === 'cloisons') return phraseParametre(tk, P, 'cloison');
    return phrasePiece(tk, P);
  }

  /** Découpe en phrases : point, point-virgule, retour à la ligne, « puis », « ensuite ». */
  function phrases(texte) {
    return String(texte || '')
      .split(/[;\n!?]|\.(?=\s|$)|(?:^|\s)(?:puis|ensuite|et\s+puis)(?=\s|$)/i)
      .map(s => (s || '').trim()).filter(Boolean);
  }

  /** Point d'entrée : renvoie { projet (copie modifiée), lignes: [{ texte, ok, resume, note }], nbOk }.
      Le projet d'origine n'est jamais modifié : c'est le bouton « Valider » qui l'adopte. */
  function interpreter(texte, projet) {
    const P = JSON.parse(JSON.stringify(projet));
    const lignes = [];
    phrases(texte).forEach(ph => {
      let r;
      try { r = interpreterPhrase(ph, P); }
      catch (e) { r = { ok: false, resume: 'Je n’ai pas compris cette phrase.' }; }
      if (r) lignes.push(Object.assign({ texte: ph, note: '' }, r));
    });
    return { projet: P, lignes: lignes, nbOk: lignes.filter(l => l.ok).length };
  }

  /** « annuler », « annule », « retour » dit seul. */
  function estAnnulation(texte) {
    return /^\s*(annule[rz]?|retour|oups)\s*[.!]?\s*$/i.test(String(texte || ''));
  }

  MLP.dictee = { decouper, convertirNombres, mots, lireQuantite, enMetres, phrases, interpreter, estAnnulation, cleNom };
})(typeof window !== 'undefined' ? window : globalThis);
