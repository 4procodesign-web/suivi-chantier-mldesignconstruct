/* ERP ML — lien commun à tous les outils : chantier choisi, connexion, dossier partagé.
   Source unique : ce fichier. « python3 maj-dossier.py » le recopie dans chaque outil,
   pour que chacun fonctionne aussi hors ligne.
   Les outils sont à la même adresse : ils partagent la mémoire du navigateur et la connexion du suivi (clé sb_sess). */
const MLD = (() => {
  "use strict";
  const SB = "https://qvsvowfuuqmocuefoxim.supabase.co", CLE_PUBLIQUE = "sb_publishable_J0Tg4uCWohRJfMPwqHCwVA_7g-g9DYM";
  const URL_SUIVI = "https://4procodesign-web.github.io/suivi-chantier-mldesignconstruct/Suivi-de-chantier-appli/";
  const DOCS = ["metres", "thermique"];            // un document par chantier et par outil
  const FICHES = ["chantiers", "taches", "devis"]; // fiches du suivi : lues, jamais modifiées ici
  const LS = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem(k) || "null"); return v == null ? d : v; } catch (_) { return d; } },
    set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } }
  };
  const esc = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  /** Texte identique pour deux contenus identiques, quel que soit l'ordre des clés. */
  const stable = v => JSON.stringify(v, (_, x) => x && typeof x === "object" && !Array.isArray(x)
    ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x);
  const ecouteurs = [];
  const annoncer = quoi => ecouteurs.forEach(f => f(quoi));

  /* ---------- Connexion (la même que le suivi de chantier) ---------- */
  const session = () => LS.get("sb_sess", null);
  const erreur = c => Object.assign(new Error(c), { code: c });
  const entetes = t => ({ apikey: CLE_PUBLIQUE, "Content-Type": "application/json", ...(t ? { Authorization: "Bearer " + t } : {}) });
  function garderSession(j, avant) {
    const u = j.user || {};
    LS.set("sb_sess", { at: j.access_token, rt: j.refresh_token, exp: j.expires_at || Math.floor(Date.now() / 1e3) + (+j.expires_in || 3600),
      uid: u.id || avant && avant.uid, email: u.email || avant && avant.email });
  }
  const verrou = f => navigator.locks ? navigator.locks.request("sb_sess", f) : f();
  async function jeton() {
    const bon = s => s && s.exp - 60 > Date.now() / 1e3;
    if (!session()) throw erreur("auth");
    if (!bon(session())) await verrou(async () => {
      const s = session();                          // un autre onglet l'a peut-être déjà renouvelée
      if (!s) throw erreur("auth");
      if (bon(s)) return;
      let r;
      try { r = await fetch(SB + "/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: entetes(), body: JSON.stringify({ refresh_token: s.rt }) }); }
      catch (_) { throw erreur("net"); }
      if (r.status >= 400 && r.status < 500 && r.status !== 429) {
        const n = session();
        if (n && n.rt !== s.rt) return;
        LS.set("sb_sess", null); throw erreur("auth");
      }
      if (!r.ok) throw erreur("net");
      garderSession(await r.json(), s);
    });
    return session().at;
  }
  async function api(chemin, o = {}) {
    const t = await jeton();
    let r;
    try { r = await fetch(SB + chemin, { ...o, headers: entetes(t) }); } catch (_) { throw erreur("net"); }
    if (!r.ok) throw erreur("net");
    return r.json();
  }
  async function demanderLien(email) {
    let r;
    try { r = await fetch(SB + "/auth/v1/otp?redirect_to=" + encodeURIComponent(URL_SUIVI), { method: "POST", headers: entetes(), body: JSON.stringify({ email, create_user: false }) }); }
    catch (_) { throw new Error("Pas de réseau."); }
    if (r.ok) return;
    throw new Error(r.status === 429 ? "Trop de demandes : attendez quelques minutes avant de redemander un lien." : r.status < 500 ? "Cette adresse n'est pas autorisée." : "Envoi impossible pour le moment. Réessayez dans quelques minutes.");
  }
  async function validerLien(email, saisie) {
    let t = String(saisie || "").trim();
    for (let i = 0; i < 3 && !/[?&]token=/.test(t); i++) try { t = decodeURIComponent(t); } catch (_) { break; }
    const m = t.match(/[?&]token=([^&#\s"'<>]+)/);
    const corps = m ? { token_hash: m[1], type: (t.match(/[?&]type=([a-z_]+)/) || [])[1] || "magiclink" } : { type: "email", email, token: t.replace(/\s/g, "") };
    let r;
    try { r = await fetch(SB + "/auth/v1/verify", { method: "POST", headers: entetes(), body: JSON.stringify(corps) }); } catch (_) { throw new Error("Pas de réseau."); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.access_token) throw new Error(m ? "Lien expiré ou déjà utilisé : demandez-en un nouveau." : "Code incorrect ou expiré.");
    garderSession(j); await sync();
  }

  /* ---------- Fiches du suivi : copie en ligne + mémoire de cet appareil ---------- */
  let locales = {};
  function lireSuivi() {
    return new Promise(fin => {
      let q;
      try { q = indexedDB.open("suivi-chantier"); } catch (_) { return fin(); }
      q.onupgradeneeded = () => q.transaction.abort();  // base absente : ne pas la créer à la place du suivi
      q.onerror = ev => { ev.preventDefault(); fin(); };
      q.onsuccess = () => {
        const b = q.result, noms = FICHES.filter(c => b.objectStoreNames.contains(c));
        if (!noms.length) { b.close(); return fin(); }
        const t = b.transaction(noms, "readonly"), lu = {};
        noms.forEach(c => { const r = t.objectStore(c).getAll(); r.onsuccess = () => { lu[c] = r.result; }; });
        t.oncomplete = () => { locales = lu; b.close(); fin(); };
        t.onerror = t.onabort = () => { b.close(); fin(); };
      };
    });
  }
  function fiches(col) {
    const m = new Map();
    for (const x of LS.get("ml_f_" + col, [])) m.set(x.id, x);
    for (const x of locales[col] || []) { const y = m.get(x.id); if (!y || (x.maj || 0) >= (y.maj || 0)) m.set(x.id, x); }
    return [...m.values()].filter(x => !x.supprime);
  }
  const chantiers = () => fiches("chantiers").sort((a, b) => (a.statut === "Clôturé") - (b.statut === "Clôturé") || String(a.nom).localeCompare(b.nom, "fr"));
  const chantier = () => { const id = LS.get("ml_chantier", ""); return id ? chantiers().find(c => c.id === id) || { id, nom: "Chantier", inconnu: true } : null; };
  const choisi = () => LS.get("ml_chantier", "");
  function choisir(id) { if (id === choisi()) return; LS.set("ml_chantier", id || null); annoncer("chantier"); dessiner(); }

  /* ---------- Documents du dossier ---------- */
  const cleDoc = (col, cid) => `ml_d_${col}_${cid}`;
  const brut = (col, cid) => LS.get(cleDoc(col, cid), null);
  const lire = (col, cid) => { const d = brut(col, cid); return d ? d.contenu : null; };
  /** Enregistre sur l'appareil tout de suite, puis en ligne dès que possible. */
  function ecrire(col, cid, contenu) {
    const d = brut(col, cid);
    if (d ? stable(d.contenu) === stable(contenu) : contenu === null) return true;
    const ok = LS.set(cleDoc(col, cid), { contenu, maj: Math.max(Date.now(), (d ? d.maj : 0) + 1), base: d ? d.base : 0, sale: true });
    planifier(); dessiner();
    return ok;
  }
  const enAttente = () => { const l = []; try { for (let i = 0; i < localStorage.length; i++) { const m = /^ml_d_([a-z]+)_(.+)$/.exec(localStorage.key(i)); if (m && LS.get(m[0], {}).sale) l.push([m[1], m[2]]); } } catch (_) { /* mémoire bloquée */ } return l; };
  const autre = (col, cid) => LS.get(`ml_a_${col}_${cid}`, null);
  /** Échange la version affichée et celle mise de côté lors d'un conflit. */
  function reprendreAutre(col, cid) { const a = autre(col, cid); if (!a) return; const moi = lire(col, cid); LS.set(`ml_a_${col}_${cid}`, { contenu: moi }); ecrire(col, cid, a.contenu); annoncer("document"); }

  /* ---------- Synchronisation ---------- */
  let etat = "", enCours = null, minuterie = null;
  function planifier(ms = 1500) { if (!session()) return; clearTimeout(minuterie); minuterie = setTimeout(sync, ms); }
  function sync() { return enCours || (enCours = faire().finally(() => { enCours = null; dessiner(); })); }
  async function faire() {
    await lireSuivi();
    if (!session()) { etat = ""; annoncer("fiches"); return; }
    etat = "sync"; dessiner();
    let change = false;
    try {
      const lignes = [];
      for (let n = 0; ; n += 500) {
        const l = await api(`/rest/v1/records?select=col,id,data,maj,deleted&col=in.(${[...FICHES, ...DOCS]})&order=col.asc,id.asc&limit=500&offset=${n}`);
        lignes.push(...l); if (l.length < 500) break;
      }
      for (const c of FICHES) LS.set("ml_f_" + c, lignes.filter(x => x.col === c).map(x => x.deleted || !x.data ? { id: x.id, maj: +x.maj, supprime: true } : { ...x.data, maj: +x.maj }));
      const distant = new Map(lignes.filter(x => DOCS.includes(x.col)).map(x => [x.col + "|" + x.id, x]));
      for (const x of distant.values()) {
        const d = brut(x.col, x.id), maj = +x.maj, contenu = x.deleted || !x.data ? null : x.data.contenu ?? null;
        if (d && maj <= (d.base || 0)) continue;                       // rien de neuf en ligne
        if (d && d.sale && stable(d.contenu) !== stable(contenu)) {    // modifié aux deux endroits : la plus récente gagne, l'autre est gardée
          if (d.maj > maj) { LS.set(`ml_a_${x.col}_${x.id}`, { contenu }); LS.set(cleDoc(x.col, x.id), { ...d, base: maj }); change = true; continue; }
          LS.set(`ml_a_${x.col}_${x.id}`, { contenu: d.contenu });
        }
        LS.set(cleDoc(x.col, x.id), { contenu, maj, base: maj, sale: false }); change = true;
      }
      const file = enAttente().filter(([c]) => DOCS.includes(c));
      if (file.length) {
        const envoi = file.map(([col, id]) => ({ col, id, d: brut(col, id) }));
        await api("/rest/v1/rpc/pousser", { method: "POST", body: JSON.stringify({ lignes: envoi.map(({ col, id, d }) => ({ col, id, maj: d.maj, deleted: false, data: { id, cid: id, maj: d.maj, contenu: d.contenu } })) }) });
        for (const { col, id, d } of envoi) { const n = brut(col, id); LS.set(cleDoc(col, id), { ...n, base: d.maj, sale: n.maj !== d.maj }); }
      }
      etat = "ok";
      if (enAttente().length) planifier(300);
    } catch (e) { etat = e.code === "auth" ? "auth" : "attente"; if (!e.code) console.error(e); if (session()) planifier(30000); }
    annoncer("fiches"); if (change) annoncer("document");
  }

  /* ---------- Bandeau commun ---------- */
  let hote = null, accueil = "", proposition = null;
  const TEXTES = { ok: "Synchronisé", sync: "Synchronisation…", attente: "En attente de réseau", auth: "Connexion expirée" };
  const statut = () => !session() ? (etat === "auth" ? TEXTES.auth : "Non connecté") : etat === "ok" && enAttente().length ? TEXTES.sync : TEXTES[etat] || "";
  function barre(el, urlAccueil) {
    hote = el; accueil = urlAccueil; el.className = "mld";
    el.addEventListener("change", ev => { if (ev.target.matches("select")) choisir(ev.target.value); });
    el.addEventListener("click", ev => { const b = ev.target.closest("button"); if (!b) return; if (b.dataset.x === "oui" && proposition) { const f = proposition.f; proposition = null; f(); dessiner(); } });
    dessiner();
  }
  function dessiner() {
    if (!hote) return;
    const c = chantier(), l = chantiers();
    if (c && c.inconnu) l.unshift(c);
    const html = `<div class="mld-l"><a href="${accueil}" aria-label="Accueil de l'ERP">‹ Accueil</a>
      <select aria-label="Chantier">${`<option value="">Sans chantier</option>` + l.map(x => `<option value="${esc(x.id)}"${c && x.id === c.id ? " selected" : ""}>${esc(x.nom)}</option>`).join("")}</select>
      <span class="mld-e" data-e="${!session() ? "non" : etat}" title="${statut()}"><i></i><span>${statut()}</span></span></div>
      ${proposition ? `<div class="mld-p"><span>${esc(proposition.t)}</span><button type="button" data-x="oui">${esc(proposition.b)}</button></div>` : ""}`;
    if (hote.dataset.h === html) return;
    if (document.activeElement && document.activeElement.matches(".mld select")) return; // liste ouverte : on attend
    hote.innerHTML = html; hote.dataset.h = html;
  }
  /** Affiche une proposition dans le bandeau : texte, bouton, action. Sans argument : l'enlève. */
  function proposer(t, b, f) { proposition = t ? { t, b, f } : null; dessiner(); }

  function demarrer() {
    addEventListener("online", () => planifier(200));
    addEventListener("pageshow", ev => { if (ev.persisted) { annoncer("chantier"); planifier(0); } });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") planifier(200); });
    addEventListener("storage", ev => { if (ev.key === "ml_chantier") { annoncer("chantier"); dessiner(); } else if (/^ml_d_/.test(ev.key || "")) { annoncer("document"); dessiner(); } });
    return sync();
  }
  return { LS, esc, session, demanderLien, validerLien, deconnecter() { LS.set("sb_sess", null); etat = ""; annoncer("fiches"); dessiner(); },
    chantiers, chantier, choisi, choisir, fiches, lire, ecrire, autre, reprendreAutre, sync, statut, barre, proposer, demarrer, quand: f => ecouteurs.push(f) };
})();
