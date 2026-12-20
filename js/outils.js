/* ML Plans — petits outils communs (nombres, formats, téléchargement) */
(function (G) {
  'use strict';
  const MLP = G.MLP = G.MLP || {};

  /** Lit un nombre écrit à la belge : "3,5" ou "3.5" ou 3.5. Renvoie `defaut` si illisible. */
  function nombre(v, defaut) {
    if (v === null || v === undefined || v === '') return defaut;
    if (typeof v === 'number') return isFinite(v) ? v : defaut;
    const s = String(v).trim().replace(/\s/g, '').replace(',', '.');
    if (s === '') return defaut;
    const n = parseFloat(s);
    return isFinite(n) ? n : defaut;
  }

  /** Comme nombre(), mais une valeur plus grande que `seuil` est lue en centimètres (ex. 90 → 0,90 m). */
  function metres(v, seuil, defaut) {
    const n = nombre(v, null);
    if (n === null) return defaut;
    return Math.abs(n) > seuil ? n / 100 : n;
  }

  /** Arrondi au millimètre (évite les 5,1000000001). */
  function r3(v) { return Math.round(v * 1000) / 1000; }

  /** Format français : 5 → "5,00". */
  function fmt(v, dec) {
    if (dec === undefined) dec = 2;
    return Number(v).toFixed(dec).replace('.', ',');
  }

  function nouvelId(prefixe) {
    return prefixe + Date.now().toString(36).slice(-4) + Math.random().toString(36).slice(2, 6);
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function echapper(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /** Nom de fichier propre à partir du nom du projet. */
  function nomFichier(s) {
    const base = String(s || 'projet').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
    return base || 'projet';
  }

  /** Fait télécharger un fichier par le navigateur. */
  function telecharger(nom, contenu, type) {
    const blob = contenu instanceof Blob ? contenu : new Blob([contenu], { type: type || 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = nom;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  MLP.outils = { nombre, metres, r3, fmt, nouvelId, clamp, echapper, nomFichier, telecharger };
})(typeof window !== 'undefined' ? window : globalThis);
