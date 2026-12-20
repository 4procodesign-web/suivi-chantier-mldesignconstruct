/* ML Plans — l'écran : formulaires, plan, boutons, sauvegarde. */
(function () {
  'use strict';
  const { nombre, metres, fmt, echapper, nomFichier, telecharger, r3 } = MLP.outils;
  const M = MLP.modele;
  const CLE_STOCKAGE = 'mlplans.projet';

  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));

  let projet = null;
  let dessin = null;
  let selection = null;
  let vb = null;            // cadre de vue du plan {x, y, w, h}
  let apercu = null;        // projet modifié (dictée ou croquis en cours), pas encore validé
  let apercuDictee = false; // l'aperçu vient-il de la dictée ?
  let vue = '2d';           // '2d' = plan, '3d' = maquette

  /* ---------- messages ---------- */
  let minuteurMsg = null;
  function message(txt) {
    const m = $('#message');
    m.textContent = txt;
    m.classList.add('visible');
    clearTimeout(minuteurMsg);
    minuteurMsg = setTimeout(() => m.classList.remove('visible'), 2600);
  }

  /* ---------- sauvegarde automatique (dans le navigateur) ---------- */
  let minuteurSauve = null;
  function sauverAuto() {
    clearTimeout(minuteurSauve);
    minuteurSauve = setTimeout(() => {
      try { localStorage.setItem(CLE_STOCKAGE, JSON.stringify(projet)); } catch (e) { /* stockage plein ou interdit */ }
    }, 300);
  }
  function chargerAuto() {
    try {
      const txt = localStorage.getItem(CLE_STOCKAGE);
      if (txt) return M.normaliser(JSON.parse(txt));
    } catch (e) { /* ignoré */ }
    return null;
  }

  /* ---------- affichage du plan ---------- */
  function appliquerCadre() {
    const svg = $('#plan');
    const r = svg.getBoundingClientRect();
    // garder les proportions de l'écran pour ne pas déformer
    const ratio = r.width > 0 && r.height > 0 ? r.width / r.height : 1.4;
    let { x, y, w, h } = vb;
    if (w / h < ratio) { const nw = h * ratio; x -= (nw - w) / 2; w = nw; }
    else { const nh = w / ratio; y -= (nh - h) / 2; h = nh; }
    vb = { x, y, w, h };
    svg.setAttribute('viewBox', [x, y, w, h].map(v => r3(v)).join(' '));
  }
  function ajusterVue() { vb = MLP.plan2d.cadreComplet(dessin); appliquerCadre(); }

  function rafraichir(opts) {
    dessin = MLP.dessin.generer(apercu || projet);
    MLP.plan2d.rendre($('#plan'), dessin, selection);
    if (vue === '3d') MLP.vue3d.maj(dessin);
    $('#plan').classList.toggle('apercu', !!apercu && apercuDictee);
    $('#bandeauApercu').classList.toggle('visible', !!apercu && apercuDictee);
    if (!vb || (opts && opts.ajuster)) ajusterVue();
    // surfaces dans le tableau
    const parId = {};
    dessin.pieces.forEach(p => { parId[p.id] = p; });
    $$('#corpsPieces tr').forEach(tr => {
      const p = parId[tr.dataset.id];
      tr.querySelector('.surf').textContent = p ? fmt(p.L * p.W) + ' m²' : '—';
      tr.classList.toggle('choisi', tr.dataset.id === selection);
    });
    $('#infoSurface').textContent = dessin.pieces.length
      ? dessin.pieces.length + ' pièce(s) — surface nette totale : ' + fmt(dessin.surfaceTotale) + ' m²'
      : 'Ajoutez une pièce pour commencer';
    $('#avertissements').innerHTML = dessin.avert.map(a => '<div>⚠ ' + echapper(a) + '</div>').join('');
    $('#nomProjetEntete').textContent = projet.info.nom || '';
    document.title = 'ML Plans — ' + (projet.info.nom || '');
    sauverAuto();
  }

  /* ---------- valeurs dans les champs ---------- */
  const enTexte = v => (v === null || v === undefined || v === '') ? '' : String(v).replace('.', ',');

  /* ---------- onglet Projet ---------- */
  function remplirProjet() {
    $$('[data-info]').forEach(inp => { inp.value = projet.info[inp.dataset.info] || ''; });
    $$('[data-param]').forEach(inp => {
      const v = projet.params[inp.dataset.param];
      inp.value = inp.dataset.unite === 'cm' ? enTexte(r3(v * 100)) : enTexte(v);
    });
  }
  $$('[data-info]').forEach(inp => inp.addEventListener('input', () => {
    projet.info[inp.dataset.info] = inp.value; rafraichir();
  }));
  $$('[data-param]').forEach(inp => inp.addEventListener('input', () => {
    const k = inp.dataset.param;
    if (inp.dataset.unite === 'cm') {
      const n = nombre(inp.value, null);
      if (n === null) return;
      projet.params[k] = n < 2 ? n : n / 100;   // 30 → 0,30 m ; 0,3 accepté aussi
    } else {
      const n = metres(inp.value, 10, null);
      if (n === null) return;
      projet.params[k] = n;
    }
    rafraichir();
  }));

  /* ---------- onglet Pièces ---------- */
  function optionsDirection(val) {
    return Object.keys(M.DIRECTIONS).map(k =>
      '<option value="' + k + '"' + (k === val ? ' selected' : '') + '>' + M.DIRECTIONS[k] + '</option>').join('');
  }

  function rendrePieces() {
    const tb = $('#corpsPieces');
    tb.innerHTML = projet.pieces.map(pc =>
      '<tr data-id="' + pc.id + '">' +
      '<td><input data-champ="nom" value="' + echapper(pc.nom) + '"></td>' +
      '<td><input data-champ="longueur" class="num" inputmode="decimal" value="' + enTexte(pc.longueur) + '"></td>' +
      '<td><input data-champ="largeur" class="num" inputmode="decimal" value="' + enTexte(pc.largeur) + '"></td>' +
      '<td><select data-champ="direction">' + optionsDirection(pc.direction || 'depart') + '</select></td>' +
      '<td><select data-champ="ref" data-liste="ref"></select></td>' +
      '<td><input data-champ="decalage" class="num" inputmode="decimal" value="' + enTexte(pc.decalage) + '"></td>' +
      '<td class="surf"></td>' +
      '<td><button class="suppr" title="Supprimer cette pièce">✕</button></td>' +
      '</tr>').join('');
    majListes();
  }

  /** Met à jour les listes déroulantes qui contiennent des noms de pièces (sans tout redessiner). */
  function majListes() {
    $$('#corpsPieces tr').forEach(tr => {
      const pc = trouverPiece(tr.dataset.id);
      const sel = tr.querySelector('[data-champ="ref"]');
      sel.innerHTML = '<option value="">—</option>' + projet.pieces.filter(p => p.id !== pc.id)
        .map(p => '<option value="' + p.id + '"' + (p.id === pc.ref ? ' selected' : '') + '>' + echapper(p.nom) + '</option>').join('');
      sel.disabled = (pc.direction === 'depart');
      tr.querySelector('[data-champ="decalage"]').disabled = (pc.direction === 'depart');
    });
    $$('#corpsOuvertures tr').forEach(tr => {
      const o = trouverOuverture(tr.dataset.id);
      if (!o) return;   // ligne d'un ancien projet (le tableau va être redessiné)
      tr.querySelector('[data-champ="piece"]').innerHTML = projet.pieces
        .map(p => '<option value="' + p.id + '"' + (p.id === o.piece ? ' selected' : '') + '>' + echapper(p.nom) + '</option>').join('');
      const ou = o.vers ? 'vers:' + o.vers : 'mur:' + (o.mur || 'nord');
      const murs = ['nord', 'sud', 'est', 'ouest'].map(c =>
        '<option value="mur:' + c + '"' + (ou === 'mur:' + c ? ' selected' : '') + '>Mur ' + c + ' (extérieur)</option>');
      const vers = projet.pieces.filter(p => p.id !== o.piece).map(p =>
        '<option value="vers:' + p.id + '"' + (ou === 'vers:' + p.id ? ' selected' : '') + '>Vers ' + echapper(p.nom) + '</option>');
      tr.querySelector('[data-champ="ou"]').innerHTML = murs.concat(vers).join('');
    });
  }

  function trouverPiece(id) { return projet.pieces.find(p => p.id === id); }
  function trouverOuverture(id) { return projet.ouvertures.find(o => o.id === id); }

  $('#corpsPieces').addEventListener('input', ev => {
    const tr = ev.target.closest('tr'); if (!tr) return;
    const pc = trouverPiece(tr.dataset.id); const champ = ev.target.dataset.champ;
    const v = ev.target.value;
    if (champ === 'nom') pc.nom = v;
    else if (champ === 'longueur' || champ === 'largeur') pc[champ] = metres(v, 50, null);
    else if (champ === 'decalage') pc.decalage = metres(v, 50, null);
    else return;
    rafraichir();
  });
  $('#corpsPieces').addEventListener('change', ev => {
    const tr = ev.target.closest('tr'); if (!tr) return;
    const pc = trouverPiece(tr.dataset.id); const champ = ev.target.dataset.champ;
    if (champ === 'direction') {
      if (ev.target.value === 'depart') {
        // on garde la pièce là où elle est
        const pos = M.placer(projet).find(p => p.id === pc.id);
        pc.x = pos.x; pc.y = pos.y; pc.ref = null;
      } else if (!pc.ref) {
        const autre = projet.pieces.find(p => p.id !== pc.id);
        pc.ref = autre ? autre.id : null;
      }
      pc.direction = ev.target.value;
      majListes();
    } else if (champ === 'ref') {
      pc.ref = ev.target.value || null;
    } else if (champ === 'nom') {
      majListes();
    }
    rafraichir();
  });
  $('#corpsPieces').addEventListener('click', ev => {
    const tr = ev.target.closest('tr'); if (!tr) return;
    if (ev.target.closest('button.suppr')) {
      supprimerPiece(tr.dataset.id);
      return;
    }
    selection = tr.dataset.id;
    rafraichir();
  });

  function supprimerPiece(id) {
    const pc = trouverPiece(id);
    if (!confirm('Supprimer la pièce « ' + (pc.nom || '') + ' » et ses portes et fenêtres ?')) return;
    // les pièces placées par rapport à celle-ci restent où elles sont
    const pos = M.placer(projet);
    projet.pieces.forEach(p => {
      if (p.ref === id) {
        const q = pos.find(z => z.id === p.id);
        p.x = q.x; p.y = q.y; p.ref = null; p.direction = 'depart';
      }
    });
    projet.pieces = projet.pieces.filter(p => p.id !== id);
    projet.ouvertures = projet.ouvertures.filter(o => o.piece !== id && o.vers !== id);
    if (selection === id) selection = null;
    rendrePieces(); rendreOuvertures(); rafraichir();
  }

  $('#ajoutPiece').addEventListener('click', () => {
    const der = projet.pieces[projet.pieces.length - 1];
    const pc = M.nouvellePiece('Pièce ' + (projet.pieces.length + 1), 3, 3, der ? 'droite' : 'depart', der ? der.id : null);
    projet.pieces.push(pc);
    selection = pc.id;
    rendrePieces(); majListes(); rafraichir({ ajuster: true });
    const inp = $('#corpsPieces tr:last-child input[data-champ="nom"]');
    if (inp) { inp.focus(); inp.select(); }
  });

  /* ---------- onglet Portes & fenêtres ---------- */
  const SENS = {
    'piece-gauche': 'Dans la pièce, charnière à gauche',
    'piece-droite': 'Dans la pièce, charnière à droite',
    'autre-gauche': 'De l’autre côté, charnière à gauche',
    'autre-droite': 'De l’autre côté, charnière à droite'
  };

  function rendreOuvertures() {
    const tb = $('#corpsOuvertures');
    tb.innerHTML = projet.ouvertures.map(o => {
      const porte = o.type !== 'fenetre';
      const sens = (o.ouvreVers === 'autre' ? 'autre' : 'piece') + '-' + (o.charniere === 'droite' ? 'droite' : 'gauche');
      return '<tr data-id="' + o.id + '">' +
        '<td><select data-champ="type"><option value="porte"' + (porte ? ' selected' : '') + '>Porte</option>' +
        '<option value="fenetre"' + (!porte ? ' selected' : '') + '>Fenêtre</option></select></td>' +
        '<td><select data-champ="piece"></select></td>' +
        '<td><select data-champ="ou"></select></td>' +
        '<td><input data-champ="largeur" class="num" inputmode="decimal" value="' + enTexte(o.largeur) + '"></td>' +
        '<td><input data-champ="hauteur" class="num" inputmode="decimal" value="' + enTexte(o.hauteur) + '"></td>' +
        '<td><input data-champ="allege" class="num" inputmode="decimal" value="' + (porte ? '' : enTexte(o.allege)) + '"' + (porte ? ' disabled' : '') + '></td>' +
        '<td><input data-champ="decalage" class="num" inputmode="decimal" value="' + enTexte(o.decalage) + '"></td>' +
        '<td><select data-champ="sens"' + (porte ? '' : ' disabled') + '>' + Object.keys(SENS).map(k =>
          '<option value="' + k + '"' + (k === sens ? ' selected' : '') + '>' + SENS[k] + '</option>').join('') + '</select></td>' +
        '<td><button class="suppr" title="Supprimer">✕</button></td>' +
        '</tr>';
    }).join('');
    majListes();
  }

  $('#corpsOuvertures').addEventListener('input', ev => {
    const tr = ev.target.closest('tr'); if (!tr) return;
    const o = trouverOuverture(tr.dataset.id); const champ = ev.target.dataset.champ;
    if (['largeur', 'hauteur', 'allege', 'decalage'].indexOf(champ) < 0) return;
    o[champ] = metres(ev.target.value, 10, null);
    rafraichir();
  });
  $('#corpsOuvertures').addEventListener('change', ev => {
    const tr = ev.target.closest('tr'); if (!tr) return;
    const o = trouverOuverture(tr.dataset.id); const champ = ev.target.dataset.champ; const v = ev.target.value;
    if (champ === 'type') {
      o.type = v;
      if (v === 'fenetre') { if (o.allege == null || o.allege === 0) o.allege = 0.90; if (o.hauteur >= 2) o.hauteur = 1.35; }
      else { if (o.hauteur == null || o.hauteur < 2) o.hauteur = 2.10; }
      rendreOuvertures();
    } else if (champ === 'piece') {
      o.piece = v; if (o.vers === v) o.vers = null;
      majListes();
    } else if (champ === 'ou') {
      if (v.indexOf('vers:') === 0) { o.vers = v.slice(5); }
      else { o.vers = null; o.mur = v.slice(4); }
    } else if (champ === 'sens') {
      const [cote, ch] = v.split('-');
      o.ouvreVers = cote; o.charniere = ch;
    }
    rafraichir();
  });
  $('#corpsOuvertures').addEventListener('click', ev => {
    if (!ev.target.closest('button.suppr')) return;
    const tr = ev.target.closest('tr');
    projet.ouvertures = projet.ouvertures.filter(o => o.id !== tr.dataset.id);
    rendreOuvertures(); rafraichir();
  });

  function ajouterOuverture(type) {
    if (!projet.pieces.length) { message('Ajoutez d’abord une pièce.'); return; }
    const piece = selection && trouverPiece(selection) ? selection : projet.pieces[0].id;
    projet.ouvertures.push(M.nouvelleOuverture(type, piece));
    rendreOuvertures(); rafraichir();
  }
  $('#ajoutPorte').addEventListener('click', () => ajouterOuverture('porte'));
  $('#ajoutFenetre').addEventListener('click', () => ajouterOuverture('fenetre'));

  /* ---------- onglets ---------- */
  $$('.onglets button').forEach(b => b.addEventListener('click', () => {
    $$('.onglets button').forEach(x => x.classList.toggle('actif', x === b));
    $$('.onglet').forEach(o => o.classList.toggle('actif', o.id === 'onglet-' + b.dataset.onglet));
    if (b.dataset.onglet === 'dictee') analyserDictee();
    else if (apercu) { apercu = null; rafraichir(); }   // l'aperçu ne reste affiché que dans l'onglet Dictée
  }));
  function ouvrirOnglet(nom) { const b = document.querySelector('.onglets button[data-onglet="' + nom + '"]'); if (b) b.click(); }

  /* ---------- dictée vocale ---------- */
  const D = MLP.dictee;
  const zone = $('#texteDictee');
  const btnMicro = $('#btnMicro');
  let resultat = null;        // dernière analyse du texte
  const pile = [];            // projets avant chaque dictée validée (pour « Annuler »)

  function etat(txt, erreur) {
    const e = $('#etatMicro');
    e.textContent = txt; e.classList.toggle('erreur', !!erreur);
  }

  function majBoutonsDictee() {
    const texte = zone.value.trim() !== '';
    $('#btnValider').disabled = !(resultat && (resultat.annuler ? pile.length : resultat.nbOk));
    $('#btnCorriger').disabled = !texte;
    $('#btnEffacer').disabled = !texte;
    $('#btnAnnulerDictee').disabled = !pile.length;
    $('#btnAnnuler').disabled = !pile.length;
  }

  /** Garde l'état actuel pour pouvoir revenir en arrière (dictée, croquis). */
  function memoriser() {
    pile.push(JSON.stringify(projet));
    if (pile.length > 30) pile.shift();
    majBoutonsDictee();
  }

  function analyserDictee() {
    const txt = zone.value;
    const avant = apercu ? apercu.pieces.length : projet.pieces.length;
    let html = '';
    if (D.estAnnulation(txt)) {
      resultat = { annuler: true, lignes: [] }; apercu = null;
      html = pile.length
        ? '<div class="ligne ok">↶ Revenir avant la dernière dictée validée</div>'
        : '<div class="ligne ko">Rien à annuler.</div>';
    } else if (!txt.trim()) {
      resultat = null; apercu = null;
    } else {
      resultat = D.interpreter(txt, projet);
      apercu = resultat.nbOk && $('#onglet-dictee').classList.contains('actif') ? resultat.projet : null;
      apercuDictee = true;
      html = resultat.lignes.map(l =>
        '<div class="ligne ' + (l.ok ? 'ok' : 'ko') + '">' +
        '<span class="dit">« ' + echapper(l.texte) + ' »</span>' +
        (l.ok ? '✔ ' : '✘ ') + echapper(l.resume) +
        (l.note ? '<span class="note">⚠ ' + echapper(l.note) + '</span>' : '') + '</div>').join('');
    }
    $('#compris').innerHTML = html;
    majBoutonsDictee();
    const apres = apercu ? apercu.pieces.length : projet.pieces.length;
    rafraichir({ ajuster: apres !== avant });
  }

  let minuteurAnalyse = null;
  zone.addEventListener('input', () => { clearTimeout(minuteurAnalyse); minuteurAnalyse = setTimeout(analyserDictee, 250); });
  zone.addEventListener('keydown', ev => {
    if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); if (!$('#btnValider').disabled) validerDictee(); }
  });

  function validerDictee() {
    clearTimeout(minuteurAnalyse);
    analyserDictee();                     // au cas où le texte vient d'être modifié
    if (!resultat) return;
    if (resultat.annuler) { zone.value = ''; annulerDerniereDictee(); return; }
    if (!resultat.nbOk) return;
    memoriser();
    const nbKo = resultat.lignes.length - resultat.nbOk;
    projet = resultat.projet;
    // les phrases non comprises restent dans la zone de texte, pour les corriger
    zone.value = resultat.lignes.filter(l => !l.ok).map(l => l.texte).join('. ');
    apercu = null; resultat = null;
    remplirProjet(); rendrePieces(); rendreOuvertures();
    analyserDictee();
    rafraichir({ ajuster: true });
    message('Ajouté au plan' + (nbKo ? ' — ' + nbKo + ' phrase(s) à corriger' : ''));
    etat(nbKo ? 'Corrigez la phrase restante, ou effacez-la.' : 'C’est noté. Appuyez sur « Parler » pour la suite.');
  }

  function annulerDerniereDictee() {
    if (!pile.length) { message('Rien à annuler'); return; }
    projet = M.normaliser(JSON.parse(pile.pop()));
    selection = null;
    remplirProjet(); rendrePieces(); rendreOuvertures();
    analyserDictee();
    rafraichir({ ajuster: true });
    message('Dernière modification annulée');
  }

  $('#btnValider').addEventListener('click', validerDictee);
  $('#btnCorriger').addEventListener('click', () => {
    zone.focus();
    const ko = resultat && resultat.lignes ? resultat.lignes.find(l => !l.ok) : null;
    const debut = ko ? zone.value.indexOf(ko.texte) : -1;
    if (debut >= 0) zone.setSelectionRange(debut, debut + ko.texte.length);   // la phrase non comprise est sélectionnée
    else zone.setSelectionRange(zone.value.length, zone.value.length);
    etat('Corrigez le texte au clavier, ou appuyez sur « Parler » pour ajouter une phrase.');
  });
  $('#btnEffacer').addEventListener('click', () => { zone.value = ''; analyserDictee(); etat('Texte effacé.'); });
  $('#btnAnnulerDictee').addEventListener('click', annulerDerniereDictee);
  $('#btnAnnuler').addEventListener('click', annulerDerniereDictee);

  // Reconnaissance de la voix : celle intégrée au navigateur (Chrome, Edge, Safari) — gratuite.
  const Reco = window.SpeechRecognition || window.webkitSpeechRecognition;
  let reco = null, ecoute = false, langue = 'fr-BE', erreurReco = false;

  function joindre(a, b) {
    a = a.trim(); b = b.trim();
    if (!a) return b;
    if (!b) return a;
    return a.replace(/[.\s]*$/, '') + '. ' + b;
  }

  function finEcoute() {
    ecoute = false;
    btnMicro.classList.remove('ecoute');
    btnMicro.textContent = '🎤 Parler';
  }

  function ecouter() {
    if (!Reco) {
      etat('La dictée vocale n’est pas disponible dans ce navigateur. Utilisez Chrome ou Edge — ' +
        'ou tapez la phrase (sur iPhone : touche micro du clavier).', true);
      zone.focus();
      return;
    }
    if (ecoute && reco) { reco.stop(); return; }
    const texteAvant = zone.value;
    erreurReco = false;
    let demarre = false;
    reco = new Reco();
    reco.lang = langue;
    reco.interimResults = true;
    reco.continuous = false;
    reco.maxAlternatives = 1;
    reco.onstart = () => {
      demarre = true; ecoute = true;
      btnMicro.classList.add('ecoute');
      btnMicro.textContent = '■ Arrêter';
      etat('Je vous écoute… (parlez, puis attendez une seconde)');
    };
    reco.onresult = ev => {
      let fin = '', prov = '';
      for (let i = 0; i < ev.results.length; i++) {
        const r = ev.results[i];
        if (r.isFinal) fin += r[0].transcript; else prov += r[0].transcript;
      }
      zone.value = joindre(texteAvant, fin + prov);
      if (prov) etat('… ' + prov);
      else analyserDictee();
    };
    reco.onerror = ev => {
      erreurReco = true;
      const err = ev.error;
      if (err === 'language-not-supported' && langue !== 'fr-FR') { langue = 'fr-FR'; finEcoute(); ecouter(); return; }
      const msgs = {
        'not-allowed': 'Le micro est bloqué. Cliquez sur l’icône du micro ou du cadenas dans la barre d’adresse et autorisez-le.',
        'service-not-allowed': 'Le navigateur refuse la dictée ici. Essayez avec Chrome ou Edge, ou tapez la phrase.',
        'no-speech': 'Je n’ai rien entendu. Appuyez sur « Parler » et réessayez.',
        'audio-capture': 'Aucun micro trouvé. Vérifiez qu’un micro est branché.',
        'network': 'La reconnaissance de la voix a besoin d’internet. Vous pouvez taper la phrase en attendant.'
      };
      if (err !== 'aborted') etat(msgs[err] || 'Problème de dictée (' + err + '). Réessayez ou tapez la phrase.', true);
    };
    reco.onend = () => {
      finEcoute();
      analyserDictee();
      if (!erreurReco) {
        etat(zone.value.trim()
          ? 'Vérifiez ce que j’ai compris (et l’aperçu en pointillés), puis « Valider » ou « Corriger ».'
          : 'Je n’ai rien entendu. Appuyez sur « Parler » et réessayez.', !zone.value.trim());
      }
    };
    try {
      reco.start();
      etat('Démarrage du micro… (le navigateur peut demander l’autorisation)');
      const celle = reco;
      setTimeout(() => {
        if (celle === reco && !demarre && !erreurReco) {
          etat('Le micro ne répond pas. Autorisez-le (icône dans la barre d’adresse) puis réessayez, ou tapez la phrase.', true);
        }
      }, 6000);
    }
    catch (e) { finEcoute(); etat('Impossible de démarrer le micro. Réessayez.', true); }
  }

  btnMicro.addEventListener('click', ecouter);
  $('#btnDicter').addEventListener('click', () => { ouvrirOnglet('dictee'); if (!ecoute) ecouter(); });
  if (!Reco) etat('Ce navigateur ne permet pas la dictée vocale : tapez les phrases ici (sur iPhone, touche micro du clavier), ou utilisez Chrome / Edge.');

  /* ---------- zoom et déplacement du plan (souris, doigt) ---------- */
  const svg = $('#plan');
  function versPlan(clientX, clientY) {
    const r = svg.getBoundingClientRect();
    return { x: vb.x + (clientX - r.left) / r.width * vb.w, y: vb.y + (clientY - r.top) / r.height * vb.h };
  }
  function zoomer(facteur, cx, cy) {
    const r = svg.getBoundingClientRect();
    if (cx === undefined) { cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
    const p = versPlan(cx, cy);
    vb = { x: p.x - (p.x - vb.x) * facteur, y: p.y - (p.y - vb.y) * facteur, w: vb.w * facteur, h: vb.h * facteur };
    svg.setAttribute('viewBox', [vb.x, vb.y, vb.w, vb.h].join(' '));
  }
  svg.addEventListener('wheel', ev => {
    ev.preventDefault();
    zoomer(ev.deltaY > 0 ? 1.15 : 1 / 1.15, ev.clientX, ev.clientY);
  }, { passive: false });

  /* ---------- croquis : tracer, déplacer, étirer une pièce ---------- */
  const C = MLP.croquis;
  let modeCroquis = false;
  let geste = null;          // { type: 'tracer' | 'deplacer' | 'etirer', depart, id, rect0, bord, rect }

  const pointPlan = ev => { const p = versPlan(ev.clientX, ev.clientY); return { x: p.x, y: -p.y }; };
  function tolerance() {    // 12 pixels à l'écran, en mètres
    const r = svg.getBoundingClientRect();
    return r.width > 0 ? 12 * vb.w / r.width : 0.15;
  }

  function basculerCroquis(actif) {
    modeCroquis = actif;
    $('#btnCroquis').classList.toggle('actif', actif);
    svg.classList.toggle('croquis', actif);
    $('#aideCroquis').classList.toggle('visible', actif);
    if (!actif) svg.style.cursor = '';
    if (actif && apercu) { apercu = null; rafraichir(); }
  }
  $('#btnCroquis').addEventListener('click', () => basculerCroquis(!modeCroquis));

  function commencerGeste(pt) {
    const tol = tolerance();
    const pos = M.placer(projet).filter(p => p.L > 0 && p.W > 0);
    const sel = selection && pos.find(p => p.id === selection);
    if (sel) {
      const bord = C.poignee(sel, pt, tol);
      if (bord) return { type: 'etirer', id: sel.id, rect0: sel, bord: bord, depart: pt };
    }
    const dessous = C.pieceSous(pos, pt);
    if (dessous) return { type: 'deplacer', id: dessous.id, rect0: dessous, depart: pt };
    return { type: 'tracer', depart: pt };
  }

  let imageDemandee = false;
  function suivreGeste(pt) {
    const tol = tolerance();
    let rect = null;
    if (geste.type === 'tracer') rect = C.rectangle(geste.depart, pt, projet, tol);
    else if (geste.type === 'deplacer') rect = C.deplacer(geste.rect0, pt.x - geste.depart.x, pt.y - geste.depart.y, projet, geste.id, tol);
    else rect = C.etirer(geste.rect0, geste.bord, pt, projet, geste.id, tol);
    geste.rect = rect;
    if (rect) {
      const copie = JSON.parse(JSON.stringify(projet));
      if (geste.type === 'tracer') { const pc = C.nouvelle(copie, rect, 'Nouvelle pièce'); selection = pc.id; }
      else { C.appliquer(copie, geste.id, rect); selection = geste.id; }
      apercu = copie;
    } else apercu = null;
    apercuDictee = false;
    if (!imageDemandee) {
      imageDemandee = true;
      requestAnimationFrame(() => {
        imageDemandee = false;
        if (!geste) return;
        rafraichir();
        const r = geste.rect;
        $('#infoSurface').textContent = r
          ? fmt(r.L) + ' × ' + fmt(r.W) + ' m = ' + fmt(r.L * r.W) + ' m²'
          : 'Tracez un rectangle (30 cm minimum)';
      });
    }
  }

  function terminerGeste() {
    const g = geste; geste = null;
    apercu = null;
    if (!g || !g.rect) { rafraichir(); return; }
    if (g.type === 'tracer') {
      const nom = prompt('Nom de la nouvelle pièce (' + fmt(g.rect.L) + ' × ' + fmt(g.rect.W) + ' m) :', 'Pièce ' + (projet.pieces.length + 1));
      if (nom === null) { selection = null; rafraichir(); return; }
      memoriser();
      const pc = C.nouvelle(projet, g.rect, nom.trim() || 'Pièce ' + (projet.pieces.length + 1));
      selection = pc.id;
      message('Pièce « ' + pc.nom + ' » ajoutée');
    } else {
      memoriser();
      const pc = C.appliquer(projet, g.id, g.rect);
      message('« ' + pc.nom + ' » : ' + fmt(g.rect.L) + ' × ' + fmt(g.rect.W) + ' m');
    }
    rendrePieces(); rendreOuvertures(); rafraichir();
    if ($('#onglet-dictee').classList.contains('actif')) analyserDictee();
  }

  function abandonnerGeste() {
    if (!geste) return;
    geste = null; apercu = null; rafraichir();
  }

  // curseur qui montre ce qu'on peut faire (souris)
  function curseurCroquis(pt) {
    const pos = M.placer(projet).filter(p => p.L > 0 && p.W > 0);
    const sel = selection && pos.find(p => p.id === selection);
    const bord = sel ? C.poignee(sel, pt, tolerance()) : null;
    svg.style.cursor = bord ? (bord === 'est' || bord === 'ouest' ? 'ew-resize' : 'ns-resize')
      : (C.pieceSous(pos, pt) ? 'move' : 'crosshair');
  }

  const pointeurs = new Map();
  let glisse = null;
  svg.addEventListener('pointerdown', ev => {
    svg.setPointerCapture(ev.pointerId);
    pointeurs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pointeurs.size === 1) {
      glisse = { x: ev.clientX, y: ev.clientY, bouge: false, cible: ev.target, ecart: null };
      if (modeCroquis) geste = commencerGeste(pointPlan(ev));
    } else {
      abandonnerGeste();      // deux doigts : on déplace / zoome la vue
    }
  });
  svg.addEventListener('pointermove', ev => {
    if (!pointeurs.has(ev.pointerId) || !glisse) {
      if (modeCroquis && ev.pointerType === 'mouse') curseurCroquis(pointPlan(ev));
      return;
    }
    const avant = pointeurs.get(ev.pointerId);
    pointeurs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (pointeurs.size === 2) {
      // pincer pour zoomer
      const [a, b] = Array.from(pointeurs.values());
      const ecart = Math.hypot(a.x - b.x, a.y - b.y);
      if (glisse.ecart) zoomer(glisse.ecart / ecart, (a.x + b.x) / 2, (a.y + b.y) / 2);
      glisse.ecart = ecart; glisse.bouge = true;
      return;
    }
    if (Math.hypot(ev.clientX - glisse.x, ev.clientY - glisse.y) > 4) glisse.bouge = true;
    if (geste) { if (glisse.bouge) suivreGeste(pointPlan(ev)); return; }
    if (glisse.bouge) {
      svg.classList.add('glisse');
      const r = svg.getBoundingClientRect();
      vb.x -= (ev.clientX - avant.x) / r.width * vb.w;
      vb.y -= (ev.clientY - avant.y) / r.height * vb.h;
      svg.setAttribute('viewBox', [vb.x, vb.y, vb.w, vb.h].join(' '));
    }
  });
  function finPointeur(ev) {
    pointeurs.delete(ev.pointerId);
    svg.classList.remove('glisse');
    if (geste && pointeurs.size === 0) {
      if (glisse && glisse.bouge && ev.type === 'pointerup') { terminerGeste(); glisse = null; return; }
      geste = null; apercu = null;
    }
    if (glisse && !glisse.bouge && pointeurs.size === 0) {
      const id = glisse.cible && glisse.cible.dataset && glisse.cible.dataset.piece;
      selection = id || null;
      rafraichir();
      if (id) {
        const tr = document.querySelector('#corpsPieces tr[data-id="' + id + '"]');
        if (tr) tr.scrollIntoView({ block: 'nearest' });
      }
    }
    if (pointeurs.size === 0) glisse = null;
  }
  svg.addEventListener('pointerup', finPointeur);
  svg.addEventListener('pointercancel', finPointeur);

  $('#btnAjuster').addEventListener('click', () => vue === '3d' ? MLP.vue3d.recadrer() : ajusterVue());
  $('#btnZoomPlus').addEventListener('click', () => vue === '3d' ? MLP.vue3d.zoomer(1 / 1.3) : zoomer(1 / 1.3));
  $('#btnZoomMoins').addEventListener('click', () => vue === '3d' ? MLP.vue3d.zoomer(1.3) : zoomer(1.3));

  /* ---------- vue 2D / 3D ---------- */
  function basculerVue(v) {
    if (v === '3d' && !MLP.vue3d.disponible()) {
      message('La 3D n’est pas disponible dans ce navigateur (WebGL désactivé). Essayez Chrome ou Edge.');
      return;
    }
    vue = v;
    $('#btnVue2d').classList.toggle('actif', v === '2d');
    $('#btnVue3d').classList.toggle('actif', v === '3d');
    svg.classList.toggle('cache', v === '3d');
    $('#vue3d').classList.toggle('cache', v !== '3d');
    if (v === '3d') {
      basculerCroquis(false);
      $('#btnCroquis').disabled = true;
      MLP.vue3d.ouvrir($('#vue3d'));
      rafraichir();
    } else {
      $('#btnCroquis').disabled = false;
      appliquerCadre();
    }
  }
  $('#btnVue2d').addEventListener('click', () => basculerVue('2d'));
  $('#btnVue3d').addEventListener('click', () => basculerVue('3d'));
  window.addEventListener('resize', () => { if (vb) appliquerCadre(); });

  /* ---------- boutons du haut ---------- */
  function chargerProjet(p, msg) {
    projet = p; selection = null; apercu = null;
    if (typeof pile !== 'undefined') { pile.length = 0; resultat = null; $('#compris').innerHTML = ''; majBoutonsDictee(); }
    remplirProjet(); rendrePieces(); rendreOuvertures();
    rafraichir({ ajuster: true });
    if (msg) message(msg);
  }

  $('#btnNouveau').addEventListener('click', () => {
    if (!confirm('Commencer un nouveau projet vide ?\nPensez à enregistrer le projet actuel avant (bouton Enregistrer).')) return;
    chargerProjet(M.projetVide(), 'Nouveau projet');
  });
  $('#btnExemple').addEventListener('click', () => {
    if (projet.pieces.length && !confirm('Remplacer le projet actuel par l’exemple ?\nPensez à enregistrer le projet actuel avant.')) return;
    chargerProjet(M.exemple(), 'Exemple chargé');
  });
  $('#btnEnregistrer').addEventListener('click', () => {
    telecharger(nomFichier(projet.info.nom) + '.json', JSON.stringify(projet, null, 2), 'application/json');
    message('Projet enregistré dans vos Téléchargements');
  });
  $('#btnOuvrir').addEventListener('click', () => $('#fichierOuvrir').click());
  $('#fichierOuvrir').addEventListener('change', ev => {
    const fichier = ev.target.files[0];
    if (!fichier) return;
    const lecteur = new FileReader();
    lecteur.onload = () => {
      try {
        const obj = JSON.parse(lecteur.result);
        if (!obj || !Array.isArray(obj.pieces)) throw new Error('format');
        chargerProjet(M.normaliser(obj), 'Projet ouvert : ' + (obj.info && obj.info.nom || fichier.name));
      } catch (e) {
        alert('Ce fichier n’est pas un projet ML Plans valide.');
      }
      ev.target.value = '';
    };
    lecteur.readAsText(fichier);
  });
  $('#btnDxf').addEventListener('click', () => {
    const d = MLP.dessin.generer(projet);   // jamais l'aperçu non validé
    if (!d.pieces.length) { message('Le plan est vide.'); return; }
    telecharger(nomFichier(projet.info.nom) + '.dxf', MLP.dxf.depuisDessin(d), 'application/dxf');
    message('Fichier DXF créé dans vos Téléchargements');
  });

  /* ---------- exports 3D (SketchUp) ---------- */
  function dessinValide() {
    const d = MLP.dessin.generer(projet);    // jamais l'aperçu non validé
    if (!d.pieces.length) { message('Le plan est vide.'); return null; }
    return d;
  }
  $('#btnDae').addEventListener('click', () => {
    const d = dessinValide(); if (!d) return;
    telecharger(nomFichier(projet.info.nom) + '.dae', MLP.export3d.dae(d, projet.info), 'model/vnd.collada+xml');
    message('Maquette .dae créée dans vos Téléchargements (SketchUp : Fichier → Importer)');
  });
  $('#btnObj').addEventListener('click', () => {
    const d = dessinValide(); if (!d) return;
    const base = nomFichier(projet.info.nom);
    telecharger(base + '.obj', MLP.export3d.obj(d, base + '.mtl'), 'text/plain');
    setTimeout(() => telecharger(base + '.mtl', MLP.export3d.mtl(), 'text/plain'), 400);
    message('Fichiers .obj et .mtl créés dans vos Téléchargements (gardez-les ensemble)');
  });

  /* ---------- appli installée (téléphone) : fonctionnement hors ligne ---------- */
  // seulement quand l'appli est en ligne (http/https) : pas avec un double-clic sur index.html
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }

  /* ---------- menu du haut sur GSM ---------- */
  $('#btnMenu').addEventListener('click', ev => {
    ev.stopPropagation();
    const ouvert = $('.actions').classList.toggle('ouvert');
    $('#btnMenu').setAttribute('aria-expanded', ouvert);
  });
  document.addEventListener('click', ev => {
    // un choix dans le menu, ou un toucher ailleurs, referme le menu
    if (ev.target.id !== 'btnMenu') $('.actions').classList.remove('ouvert');
  });

  /* ---------- démarrage ---------- */
  chargerProjet(chargerAuto() || M.exemple());
})();
