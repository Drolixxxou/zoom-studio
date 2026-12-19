/* Zoom Studio — interface */
(() => {
  'use strict';
  // tes whooshs (mes-sons.json, local) d'abord, puis les sons maison (sons.json)
  async function chargerSons() {
    const lire = async (f) => { try { const r = await fetch(f); return r.ok ? await r.json() : null; } catch (_) { return null; } };
    const [perso, maison] = await Promise.all([lire('sons/mes-sons.json'), lire('sons/sons.json')]);
    return {
      categories: { ...(perso?.categories || {}), ...(maison?.categories || {}) },
      sons: [...(perso?.sons || []), ...(maison?.sons || [])],
    };
  }
  const Z = window.ZoomLib;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const BLEU = '#0a47ff', ENCRE = '#0033cc', DOUX = '#8eabff', LIGNE = '#d9e3ff', VOILE = '#f0f4ff';
  const nf = (n, d = 2) => n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const PRE = 0.5; // temps avant le zoom dans l'aperçu (s)

  // ------------------------------------------------------------ état
  const etat = {
    fps: Number(localStorage.getItem('zs.fps')) || 30,
    zoom: null,         // preset en cours (copie modifiable)
    source: null,       // id du preset d'origine
    modifie: false,
    intensite: 1,
    pivot: { x: 0.5, y: 0.5 },
    son: null, decalage: 0,
    joue: false, t: -PRE, dernier: 0,
    serveur: false,
    selCle: -1,
    vue: null,          // bornes figées de l'éditeur pendant un glisser
  };
  let sons = { categories: {}, sons: [] };
  const buffers = new Map(), pics = new Map();
  let audio = null, sourceAudio = null;

  // ------------------------------------------------------------ canevas utilitaires
  function prepare(canvas) {
    const r = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: r.width, h: r.height };
  }

  // ------------------------------------------------------------ scène de démonstration
  const scene = document.createElement('canvas');
  scene.width = 1920; scene.height = 1080;
  let imageUtilisateur = null;
  function dessinerScene() {
    const c = scene.getContext('2d');
    const W = scene.width, H = scene.height;
    if (imageUtilisateur) {
      const s = Math.max(W / imageUtilisateur.width, H / imageUtilisateur.height);
      c.fillStyle = '#fff'; c.fillRect(0, 0, W, H);
      c.drawImage(imageUtilisateur, (W - imageUtilisateur.width * s) / 2, (H - imageUtilisateur.height * s) / 2,
        imageUtilisateur.width * s, imageUtilisateur.height * s);
      return;
    }
    // décor de plateau : mur bleu clair, étagère, lampe
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#e9efff'); g.addColorStop(1, '#ffffff');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(10,71,255,.08)'; c.lineWidth = 2;
    for (let x = 0; x <= W; x += 96) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    for (let y = 0; y <= H; y += 96) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    // étagère
    c.fillStyle = '#c9d7ff'; c.fillRect(140, 330, 420, 14);
    [['#0a47ff', 60, 150], ['#8eabff', 44, 120], ['#3d6bff', 52, 170], ['#d9e3ff', 40, 110]].reduce((x, [col, w, h]) => {
      c.fillStyle = col; c.fillRect(x, 330 - h, w, h); return x + w + 14;
    }, 170);
    // plante
    c.fillStyle = '#0a47ff'; c.beginPath(); c.ellipse(1640, 640, 80, 150, -0.2, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#3d6bff'; c.beginPath(); c.ellipse(1720, 660, 60, 120, 0.4, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#c9d7ff'; c.fillRect(1600, 760, 150, 170);
    // halo lumineux
    const halo = c.createRadialGradient(W * 0.5, H * 0.4, 50, W * 0.5, H * 0.4, 600);
    halo.addColorStop(0, 'rgba(255,255,255,.95)'); halo.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = halo; c.fillRect(0, 0, W, H);
    // personnage (buste)
    c.fillStyle = '#0033cc';
    c.beginPath(); c.moveTo(W * 0.5 - 330, H); c.bezierCurveTo(W * 0.5 - 320, 700, W * 0.5 - 180, 640, W * 0.5, 640);
    c.bezierCurveTo(W * 0.5 + 180, 640, W * 0.5 + 320, 700, W * 0.5 + 330, H); c.fill();
    c.fillStyle = '#0a47ff';
    c.beginPath(); c.ellipse(W * 0.5, 450, 150, 180, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffffff';
    c.beginPath(); c.ellipse(W * 0.5 - 52, 440, 16, 22, 0, 0, Math.PI * 2); c.ellipse(W * 0.5 + 52, 440, 16, 22, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 10; c.lineCap = 'round';
    c.beginPath(); c.arc(W * 0.5, 500, 50, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke();
    // titrage
    c.fillStyle = '#0a47ff'; c.fillRect(120, 860, 620, 120);
    c.fillStyle = '#fff'; c.font = '600 54px Bahnschrift, Segoe UI, sans-serif'; c.fillText('Ta vidéo ici', 160, 935);
  }

  // ------------------------------------------------------------ calculs de zoom
  const duree = () => Z.duree(etat.zoom);
  const echelle = (t) => Z.echelleA(etat.zoom, clamp(t, 0, duree()));
  const angle = (t) => Z.angleA(etat.zoom, clamp(t, 0, duree()));
  function vitesse(t) { const d = 1 / 600; return (echelle(t + d) - echelle(t - d)) / (2 * d); }
  function maxZoom() { return Math.max(...etat.zoom.cles.map((c) => c[1])); }
  function finPremierMouvement() {
    const c = etat.zoom.cles;
    for (let i = 1; i < c.length; i++) if (c[i][1] !== c[i - 1][1]) return { t0: c[i - 1][0], t1: c[i][0], i };
    return { t0: 0, t1: duree(), i: 1 };
  }
  function tVitesseMax() {
    const { t0, t1 } = finPremierMouvement();
    let best = t0, bv = -1;
    for (let k = 0; k <= 200; k++) { const t = t0 + (t1 - t0) * k / 200; const v = Math.abs(vitesse(t)); if (v > bv) { bv = v; best = t; } }
    return best;
  }

  // ------------------------------------------------------------ moniteur
  const moniteur = $('#moniteur');
  function dessinerMoniteur() {
    const { ctx, w, h } = prepare(moniteur);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    const flou = $('#flou').checked && etat.joue;
    const n = flou ? 10 : 1;
    const obtu = 0.5 / etat.fps; // obturateur 180°
    for (let i = 0; i < n; i++) {
      const t = etat.t - (n > 1 ? obtu * i / (n - 1) : 0);
      const s = echelle(t), a = angle(t);
      ctx.save();
      ctx.globalAlpha = 1 / (i + 1);
      const px = etat.pivot.x * w, py = etat.pivot.y * h;
      ctx.translate(px, py); ctx.rotate(-a * Math.PI / 180); ctx.scale(s, s); ctx.translate(-px, -py);
      ctx.drawImage(scene, 0, 0, w, h);
      ctx.restore();
    }
    // point de zoom
    const px = etat.pivot.x * w, py = etat.pivot.y * h;
    ctx.globalAlpha = etat.joue ? 0.55 : 1;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px, py, 11, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = BLEU; ctx.beginPath(); ctx.arc(px, py, 8, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    $('#lecture-echelle').textContent = `${Math.round(echelle(etat.t) * 100)} %`;
  }
  let glissePivot = false;
  function pivotDepuis(e) {
    const r = moniteur.getBoundingClientRect();
    etat.pivot = { x: clamp((e.clientX - r.left) / r.width, 0.02, 0.98), y: clamp((e.clientY - r.top) / r.height, 0.02, 0.98) };
    dessinerMoniteur();
  }
  moniteur.addEventListener('pointerdown', (e) => { glissePivot = true; moniteur.setPointerCapture(e.pointerId); pivotDepuis(e); });
  moniteur.addEventListener('pointermove', (e) => { if (glissePivot) pivotDepuis(e); });
  moniteur.addEventListener('pointerup', () => { glissePivot = false; });
  moniteur.addEventListener('dblclick', () => { etat.pivot = { x: 0.5, y: 0.5 }; dessinerMoniteur(); toast('Point de zoom recentré.'); });
  // dépôt d'une image perso
  const cadre = $('.moniteur-cadre');
  cadre.addEventListener('dragover', (e) => { e.preventDefault(); cadre.classList.add('depot'); });
  cadre.addEventListener('dragleave', () => cadre.classList.remove('depot'));
  cadre.addEventListener('drop', (e) => {
    e.preventDefault(); cadre.classList.remove('depot');
    const f = e.dataTransfer.files[0];
    if (!f || !f.type.startsWith('image/')) { toast('Dépose une image (capture de ta vidéo, JPG ou PNG).'); return; }
    const img = new Image();
    img.onload = () => { imageUtilisateur = img; dessinerScene(); dessinerMoniteur(); toast('Image chargée dans l’aperçu.'); };
    img.src = URL.createObjectURL(f);
  });

  // ------------------------------------------------------------ éditeur de courbe
  const courbe = $('#courbe');
  const M = { g: 52, d: 18, h: 16, b: 62 }; // marges ; le bas accueille la bande de vitesse
  function bornesTemps() {
    const d = duree();
    return { t0: -Math.max(0.15, d * 0.12), t1: d + Math.max(0.3, d * 0.2) };
  }
  function bornesValeurs() {
    if (etat.vue) return etat.vue;
    const v = etat.zoom.cles.map((c) => c[1]);
    let lo = Math.min(1, ...v), hi = Math.max(1, ...v);
    const r = Math.max(hi - lo, 0.1);
    return { lo: lo - r * 0.12, hi: hi + r * 0.18 };
  }
  function axes(w, h) {
    const { t0, t1 } = bornesTemps(), { lo, hi } = bornesValeurs();
    const X = (t) => M.g + (t - t0) / (t1 - t0) * (w - M.g - M.d);
    const Y = (v) => M.h + (hi - v) / (hi - lo) * (h - M.h - M.b);
    const T = (x) => t0 + (x - M.g) / (w - M.g - M.d) * (t1 - t0);
    const V = (y) => hi - (y - M.h) / (h - M.h - M.b) * (hi - lo);
    return { X, Y, T, V, t0, t1, lo, hi };
  }
  function poignees(A) {
    const c = etat.zoom.cles, out = [];
    for (let i = 1; i < c.length; i++) {
      const [ta, va] = c[i - 1], [tb, vb, e] = c[i];
      out.push({ i, k: 0, x: A.X(ta + e[0] * (tb - ta)), y: A.Y(va + e[1] * (vb - va)), ax: A.X(ta), ay: A.Y(va) });
      out.push({ i, k: 1, x: A.X(ta + e[2] * (tb - ta)), y: A.Y(va + e[3] * (vb - va)), ax: A.X(tb), ay: A.Y(vb) });
    }
    return out;
  }
  const traine = [];
  function dessinerCourbe() {
    const { ctx, w, h } = prepare(courbe);
    const A = axes(w, h);
    ctx.clearRect(0, 0, w, h);
    const yBas = h - M.b;
    // grille temps (en images)
    ctx.font = '500 11px Bahnschrift, Segoe UI, sans-serif';
    ctx.textBaseline = 'top';
    const pas = choisirPas(A.t1 - A.t0);
    for (let t = 0; t <= A.t1; t += pas) {
      const x = A.X(t);
      ctx.strokeStyle = LIGNE; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, M.h); ctx.lineTo(x, h - 18); ctx.stroke();
      ctx.fillStyle = DOUX; ctx.textAlign = 'center';
      ctx.fillText(`${nf(t, pas < 0.1 ? 2 : 1)} s`, x, h - 14);
    }
    // grille valeurs
    ctx.textBaseline = 'middle'; ctx.textAlign = 'right';
    const pv = choisirPasV(A.hi - A.lo);
    for (let v = Math.ceil(A.lo / pv) * pv; v <= A.hi; v += pv) {
      const y = A.Y(v);
      ctx.strokeStyle = Math.abs(v - 1) < 1e-6 ? DOUX : LIGNE;
      ctx.setLineDash(Math.abs(v - 1) < 1e-6 ? [4, 4] : []);
      ctx.beginPath(); ctx.moveTo(M.g, y); ctx.lineTo(w - M.d, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = DOUX; ctx.fillText(`${Math.round(v * 100)} %`, M.g - 8, y);
    }
    // zone du zoom
    ctx.fillStyle = 'rgba(10,71,255,.04)';
    ctx.fillRect(A.X(0), M.h, A.X(duree()) - A.X(0), yBas - M.h);

    // bande de vitesse (crescendo / décrescendo)
    const hauteurV = 34, baseV = h - 22;
    let vmax = 1e-6;
    const N = 240;
    const vs = [];
    for (let k = 0; k <= N; k++) { const t = A.t0 + (A.t1 - A.t0) * k / N; const v = Math.abs(vitesse(t)); vs.push([t, v]); vmax = Math.max(vmax, v); }
    ctx.beginPath(); ctx.moveTo(A.X(A.t0), baseV);
    vs.forEach(([t, v]) => ctx.lineTo(A.X(t), baseV - v / vmax * hauteurV));
    ctx.lineTo(A.X(A.t1), baseV); ctx.closePath();
    const gv = ctx.createLinearGradient(0, baseV - hauteurV, 0, baseV);
    gv.addColorStop(0, 'rgba(10,71,255,.55)'); gv.addColorStop(1, 'rgba(10,71,255,.08)');
    ctx.fillStyle = gv; ctx.fill();
    ctx.fillStyle = DOUX; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ctx.fillText('vitesse', M.g - 8, baseV - hauteurV / 2);

    // courbe
    ctx.beginPath();
    for (let k = 0; k <= 400; k++) {
      const t = A.t0 + (A.t1 - A.t0) * k / 400;
      const x = A.X(t), y = A.Y(echelle(t));
      k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.strokeStyle = BLEU; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();

    // poignées
    poignees(A).forEach((p) => {
      ctx.strokeStyle = DOUX; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(p.ax, p.ay); ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.strokeStyle = BLEU; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    });
    // clés
    etat.zoom.cles.forEach((c, i) => {
      const x = A.X(c[0]), y = A.Y(c[1]);
      ctx.fillStyle = i === etat.selCle ? ENCRE : BLEU;
      ctx.beginPath(); ctx.arc(x, y, i === etat.selCle ? 8 : 7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.stroke();
    });

    // tête de lecture + point avec traînée (flou de mouvement)
    const tl = etat.t;
    if (tl >= A.t0 && tl <= A.t1) {
      const x = A.X(tl);
      ctx.strokeStyle = 'rgba(10,71,255,.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, M.h); ctx.lineTo(x, h - 18); ctx.stroke();
      const y = A.Y(echelle(tl));
      traine.push([x, y]); while (traine.length > 9) traine.shift();
      if (!etat.joue) traine.length = 0;
      traine.forEach(([tx, ty], i) => {
        ctx.fillStyle = `rgba(10,71,255,${0.05 + 0.25 * i / traine.length})`;
        ctx.beginPath(); ctx.arc(tx, ty, 6 + i * 0.3, 0, Math.PI * 2); ctx.fill();
      });
      ctx.fillStyle = BLEU; ctx.beginPath(); ctx.arc(x, y, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  function choisirPas(span) { return [0.05, 0.1, 0.25, 0.5, 1, 2].find((p) => span / p <= 10) || 2; }
  function choisirPasV(span) { return [0.02, 0.05, 0.1, 0.25, 0.5].find((p) => span / p <= 6) || 0.5; }

  // interaction courbe
  let prise = null;
  function chercher(e) {
    const r = courbe.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const A = axes(r.width, r.height);
    const cles = etat.zoom.cles;
    for (let i = cles.length - 1; i >= 0; i--) {
      if (Math.hypot(A.X(cles[i][0]) - mx, A.Y(cles[i][1]) - my) < 11) return { type: 'cle', i, A, mx, my };
    }
    for (const p of poignees(A)) if (Math.hypot(p.x - mx, p.y - my) < 9) return { type: 'poignee', p, A, mx, my };
    return { type: 'rien', A, mx, my };
  }
  courbe.addEventListener('pointermove', (e) => {
    if (prise) { glisser(e); return; }
    const c = chercher(e);
    courbe.style.cursor = c.type === 'cle' ? 'grab' : c.type === 'poignee' ? 'ew-resize' : 'default';
  });
  courbe.addEventListener('pointerdown', (e) => {
    const c = chercher(e);
    if (c.type === 'rien') { etat.selCle = -1; dessinerCourbe(); return; }
    etat.vue = bornesValeurs();
    prise = c; courbe.setPointerCapture(e.pointerId);
    if (c.type === 'cle') etat.selCle = c.i;
    pause();
  });
  courbe.addEventListener('pointerup', () => {
    if (!prise) return;
    prise = null; etat.vue = null; majTout();
  });
  function glisser(e) {
    const r = courbe.getBoundingClientRect();
    const A = axes(r.width, r.height);
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const cles = etat.zoom.cles;
    if (prise.type === 'cle') {
      const i = prise.i;
      let t = A.T(mx), v = A.V(my);
      if (i === 0) t = 0;
      else {
        const lo = cles[i - 1][0] + 1 / etat.fps;
        const hi = i < cles.length - 1 ? cles[i + 1][0] - 1 / etat.fps : 12;
        t = clamp(t, lo, hi);
      }
      v = clamp(Math.round(v * 200) / 200, 0.5, 4);
      // aimant sur 100 % et sur la valeur de la clé voisine (pour les maintiens)
      const voisins = [1, cles[i - 1]?.[1], cles[i + 1]?.[1]].filter((x) => x !== undefined);
      for (const n of voisins) if (Math.abs(A.Y(v) - A.Y(n)) < 6) v = n;
      cles[i][0] = Math.round(t * etat.fps) / etat.fps;
      cles[i][1] = v;
    } else {
      const { i, k } = prise.p;
      const [ta, va] = cles[i - 1], [tb, vb] = cles[i];
      const e2 = cles[i][2];
      const xr = clamp((A.T(mx) - ta) / (tb - ta || 1), 0, 1);
      e2[k * 2] = Math.round(xr * 100) / 100;
      if (!$('#verrou').checked && Math.abs(vb - va) > 1e-6) {
        e2[k * 2 + 1] = Math.round(clamp((A.V(my) - va) / (vb - va), -0.5, 1.5) * 100) / 100;
      }
    }
    marquerModifie();
    etat.t = prise.type === 'cle' ? cles[prise.i ?? 0][0] : etat.t;
    majTout(true);
  }
  courbe.addEventListener('dblclick', (e) => {
    const r = courbe.getBoundingClientRect();
    const A = axes(r.width, r.height);
    const t = Math.round(A.T(e.clientX - r.left) * etat.fps) / etat.fps;
    const cles = etat.zoom.cles;
    if (t <= 0) return;
    if (t >= duree()) {
      cles.push([t, Math.round(A.V(e.clientY - r.top) * 100) / 100, Z.COURBES.douce.e.slice()]);
    } else {
      const j = cles.findIndex((c) => c[0] > t);
      if (cles.some((c) => Math.abs(c[0] - t) < 1 / etat.fps)) return;
      cles.splice(j, 0, [t, echelle(t), Z.COURBES.douce.e.slice()]);
      cles[j + 1][2] = Z.COURBES.douce.e.slice();
      etat.selCle = j;
    }
    if (etat.zoom.angle && etat.zoom.angle.length !== 2) etat.zoom.angle = null;
    marquerModifie(); majTout();
  });
  window.addEventListener('keydown', (e) => {
    if (e.target.matches('input, select, textarea')) return;
    if ((e.key === 'Delete' || e.key === 'Backspace') && etat.selCle > 0 && etat.zoom.cles.length > 2) {
      etat.zoom.cles.splice(etat.selCle, 1); etat.selCle = -1; marquerModifie(); majTout();
    }
    if (e.key === ' ') { e.preventDefault(); basculerLecture(); }
  });

  // ------------------------------------------------------------ formes de courbe (puces)
  const formes = $('#formes');
  Object.entries(Z.COURBES).forEach(([k, c]) => {
    const b = document.createElement('button');
    b.className = 'puce'; b.textContent = c.nom; b.dataset.forme = k;
    b.addEventListener('click', () => {
      etat.zoom.cles.forEach((cl, i) => {
        if (i && cl[1] !== etat.zoom.cles[i - 1][1]) cl[2] = c.e.slice();
      });
      marquerModifie(); majTout(); jouerDepuisDebut();
    });
    formes.appendChild(b);
  });
  function majFormes() {
    const mouv = etat.zoom.cles.filter((c, i) => i && c[1] !== etat.zoom.cles[i - 1][1]);
    $$('.puce', formes).forEach((b) => {
      const e = Z.COURBES[b.dataset.forme].e;
      b.classList.toggle('actif', mouv.length > 0 && mouv.every((c) => c[2].every((x, j) => Math.abs(x - e[j]) < 1e-3)));
    });
  }

  // ------------------------------------------------------------ durée / intensité
  const rDuree = $('#r-duree'), rInt = $('#r-intensite');
  rDuree.addEventListener('input', () => {
    const nv = Number(rDuree.value), av = duree();
    etat.zoom.cles.forEach((c) => { c[0] = Math.round(c[0] * nv / av * etat.fps) / etat.fps; });
    for (let i = 1; i < etat.zoom.cles.length; i++) {
      if (etat.zoom.cles[i][0] <= etat.zoom.cles[i - 1][0]) etat.zoom.cles[i][0] = etat.zoom.cles[i - 1][0] + 1 / etat.fps;
    }
    marquerModifie(); majTout(true);
  });
  rInt.addEventListener('input', () => {
    const nk = Number(rInt.value), ak = etat.intensite;
    etat.zoom.cles.forEach((c) => { c[1] = 1 + (c[1] - 1) * nk / ak; });
    if (etat.zoom.angle) etat.zoom.angle = etat.zoom.angle.map((a) => a * nk / ak);
    etat.intensite = nk;
    marquerModifie(); majTout(true);
  });

  // ------------------------------------------------------------ lecture
  function cycleFin() {
    let fin = duree() + 0.9;
    if (etat.son && $('#avec-son').checked) fin = Math.max(fin, Math.min(etat.decalage + etat.son.duree, duree() + 3));
    return fin;
  }
  function basculerLecture() { etat.joue ? pause() : jouer(); }
  function jouer() {
    etat.joue = true; etat.dernier = performance.now();
    if (etat.t >= cycleFin() - 0.01) etat.t = -PRE;
    $('#lecture').classList.add('joue');
    lancerSon();
    requestAnimationFrame(boucle);
  }
  function jouerDepuisDebut() { etat.t = -PRE; if (!etat.joue) jouer(); else lancerSon(); }
  function pause() {
    etat.joue = false; $('#lecture').classList.remove('joue'); arreterSon();
    dessinerMoniteur(); dessinerCourbe(); dessinerPiste();
  }
  function boucle(now) {
    if (!etat.joue) return;
    const dt = Math.min(0.05, (now - etat.dernier) / 1000);
    etat.dernier = now;
    etat.t += dt;
    if (etat.t > cycleFin()) {
      if ($('#boucle').checked) { etat.t = -PRE; lancerSon(); }
      else { etat.t = cycleFin(); pause(); return; }
    }
    dessinerMoniteur(); dessinerCourbe(); dessinerPiste();
    requestAnimationFrame(boucle);
  }
  $('#lecture').addEventListener('click', basculerLecture);

  // ------------------------------------------------------------ audio
  function ctxAudio() { if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)(); return audio; }
  async function chargerBuffer(son) {
    if (buffers.has(son.id)) return buffers.get(son.id);
    const rep = await fetch(`sons/${son.fichier.split('/').map(encodeURIComponent).join('/')}`);
    const buf = await ctxAudio().decodeAudioData(await rep.arrayBuffer());
    buffers.set(son.id, buf);
    const d = buf.getChannelData(0), n = 400, pas = Math.floor(d.length / n), p = [];
    for (let i = 0; i < n; i++) { let m = 0; for (let j = i * pas; j < (i + 1) * pas; j += 4) m = Math.max(m, Math.abs(d[j])); p.push(m); }
    pics.set(son.id, p);
    return buf;
  }
  function arreterSon() { if (sourceAudio) { try { sourceAudio.stop(); } catch (_) {} sourceAudio = null; } }
  function lancerSon() {
    arreterSon();
    if (!etat.son || !$('#avec-son').checked || !buffers.has(etat.son.id)) return;
    const ac = ctxAudio(); ac.resume();
    const src = ac.createBufferSource(); src.buffer = buffers.get(etat.son.id); src.connect(ac.destination);
    const delai = etat.decalage - etat.t;
    if (delai >= 0) src.start(ac.currentTime + delai); else if (-delai < src.buffer.duration) src.start(ac.currentTime, -delai); else return;
    sourceAudio = src;
  }
  let apercu = null;
  async function ecouter(son, bouton) {
    if (apercu) { try { apercu.stop(); } catch (_) {} }
    const buf = await chargerBuffer(son);
    const ac = ctxAudio(); ac.resume();
    apercu = ac.createBufferSource(); apercu.buffer = buf; apercu.connect(ac.destination); apercu.start();
    bouton?.classList.add('actif');
    apercu.onended = () => bouton?.classList.remove('actif');
  }

  // ------------------------------------------------------------ piste son (calage)
  const piste = $('#piste');
  function dessinerPiste() {
    const { ctx, w, h } = prepare(piste);
    ctx.clearRect(0, 0, w, h);
    const A = axes(courbe.getBoundingClientRect().width, courbe.getBoundingClientRect().height);
    // la piste utilise les mêmes marges que la courbe, mais son canevas commence après l'étiquette (120 px)
    const decal = courbe.getBoundingClientRect().left - piste.getBoundingClientRect().left;
    const X = (t) => A.X(t) + decal;
    ctx.fillStyle = VOILE; ctx.fillRect(X(A.t0), 6, X(A.t1) - X(A.t0), h - 12);
    ctx.fillStyle = 'rgba(10,71,255,.06)'; ctx.fillRect(X(0), 6, X(duree()) - X(0), h - 12);
    if (etat.son && pics.has(etat.son.id)) {
      const p = pics.get(etat.son.id), d = etat.son.duree;
      const x0 = X(etat.decalage), x1 = X(etat.decalage + d);
      ctx.save(); ctx.beginPath(); ctx.rect(X(A.t0), 0, X(A.t1) - X(A.t0), h); ctx.clip();
      ctx.fillStyle = 'rgba(10,71,255,.14)';
      roundRect(ctx, x0, 6, x1 - x0, h - 12, 6); ctx.fill();
      ctx.fillStyle = BLEU;
      const mid = h / 2, amp = (h - 18) / 2;
      for (let i = 0; i < p.length; i++) {
        const x = x0 + (x1 - x0) * i / p.length, a = Math.max(0.5, p[i] * amp);
        ctx.fillRect(x, mid - a, Math.max(1, (x1 - x0) / p.length - 0.4), a * 2);
      }
      ctx.restore();
    } else {
      ctx.fillStyle = DOUX; ctx.font = '12px Segoe UI, sans-serif'; ctx.textBaseline = 'middle';
      ctx.fillText('Pas de son sur la piste', X(0) + 8, h / 2);
    }
    if (etat.t >= A.t0 && etat.t <= A.t1) {
      ctx.strokeStyle = 'rgba(10,71,255,.5)'; ctx.beginPath(); ctx.moveTo(X(etat.t), 0); ctx.lineTo(X(etat.t), h); ctx.stroke();
    }
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  let tirePiste = null;
  piste.addEventListener('pointerdown', (e) => {
    if (!etat.son) return;
    tirePiste = { x: e.clientX, d: etat.decalage }; piste.setPointerCapture(e.pointerId); piste.classList.add('tire'); pause();
  });
  piste.addEventListener('pointermove', (e) => {
    if (!tirePiste) return;
    const r = courbe.getBoundingClientRect(); const A = axes(r.width, r.height);
    const dt = (e.clientX - tirePiste.x) / (A.X(1) - A.X(0));
    etat.decalage = Math.round((tirePiste.d + dt) * etat.fps) / etat.fps;
    majCalage(); dessinerPiste();
  });
  piste.addEventListener('pointerup', () => { if (tirePiste) { tirePiste = null; piste.classList.remove('tire'); jouerDepuisDebut(); } });

  function calageAuto(son) {
    const type = son.type || son.cat;
    if (type === 'impact' || type === 'ui') return finPremierMouvement().t1 - son.pic;
    if (son.nom.startsWith('Riser') || son.nom === 'Souffle inversé') return 0 - son.pic;
    return tVitesseMax() - son.pic;
  }
  function majCalage() {
    const el = $('#aide-calage');
    if (!etat.son) { el.textContent = 'Choisis un son dans l’onglet Whooshs & sons, puis glisse-le sur la piste pour le caler sur le zoom.'; return; }
    const im = Math.round(etat.decalage * etat.fps);
    const quand = im === 0 ? 'en même temps que le zoom' : im < 0 ? `${-im} image${im < -1 ? 's' : ''} avant le début du zoom` : `${im} image${im > 1 ? 's' : ''} après le début du zoom`;
    el.innerHTML = `Dans DaVinci, pose <b>${etat.son.nom}</b> ${quand}. Glisse la forme d’onde pour ajuster.`;
  }
  async function choisirSon(son) {
    etat.son = son;
    await chargerBuffer(son);
    etat.decalage = Math.round(calageAuto(son) * etat.fps) / etat.fps;
    $('#son-choisi').textContent = son.nom;
    poigneeSon.hidden = false;
    majCalage(); dessinerPiste(); rendreSons(); jouerDepuisDebut();
  }

  // ------------------------------------------------------------ glisser-déposer vers DaVinci
  // Dans l'appli de bureau, on glisse le vrai fichier (WAV ou .setting) : rien n'est téléchargé.
  function rendreGlissable(el, lancer, nom) {
    el.draggable = true;
    el.addEventListener('dragstart', (e) => {
      if (window.zs) { e.preventDefault(); lancer(); return; }
      e.preventDefault();
      toast('Pour glisser vers DaVinci, ouvre le studio depuis DaVinci : Workspace › Scripts › Zoom Studio.');
    });
    el.title = `Glisse « ${nom} » sur ta timeline DaVinci`;
  }
  const poignee = $('#glisser-zoom');
  rendreGlissable(poignee, () => { const p = presetCourant(); window.zs.glisserZoom(Z.nomFichier(p), Z.settingFusion(p, etat.fps, etat.pivot)); }, 'ce zoom');
  const poigneeSon = $('#glisser-son');
  rendreGlissable(poigneeSon, () => { if (etat.son) window.zs.glisserSon(etat.son.fichier); }, 'ce son');
  if (window.zs) {
    $('#au-dessus-zone').hidden = false;
    $('#au-dessus').addEventListener('change', (e) => window.zs.auDessus(e.target.checked));
  }

  // ------------------------------------------------------------ listes
  let filtre = 'tout';
  function miniCourbe(canvas, p) {
    const { ctx, w, h } = prepare(canvas);
    const d = Z.duree(p), v = p.cles.map((c) => c[1]);
    const lo = Math.min(1, ...v), hi = Math.max(1, ...v), r = hi - lo || 0.1;
    ctx.fillStyle = VOILE; roundRect(ctx, 0, 0, w, h, 7); ctx.fill();
    ctx.beginPath();
    for (let k = 0; k <= 60; k++) {
      const t = d * k / 60, x = 6 + (w - 12) * k / 60, y = h - 6 - (Z.echelleA(p, t) - lo) / r * (h - 12);
      k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.strokeStyle = BLEU; ctx.lineWidth = 2; ctx.stroke();
  }
  function itemZoom(p, opts = {}) {
    const li = document.createElement('li');
    li.className = 'item' + (etat.source === p.id ? ' actif' : '');
    li.tabIndex = 0;
    rendreGlissable(li, () => window.zs.glisserZoom(Z.nomFichier(p), Z.settingFusion(p, etat.fps, null)), p.nom);
    const maxv = Math.max(...p.cles.map((c) => c[1]));
    li.innerHTML = `<canvas></canvas><div><b></b><small></small></div><div class="meta">${nf(Z.duree(p))} s<span>${Math.round(maxv * 100)} %</span></div>`;
    $('b', li).textContent = p.nom; $('small', li).textContent = p.desc || '';
    if (opts.suppr) {
      const s = document.createElement('button'); s.className = 'suppr'; s.textContent = '×'; s.title = 'Supprimer';
      s.addEventListener('click', (e) => { e.stopPropagation(); opts.suppr(); });
      $('.meta', li).appendChild(s);
    }
    const choisir = () => { chargerPreset(p); };
    li.addEventListener('click', choisir);
    li.addEventListener('keydown', (e) => { if (e.key === 'Enter') choisir(); });
    requestAnimationFrame(() => miniCourbe($('canvas', li), p));
    return li;
  }
  function rendreZooms() {
    const ul = $('#liste-zooms'); ul.innerHTML = '';
    Object.entries(Z.CATEGORIES).forEach(([cat, nom]) => {
      if (filtre !== 'tout' && filtre !== cat) return;
      const h = document.createElement('li'); h.className = 'groupe'; h.textContent = nom; ul.appendChild(h);
      Z.CATALOGUE.filter((p) => p.cat === cat).forEach((p) => ul.appendChild(itemZoom(p)));
    });
  }
  $$('.filtres [data-filtre]').forEach((b) => b.addEventListener('click', () => {
    filtre = b.dataset.filtre;
    $$('.filtres [data-filtre]').forEach((x) => x.classList.toggle('actif', x === b));
    rendreZooms();
  }));

  let filtreSon = 'tout';
  function rendreSons() {
    const f = $('#filtres-sons');
    if (!f.children.length) {
      [['tout', 'Tout'], ...Object.entries(sons.categories)].forEach(([k, n]) => {
        const b = document.createElement('button'); b.className = 'puce' + (k === 'tout' ? ' actif' : ''); b.textContent = n;
        b.addEventListener('click', () => { filtreSon = k; $$('.puce', f).forEach((x) => x.classList.toggle('actif', x === b)); rendreSons(); });
        f.appendChild(b);
      });
    }
    const ul = $('#liste-sons'); ul.innerHTML = '';
    Object.entries(sons.categories).forEach(([cat, nom]) => {
      if (filtreSon === 'tout' ? cat === 'surplus' : filtreSon !== cat) return;
      const h = document.createElement('li'); h.className = 'groupe'; h.textContent = nom; ul.appendChild(h);
      sons.sons.filter((s) => s.cat === cat).forEach((s) => {
        const li = document.createElement('li');
        li.className = 'item son' + (etat.son?.id === s.id ? ' actif' : '');
        li.tabIndex = 0;
        rendreGlissable(li, () => window.zs.glisserSon(s.fichier), s.nom);
        li.innerHTML = `<button class="jouer" aria-label="Écouter"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg></button><div><b></b><small></small></div><canvas class="onde"></canvas>`;
        $('b', li).textContent = s.nom; $('small', li).textContent = `${s.desc} ${nf(s.duree, 1)} s`;
        $('.jouer', li).addEventListener('click', (e) => { e.stopPropagation(); ecouter(s, e.currentTarget); });
        li.addEventListener('click', () => choisirSon(s));
        li.addEventListener('keydown', (e) => { if (e.key === 'Enter') choisirSon(s); });
        ul.appendChild(li);
        chargerBuffer(s).then(() => dessinerOnde($('.onde', li), s)).catch(() => {});
      });
    });
  }
  function dessinerOnde(canvas, s) {
    const { ctx, w, h } = prepare(canvas);
    const p = pics.get(s.id); if (!p) return;
    ctx.fillStyle = etat.son?.id === s.id ? BLEU : DOUX;
    for (let i = 0; i < p.length; i += 2) {
      const x = w * i / p.length, a = Math.max(0.5, p[i] * (h / 2 - 1));
      ctx.fillRect(x, h / 2 - a, Math.max(1, w / p.length * 1.2), a * 2);
    }
  }

  function lirePerso() { try { return JSON.parse(localStorage.getItem('zs.perso') || '[]'); } catch (_) { return []; } }
  function rendrePerso() {
    const perso = lirePerso(), ul = $('#liste-perso'); ul.innerHTML = '';
    $('#perso-vide').hidden = perso.length > 0;
    perso.forEach((p, i) => ul.appendChild(itemZoom(p, {
      suppr: () => { const l = lirePerso(); l.splice(i, 1); localStorage.setItem('zs.perso', JSON.stringify(l)); rendrePerso(); toast(`Supprimé : ${p.nom}`); },
    })));
  }

  // onglets
  $$('.onglet').forEach((o) => o.addEventListener('click', () => {
    $$('.onglet').forEach((x) => { x.classList.toggle('actif', x === o); x.setAttribute('aria-selected', x === o); });
    $$('.liste .vue').forEach((v) => { v.hidden = v.dataset.vue !== o.dataset.vue; });
    if (o.dataset.vue === 'sons') rendreSons();
    if (o.dataset.vue === 'perso') rendrePerso();
  }));

  // ------------------------------------------------------------ chargement d'un preset
  function chargerPreset(p) {
    etat.zoom = clone(p);
    etat.source = p.id;
    etat.modifie = false;
    etat.intensite = 1; rInt.value = 1;
    etat.selCle = -1;
    $('#nom-zoom').value = p.nom;
    $('#desc-zoom').textContent = p.desc || '';
    $$('.item').forEach((li) => li.classList.remove('actif'));
    rendreZooms(); if (!$('[data-vue="perso"].vue').hidden) rendrePerso();
    if (etat.son) etat.decalage = Math.round(calageAuto(etat.son) * etat.fps) / etat.fps;
    majCalage();
    majTout(); jouerDepuisDebut();
  }
  function marquerModifie() {
    if (!etat.modifie) {
      etat.modifie = true;
      if (!$('#nom-zoom').value.endsWith('(perso)')) $('#nom-zoom').value = `${$('#nom-zoom').value} (perso)`;
    }
  }
  function majTout(leger) {
    const d = duree();
    $('#c-duree').textContent = nf(d);
    $('#c-images').textContent = Math.round(d * etat.fps);
    $('#c-zoom').textContent = Math.round(maxZoom() * 100);
    rDuree.value = d; $('#o-duree').textContent = `${nf(d)} s`;
    $('#o-intensite').textContent = `×${nf(etat.intensite, 1)}`;
    majFormes();
    dessinerCourbe(); dessinerMoniteur(); dessinerPiste();
    if (!leger) majCalage();
  }

  // ------------------------------------------------------------ export / installation
  function presetCourant() {
    const p = clone(etat.zoom);
    p.nom = $('#nom-zoom').value.trim() || 'Mon zoom';
    if (etat.modifie) { p.cat = 'perso'; p.id = 'perso-' + Date.now().toString(36); p.desc = p.desc || 'Zoom personnalisé'; }
    return p;
  }
  async function api(chemin, corps) {
    const r = await fetch(chemin, { method: corps ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: corps ? JSON.stringify(corps) : undefined });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  }
  function telecharger(nom, contenu) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([contenu], { type: 'text/plain' }));
    a.download = nom; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  async function installer(presets) {
    const fichiers = presets.map((p) => ({ nom: Z.nomFichier(p), contenu: Z.settingFusion(p, etat.fps, presets.length === 1 ? etat.pivot : null) }));
    if (!etat.serveur) {
      toast('Ouvre le studio depuis DaVinci (Workspace › Scripts › Zoom Studio) pour envoyer les zooms.');
      return;
    }
    try {
      const r = await api('/api/installer', { fichiers });
      toast(presets.length === 1
        ? `« ${presets[0].nom} » est dans DaVinci : Effets › Zoom Studio. Redémarre DaVinci s’il n’apparaît pas.`
        : `${r.n} zooms installés à ${etat.fps} i/s : Effets › Zoom Studio. Redémarre DaVinci pour les voir.`);
    } catch (e) { toast(`Installation impossible : ${e.message}`); }
  }
  $('#installer').addEventListener('click', () => installer([presetCourant()]));
  $('#tout-installer').addEventListener('click', () => installer(Z.CATALOGUE.concat(lirePerso())));
  $('#enregistrer').addEventListener('click', () => {
    const p = presetCourant(); p.cat = 'perso'; if (!p.id.startsWith('perso-')) p.id = 'perso-' + Date.now().toString(36);
    const l = lirePerso(); l.unshift(p); localStorage.setItem('zs.perso', JSON.stringify(l));
    toast(`Enregistré dans Mes zooms : ${p.nom}`);
    rendrePerso();
  });
  $('#ouvrir-sons').addEventListener('click', async () => {
    if (!etat.serveur) { toast('Le dossier des sons est zoom-studio\\studio\\sons.'); return; }
    try { await api('/api/ouvrir-sons', {}); } catch (e) { toast(e.message); }
  });
  $('#nom-zoom').addEventListener('change', () => { if (!$('#nom-zoom').value.trim()) $('#nom-zoom').value = 'Mon zoom'; });

  const selFps = $('#fps');
  selFps.value = String(etat.fps);
  selFps.addEventListener('change', () => {
    etat.fps = Number(selFps.value); localStorage.setItem('zs.fps', etat.fps); majTout();
    toast(`Cadence : ${etat.fps} images par seconde. Prends la même que ta timeline DaVinci.`);
  });

  let minuteur;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('vu');
    clearTimeout(minuteur); minuteur = setTimeout(() => t.classList.remove('vu'), 4200);
  }

  // ------------------------------------------------------------ démarrage
  window.addEventListener('resize', () => { majTout(true); });
  async function demarrer() {
    dessinerScene();
    chargerPreset(Z.CATALOGUE[1]);
    pause(); etat.t = duree() * 0.6; majTout();
    try { sons = await chargerSons(); } catch (_) { /* aperçu sans serveur */ }
    try {
      const r = await api('/api/etat');
      etat.serveur = !!r.ok;
      const l = $('#lien'); l.classList.add('ok'); l.textContent = 'Relié à DaVinci'; l.title = r.dossier;
    } catch (_) {
      $('#lien').title = 'Lance le Studio depuis DaVinci (Workspace › Scripts › Zoom Studio) pour installer directement.';
    }
  }
  demarrer();
})();
