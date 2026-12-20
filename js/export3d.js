/* ML Plans — exports 3D pour SketchUp et les autres logiciels : COLLADA (.dae) et OBJ (+ .mtl).
   Vraie échelle, en mètres. Le .dae garde l'axe Z vers le haut (comme SketchUp) ;
   le .obj suit l'usage du format : Y vers le haut (SketchUp : cocher « Y vers le haut » à l'import). */
(function (G) {
  'use strict';
  const MLP = G.MLP = G.MLP || {};
  const Q = MLP.maquette;

  const MATIERES = {
    mur: { nom: 'Mur', couleur: [0.93, 0.91, 0.87], opacite: 1 },
    vitre: { nom: 'Vitre', couleur: [0.56, 0.73, 0.85], opacite: 0.35 },
    sol: { nom: 'Sol', couleur: [0.86, 0.78, 0.64], opacite: 1 }
  };

  const nb = v => { const s = (Math.round(v * 10000) / 10000).toString(); return s === '-0' ? '0' : s; };
  const xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  /** Identifiant sûr (lettres, chiffres, tiret bas) : « Salle de bain » → « Salle_de_bain ». */
  const ident = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'objet';

  /** Regroupe les faces par groupe (Murs, Vitres, Sol Séjour…) et partage les sommets identiques. */
  function regrouper(faces) {
    const groupes = [];
    const parNom = {};
    faces.forEach(f => {
      let g = parNom[f.groupe];
      if (!g) { g = parNom[f.groupe] = { nom: f.groupe, matiere: f.matiere, sommets: [], index: {}, quads: [] }; groupes.push(g); }
      g.quads.push(f.pts.map(p => {
        const k = nb(p.x) + ',' + nb(p.y) + ',' + nb(p.z);
        if (!(k in g.index)) { g.index[k] = g.sommets.length; g.sommets.push(p); }
        return g.index[k];
      }));
    });
    // identifiants uniques
    const vus = {};
    groupes.forEach(g => { let id = ident(g.nom), n = 2; while (vus[id]) id = ident(g.nom) + '_' + n++; vus[id] = true; g.id = id; });
    return groupes;
  }

  /* ---------------- OBJ ---------------- */

  function obj(dessin, nomMtl) {
    const { faces } = Q.faces(dessin);
    const groupes = regrouper(faces);
    const L = ['# ML Plans — ML Design & Construct', '# Unités : mètres. Axe Y vers le haut.', 'mtllib ' + nomMtl];
    let decalage = 0;
    groupes.forEach(g => {
      L.push('', 'o ' + g.id, 'usemtl ' + g.matiere);
      g.sommets.forEach(p => L.push('v ' + nb(p.x) + ' ' + nb(p.z) + ' ' + nb(-p.y)));   // Z haut → Y haut
      g.quads.forEach(q => L.push('f ' + q.map(i => i + 1 + decalage).join(' ')));
      decalage += g.sommets.length;
    });
    return L.join('\n') + '\n';
  }

  function mtl() {
    const L = ['# ML Plans — matières'];
    Object.keys(MATIERES).forEach(k => {
      const m = MATIERES[k];
      L.push('', 'newmtl ' + k, 'Kd ' + m.couleur.map(nb).join(' '), 'Ka 0 0 0', 'Ks 0 0 0', 'd ' + nb(m.opacite), 'illum 1');
    });
    return L.join('\n') + '\n';
  }

  /* ---------------- COLLADA (.dae) ---------------- */

  function dae(dessin, info) {
    const { faces } = Q.faces(dessin);
    const groupes = regrouper(faces);
    const date = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const L = [];
    L.push('<?xml version="1.0" encoding="utf-8"?>');
    L.push('<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">');
    L.push('  <asset>');
    L.push('    <contributor><author>' + xml((info && info.dessinePar) || 'ML Plans') + '</author><authoring_tool>ML Plans</authoring_tool></contributor>');
    L.push('    <created>' + date + '</created><modified>' + date + '</modified>');
    L.push('    <unit name="meter" meter="1"/>');
    L.push('    <up_axis>Z_UP</up_axis>');
    L.push('  </asset>');

    const utilisees = Object.keys(MATIERES).filter(k => groupes.some(g => g.matiere === k));
    L.push('  <library_effects>');
    utilisees.forEach(k => {
      const m = MATIERES[k];
      L.push('    <effect id="' + k + '-effet"><profile_COMMON><technique sid="commun"><lambert>');
      L.push('      <diffuse><color>' + m.couleur.map(nb).join(' ') + ' 1</color></diffuse>');
      if (m.opacite < 1) L.push('      <transparent opaque="A_ONE"><color>0 0 0 ' + nb(m.opacite) + '</color></transparent><transparency><float>1</float></transparency>');
      L.push('    </lambert></technique></profile_COMMON></effect>');
    });
    L.push('  </library_effects>');
    L.push('  <library_materials>');
    utilisees.forEach(k => L.push('    <material id="' + k + '" name="' + xml(MATIERES[k].nom) + '"><instance_effect url="#' + k + '-effet"/></material>'));
    L.push('  </library_materials>');

    L.push('  <library_geometries>');
    groupes.forEach(g => {
      const pos = [];
      g.sommets.forEach(p => pos.push(nb(p.x), nb(p.y), nb(p.z)));
      const tri = [];
      g.quads.forEach(([a, b, c, d]) => tri.push(a, b, c, a, c, d));
      L.push('    <geometry id="' + g.id + '-geo" name="' + xml(g.nom) + '"><mesh>');
      L.push('      <source id="' + g.id + '-pos"><float_array id="' + g.id + '-pos-tab" count="' + pos.length + '">' + pos.join(' ') + '</float_array>');
      L.push('        <technique_common><accessor source="#' + g.id + '-pos-tab" count="' + g.sommets.length + '" stride="3">' +
        '<param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>');
      L.push('      <vertices id="' + g.id + '-som"><input semantic="POSITION" source="#' + g.id + '-pos"/></vertices>');
      L.push('      <triangles material="mat" count="' + tri.length / 3 + '"><input semantic="VERTEX" source="#' + g.id + '-som" offset="0"/><p>' + tri.join(' ') + '</p></triangles>');
      L.push('    </mesh></geometry>');
    });
    L.push('  </library_geometries>');

    L.push('  <library_visual_scenes>');
    L.push('    <visual_scene id="scene" name="' + xml((info && info.nom) || 'ML Plans') + '">');
    groupes.forEach(g => {
      L.push('      <node id="' + g.id + '" name="' + xml(g.nom) + '"><instance_geometry url="#' + g.id + '-geo"><bind_material><technique_common>' +
        '<instance_material symbol="mat" target="#' + g.matiere + '"/></technique_common></bind_material></instance_geometry></node>');
    });
    L.push('    </visual_scene>');
    L.push('  </library_visual_scenes>');
    L.push('  <scene><instance_visual_scene url="#scene"/></scene>');
    L.push('</COLLADA>');
    return L.join('\n') + '\n';
  }

  MLP.export3d = { obj, mtl, dae, MATIERES, ident };
})(typeof window !== 'undefined' ? window : globalThis);
