/* ML Plans — vue 3D à l'écran (bibliothèque three.js, copiée dans lib/three-ml.js).
   Un doigt / clic gauche : tourner autour. Deux doigts / molette : zoomer. Clic droit / deux doigts : glisser.
   Repère three.js : Y vers le haut. Le plan (X est, Y nord, Z haut) devient (X, Z, −Y). */
(function (G) {
  'use strict';
  const MLP = G.MLP = G.MLP || {};
  const T = G.THREE;

  const COULEURS = {
    mur: 0xece8df, allege: 0xece8df, linteau: 0xece8df,
    coupe: 0x4a4844,            // dessus des murs (comme les murs pleins du plan)
    vitre: 0x8fbad8,
    sols: [0xdcc7a3, 0xd2c2a8, 0xe2d2b6, 0xcdb893, 0xd9cbb3]
  };

  let scene, camera, rendu, controles, groupe, soleil, conteneur, observe;
  let dejaCadre = false;
  let pret = false;
  const materiaux = {};

  function disponible() {
    if (!T) return false;
    try {
      const c = document.createElement('canvas');
      return !!(c.getContext('webgl2') || c.getContext('webgl'));
    } catch (e) { return false; }
  }

  function initialiser(el) {
    conteneur = el;
    scene = new T.Scene();
    scene.background = new T.Color(0xf4f2ee);
    camera = new T.PerspectiveCamera(40, 1, 0.05, 500);
    camera.position.set(8, 10, 12);

    rendu = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    rendu.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    rendu.outputColorSpace = T.SRGBColorSpace;
    rendu.toneMapping = 7;           // « Neutral » : évite que les sols éclairés virent au blanc
    rendu.shadowMap.enabled = true;
    rendu.shadowMap.type = T.PCFSoftShadowMap;
    el.appendChild(rendu.domElement);

    scene.add(new T.HemisphereLight(0xffffff, 0xb5ab9c, 1.0));
    soleil = new T.DirectionalLight(0xffffff, 1.3);
    soleil.castShadow = true;
    soleil.shadow.mapSize.set(2048, 2048);
    soleil.shadow.bias = -0.0005;
    scene.add(soleil);
    scene.add(soleil.target);

    controles = new T.OrbitControls(camera, rendu.domElement);
    controles.maxPolarAngle = Math.PI * 0.495;     // ne pas passer sous le sol
    controles.minDistance = 1;
    controles.maxDistance = 120;
    controles.addEventListener('change', dessiner);

    groupe = new T.Group();
    scene.add(groupe);

    const mat = c => new T.MeshStandardMaterial({ color: c, roughness: 0.9, metalness: 0 });
    materiaux.mur = mat(COULEURS.mur);
    materiaux.coupe = mat(COULEURS.coupe);
    materiaux.vitre = new T.MeshStandardMaterial({ color: COULEURS.vitre, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.35, depthWrite: false });
    materiaux.sols = COULEURS.sols.map(mat);
    // faces d'une boîte : +x, −x, +y (dessus), −y (dessous), +z, −z
    materiaux.murFaces = [materiaux.mur, materiaux.mur, materiaux.coupe, materiaux.mur, materiaux.mur, materiaux.mur];

    observe = new ResizeObserver(taille);
    observe.observe(el);
    pret = true;
  }

  function taille() {
    if (!pret || !conteneur.clientWidth || !conteneur.clientHeight) return;
    rendu.setSize(conteneur.clientWidth, conteneur.clientHeight);
    camera.aspect = conteneur.clientWidth / conteneur.clientHeight;
    camera.updateProjectionMatrix();
    dessiner();
  }

  function dessiner() { if (pret) rendu.render(scene, camera); }

  function vider() {
    while (groupe.children.length) {
      const o = groupe.children.pop();
      if (o.geometry) o.geometry.dispose();
      if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); }   // les autres matériaux sont partagés
    }
  }

  /** Étiquette (nom de la pièce), au-dessus des murs, qui fait toujours face à l'écran. */
  function etiquette(texte, x, y, z) {
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    const h = 48;
    ctx.font = '600 ' + h + 'px "Segoe UI", Arial, sans-serif';
    const w = Math.ceil(ctx.measureText(texte).width) + 24;
    c.width = w; c.height = h + 20;
    ctx.font = '600 ' + h + 'px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillRect(0, 0, w, h + 20);
    ctx.fillStyle = '#1d1d1b'; ctx.textBaseline = 'middle';
    ctx.fillText(texte, 12, (h + 20) / 2);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    const s = new T.Sprite(new T.SpriteMaterial({ map: tex, depthTest: false }));
    const hauteur = 0.5;
    s.scale.set(hauteur * w / (h + 20), hauteur, 1);
    s.position.set(x, z, -y);
    s.renderOrder = 10;
    groupe.add(s);
  }

  /** Reconstruit la maquette à partir du dessin 2D. */
  function maj(dessin) {
    if (!pret) return;
    vider();
    const m = MLP.maquette.construire(dessin);
    let iSol = 0;
    m.blocs.forEach(b => {
      const dx = b.x1 - b.x0, dy = b.y1 - b.y0, dz = b.z1 - b.z0;
      const geo = new T.BoxGeometry(dx, dz, dy);
      let mat;
      if (b.type === 'vitre') mat = materiaux.vitre;
      else if (b.type === 'sol') mat = materiaux.sols[iSol++ % materiaux.sols.length];
      else if (b.type === 'allege') mat = materiaux.murFaces;          // le dessus de l'allège = appui de fenêtre, foncé aussi
      else mat = b.z1 >= m.hsp - 1e-6 ? materiaux.murFaces : materiaux.mur;
      const mesh = new T.Mesh(geo, mat);
      mesh.position.set((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, -(b.y0 + b.y1) / 2);
      mesh.castShadow = b.type !== 'sol' && b.type !== 'vitre';
      mesh.receiveShadow = b.type !== 'vitre';
      groupe.add(mesh);
    });
    dessin.pieces.forEach(p => { if (p.nom) etiquette(p.nom, p.x + p.L / 2, p.y + p.W / 2, m.hsp + 0.35); });

    // soleil placé au sud-est, au-dessus de la maquette, ombres à la bonne taille
    const boite = new T.Box3().setFromObject(groupe);
    if (!boite.isEmpty()) {
      const c = boite.getCenter(new T.Vector3()), t = boite.getSize(new T.Vector3());
      const r = Math.max(t.x, t.z, 4);
      soleil.position.set(c.x + r * 0.6, r * 1.4, c.z + r * 0.9);
      soleil.target.position.copy(c);
      const cam = soleil.shadow.camera;
      cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r; cam.near = 0.1; cam.far = r * 4;
      cam.updateProjectionMatrix();
    }
    if (!dejaCadre) recadrer();
    dessiner();
    return m;
  }

  /** Vue d'ensemble, depuis le sud-est, en hauteur. */
  function recadrer() {
    if (!pret) return;
    const boite = new T.Box3().setFromObject(groupe);
    const c = boite.isEmpty() ? new T.Vector3(0, 0, 0) : boite.getCenter(new T.Vector3());
    const t = boite.isEmpty() ? new T.Vector3(8, 3, 8) : boite.getSize(new T.Vector3());
    const r = Math.max(t.x, t.z, 3);
    c.y = 0.5;
    controles.target.copy(c);
    camera.position.set(c.x + r * 0.55, r * 0.95, c.z + r * 0.95);
    camera.updateProjectionMatrix();
    controles.update();
    dejaCadre = !boite.isEmpty();
    dessiner();
  }

  /** Zoom par les boutons + / − (facteur < 1 = rapprocher). */
  function zoomer(f) {
    if (!pret) return;
    const v = camera.position.clone().sub(controles.target).multiplyScalar(f);
    camera.position.copy(controles.target).add(v);
    controles.update();
    dessiner();
  }

  /** Affiche la vue 3D dans l'élément donné (le crée au premier appel). */
  function ouvrir(el) {
    if (!pret) initialiser(el);
    taille();
  }

  /** Image de la vue (PNG) — servira pour le PDF. */
  function image() { dessiner(); return pret ? rendu.domElement.toDataURL('image/png') : null; }

  MLP.vue3d = { disponible, ouvrir, maj, recadrer, zoomer, image };
})(typeof window !== 'undefined' ? window : globalThis);
