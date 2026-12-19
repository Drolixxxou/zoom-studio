/* Zoom Studio — bibliothèque partagée (navigateur + Node).
 * - le catalogue des 30 zooms
 * - l'évaluation des courbes (Bézier cubique, comme les poignées de Fusion)
 * - la génération des effets Fusion (.setting) pour DaVinci Resolve
 *
 * Règle d'or du monteur : un zoom ne part JAMAIS d'un coup.
 * Chaque segment commence et finit avec une vitesse nulle (y1 = 0, y2 = 1) :
 * il accélère, puis il freine. Seule la forme change (court→long, crescendo, cinéma…).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ZoomLib = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- Courbes types (x1, y1, x2, y2), toujours y1 = 0 et y2 = 1 ----------
  const COURBES = {
    douce:       { nom: 'Douce',          e: [0.65, 0, 0.35, 1] },
    classique:   { nom: 'Classique',      e: [0.7, 0, 0.2, 1] },
    courtLong:   { nom: 'Court → long',   e: [0.5, 0, 0.05, 1] },
    soyeuse:     { nom: 'Soyeuse',        e: [0.45, 0, 0.12, 1] },
    crescendo:   { nom: 'Crescendo',      e: [0.9, 0, 0.3, 1] },
    cinema:      { nom: 'Cinéma',         e: [0.45, 0, 0.55, 1] },
    lente:       { nom: 'Lente',          e: [0.3, 0, 0.7, 1] },
    explosive:   { nom: 'Explosive',      e: [0.8, 0, 0.08, 1] },
  };

  const C = (k) => COURBES[k].e.slice();

  // Un preset = clés de zoom (t en secondes, v en échelle 1 = 100 %), courbe du segment qui ARRIVE sur la clé.
  // `angle` optionnel : mêmes temps, valeurs en degrés.
  const CATALOGUE = [
    // ---------------- ZOOM IN ----------------
    { id: 'in-douceur',     cat: 'in', nom: 'Douceur',            desc: 'Le zoom propre de base. Monte, freine, se pose.',          cles: [[0, 1], [0.8, 1.12, C('douce')]] },
    { id: 'in-classique',   cat: 'in', nom: 'Classique YouTube',  desc: 'Le zoom qu’on voit partout : vif mais jamais sec.',        cles: [[0, 1], [0.5, 1.2, C('classique')]] },
    { id: 'in-court-long',  cat: 'in', nom: 'Court → long',       desc: 'Part vite puis glisse longtemps avant de se poser.',      cles: [[0, 1], [0.7, 1.25, C('courtLong')]] },
    { id: 'in-punch-doux',  cat: 'in', nom: 'Punch doux',         desc: 'Petit coup d’emphase sur un mot, très court.',             cles: [[0, 1], [0.25, 1.15, [0.6, 0, 0.2, 1]]] },
    { id: 'in-punch-fort',  cat: 'in', nom: 'Punch fort',         desc: 'Emphase marquée, la fin s’étire pour rester propre.',      cles: [[0, 1], [0.32, 1.35, [0.55, 0, 0.1, 1]]] },
    { id: 'in-soyeux',      cat: 'in', nom: 'Soyeux',             desc: 'Zoom moyen très fluide, idéal en talking head.',            cles: [[0, 1], [1.0, 1.18, C('soyeuse')]] },
    { id: 'in-cinema',      cat: 'in', nom: 'Cinéma lent',        desc: 'Push-in lent et régulier pour un moment posé.',             cles: [[0, 1], [3.0, 1.1, C('cinema')]] },
    { id: 'in-ken-burns',   cat: 'in', nom: 'Ken Burns',          desc: 'Dérive presque invisible sur un plan long ou une photo.',  cles: [[0, 1], [6.0, 1.08, C('lente')]] },
    { id: 'in-dramatique',  cat: 'in', nom: 'Dramatique',         desc: 'Grosse avancée, accélère tard et se pose net mais doux.',  cles: [[0, 1], [1.2, 1.6, [0.8, 0, 0.1, 1]]] },
    { id: 'in-visage',      cat: 'in', nom: 'Plongée visage',     desc: 'x2 sur un détail. Place le point de zoom sur le visage.',  cles: [[0, 1], [0.9, 2.0, C('explosive')]] },
    { id: 'in-crescendo',   cat: 'in', nom: 'Crescendo',          desc: 'Démarre tout doucement et prend de la vitesse à la fin.',  cles: [[0, 1], [1.0, 1.3, C('crescendo')]] },
    { id: 'in-twist',       cat: 'in', nom: 'Twist',              desc: 'Zoom avec une légère rotation de 4°.',                     cles: [[0, 1], [0.6, 1.3, C('classique')]], angle: [0, 4] },

    // ---------------- ZOOM OUT ----------------
    { id: 'out-douceur',    cat: 'out', nom: 'Recul doux',        desc: 'Le dézoom propre de base.',                                 cles: [[0, 1.12], [0.8, 1, C('douce')]] },
    { id: 'out-classique',  cat: 'out', nom: 'Classique out',     desc: 'Retour vif au plan large.',                                 cles: [[0, 1.2], [0.5, 1, C('classique')]] },
    { id: 'out-court-long', cat: 'out', nom: 'Court → long out',  desc: 'Recule vite puis glisse jusqu’au plan large.',             cles: [[0, 1.25], [0.7, 1, C('courtLong')]] },
    { id: 'out-punch',      cat: 'out', nom: 'Punch out',         desc: 'Dézoom court pour relancer le rythme.',                     cles: [[0, 1.3], [0.32, 1, [0.55, 0, 0.1, 1]]] },
    { id: 'out-soyeux',     cat: 'out', nom: 'Soyeux out',        desc: 'Recul fluide et moyen.',                                    cles: [[0, 1.18], [1.0, 1, C('soyeuse')]] },
    { id: 'out-cinema',     cat: 'out', nom: 'Cinéma lent out',   desc: 'Pull-back lent pour ouvrir une scène.',                     cles: [[0, 1.1], [3.0, 1, C('cinema')]] },
    { id: 'out-ken-burns',  cat: 'out', nom: 'Ken Burns out',     desc: 'Recul presque invisible sur un plan long.',                 cles: [[0, 1.08], [6.0, 1, C('lente')]] },
    { id: 'out-revelation', cat: 'out', nom: 'Grande révélation', desc: 'Part de x2 et révèle tout le décor.',                      cles: [[0, 2.0], [1.2, 1, C('explosive')]] },
    { id: 'out-dramatique', cat: 'out', nom: 'Dézoom dramatique', desc: 'Grand recul qui ralentit longuement.',                     cles: [[0, 1.6], [1.5, 1, [0.7, 0, 0.12, 1]]] },
    { id: 'out-twist',      cat: 'out', nom: 'Twist out',         desc: 'Dézoom qui se dévisse de -4° à 0°.',                        cles: [[0, 1.3], [0.6, 1, C('classique')]], angle: [-4, 0] },

    // ---------------- ALLER-RETOUR & COMBOS ----------------
    { id: 'ar-punch',       cat: 'combo', nom: 'Aller-retour punch', desc: 'Zoom sur la phrase, tient, puis revient.',             cles: [[0, 1], [0.3, 1.2, C('classique')], [0.9, 1.2, C('douce')], [1.3, 1, C('douce')]] },
    { id: 'ar-mot',         cat: 'combo', nom: 'Emphase mot',        desc: 'Accent rapide sur un seul mot puis retour.',          cles: [[0, 1], [0.2, 1.15, [0.6, 0, 0.2, 1]], [0.6, 1.15, C('douce')], [0.9, 1, C('douce')]] },
    { id: 'ar-double',      cat: 'combo', nom: 'Double marche',      desc: 'Deux crans de zoom. Parfait sur deux temps forts.',     cles: [[0, 1], [0.25, 1.12, C('classique')], [0.55, 1.12, C('douce')], [0.8, 1.25, C('classique')]] },
    { id: 'ar-triple',      cat: 'combo', nom: 'Triple marche',      desc: 'Trois crans qui montent la tension.',                cles: [[0, 1], [0.22, 1.1, C('classique')], [0.47, 1.1, C('douce')], [0.69, 1.2, C('classique')], [0.94, 1.2, C('douce')], [1.16, 1.32, C('classique')]] },
    { id: 'ar-pulse',       cat: 'combo', nom: 'Pulse',              desc: 'Petite pulsation calée sur un beat.',                  cles: [[0, 1], [0.15, 1.07, [0.5, 0, 0.3, 1]], [0.42, 1, C('douce')]] },
    { id: 'ar-rebond',      cat: 'combo', nom: 'Rebond',             desc: 'Dépasse un peu sa cible puis s’y pose.',               cles: [[0, 1], [0.35, 1.28, C('classique')], [0.7, 1.22, C('douce')]] },
    { id: 'ar-respiration', cat: 'combo', nom: 'Respiration',        desc: 'Avance et recule lentement, comme une respiration.',  cles: [[0, 1], [1.5, 1.08, C('cinema')], [3.0, 1, C('cinema')]] },
    { id: 'ar-crash',       cat: 'combo', nom: 'Crash zoom',         desc: 'Fonce sur le sujet, tient, puis recule en douceur.',  cles: [[0, 1], [0.22, 1.5, [0.7, 0, 0.1, 1]], [0.8, 1.5, C('douce')], [1.4, 1, C('soyeuse')]] },
  ];

  const CATEGORIES = { in: 'Zoom in', out: 'Zoom out', combo: 'Aller-retour & combos' };

  // ---------- Bézier cubique normalisée (comme CSS cubic-bezier) ----------
  function bezierEase(e, x) {
    const [x1, y1, x2, y2] = e;
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const sx = (t) => ((ax * t + bx) * t + cx) * t;
    const dsx = (t) => (3 * ax * t + 2 * bx) * t + cx;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const d = dsx(t);
      if (Math.abs(d) < 1e-6) break;
      const nt = t - (sx(t) - x) / d;
      if (nt < 0 || nt > 1) break;
      t = nt;
    }
    // bisection de sécurité
    if (Math.abs(sx(t) - x) > 1e-5) {
      let lo = 0, hi = 1; t = x;
      for (let i = 0; i < 40; i++) { const v = sx(t); if (v < x) lo = t; else hi = t; t = (lo + hi) / 2; }
    }
    return ((ay * t + by) * t + cy) * t;
  }

  function duree(p) { return p.cles[p.cles.length - 1][0]; }

  // Valeur d'une piste à l'instant t (secondes). `valeurs` permet de réutiliser les temps des clés.
  function valeurA(cles, t, valeurs) {
    const v = (i) => (valeurs ? valeurs[i] : cles[i][1]);
    if (t <= cles[0][0]) return v(0);
    for (let i = 1; i < cles.length; i++) {
      const [t1] = cles[i];
      if (t <= t1) {
        const t0 = cles[i - 1][0];
        const e = cles[i][2] || COURBES.douce.e;
        const k = bezierEase(e, (t - t0) / (t1 - t0 || 1));
        return v(i - 1) + (v(i) - v(i - 1)) * k;
      }
    }
    return v(cles.length - 1);
  }

  function echelleA(p, t) { return valeurA(p.cles, t); }
  function angleA(p, t) {
    if (!p.angle) return 0;
    // angle : 2 valeurs (début → fin) suivant la même courbe que le zoom
    const total = duree(p);
    if (p.angle.length === 2) {
      const prog = p.cles.length === 2 ? bezierEase(p.cles[1][2], t / total) : t / total;
      return p.angle[0] + (p.angle[1] - p.angle[0]) * Math.max(0, Math.min(1, prog));
    }
    return valeurA(p.cles, t, p.angle);
  }

  // ---------- Génération Fusion (.setting) ----------
  const fmt = (n) => {
    const s = (Math.round(n * 1e6) / 1e6).toString();
    return s.includes('.') || s.includes('e') ? s : s + '.0';
  };

  // Clés Fusion d'une piste : temps en images, poignées LH/RH depuis la Bézier normalisée.
  function splineFusion(temps, valeurs, courbes) {
    const lignes = [];
    for (let i = 0; i < temps.length; i++) {
      const f = temps[i], v = valeurs[i];
      const parts = [fmt(v)];
      if (i > 0) {
        const f0 = temps[i - 1], v0 = valeurs[i - 1], e = courbes[i];
        parts.push(`LH = { ${fmt(f0 + e[2] * (f - f0))}, ${fmt(v0 + e[3] * (v - v0))} }`);
      }
      if (i < temps.length - 1) {
        const f1 = temps[i + 1], v1 = valeurs[i + 1], e = courbes[i + 1];
        parts.push(`RH = { ${fmt(f + e[0] * (f1 - f))}, ${fmt(v + e[1] * (v1 - v))} }`);
      }
      lignes.push(`\t\t\t\t\t\t[${f}] = { ${parts.join(', ')} }`);
    }
    return lignes.join(',\n');
  }

  function nomFichier(p) {
    const base = (p.nom || p.id).normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/→/g, '-').replace(/[^A-Za-z0-9 _-]+/g, '').replace(/\s+/g, ' ').trim();
    const pre = { in: 'IN', out: 'OUT', combo: 'COMBO', perso: 'PERSO' }[p.cat] || 'ZOOM';
    return `${pre} - ${base}.setting`;
  }

  // pivot : {x, y} en coordonnées écran (y vers le bas, 0..1) ; Fusion a l'origine en bas à gauche.
  function settingFusion(p, fps, pivot) {
    fps = fps || 30;
    const px = pivot ? pivot.x : 0.5, py = pivot ? 1 - pivot.y : 0.5;
    // temps en images entières, strictement croissants
    const temps = [];
    p.cles.forEach((c, i) => {
      let f = Math.round(c[0] * fps);
      if (i > 0 && f <= temps[i - 1]) f = temps[i - 1] + 1;
      temps.push(f);
    });
    const valeurs = p.cles.map((c) => c[1]);
    const courbes = p.cles.map((c) => c[2] || COURBES.douce.e);

    let angleValeurs = null;
    if (p.angle) {
      angleValeurs = p.angle.length === 2
        ? [p.angle[0], ...new Array(p.cles.length - 2).fill(null), p.angle[1]]
        : p.angle.slice();
      if (angleValeurs.includes(null)) {
        angleValeurs = p.cles.map((c) => angleA(p, c[0]));
      }
    }

    const nomGroupe = 'ZoomStudio';
    const T = (n) => '\t'.repeat(n);
    let txt = '';
    txt += `{\n${T(1)}Tools = ordered() {\n`;
    txt += `${T(2)}${nomGroupe} = GroupOperator {\n`;
    txt += `${T(3)}CtrlWZoom = false,\n`;
    txt += `${T(3)}CustomData = { ZoomStudio = { Preset = "${p.id}", Fps = ${fps} } },\n`;
    txt += `${T(3)}Inputs = ordered() {\n`;
    txt += `${T(4)}MainInput1 = InstanceInput { SourceOp = "Zoom", Source = "Input" },\n`;
    txt += `${T(4)}Input1 = InstanceInput { SourceOp = "Zoom", Source = "Pivot", Name = "Point de zoom" },\n`;
    txt += `${T(4)}Input2 = InstanceInput { SourceOp = "Zoom", Source = "MotionBlur", Name = "Flou de mouvement", Default = 1 },\n`;
    txt += `${T(4)}Input3 = InstanceInput { SourceOp = "Zoom", Source = "Quality", Name = "Qualité du flou", Default = 6 },\n`;
    txt += `${T(4)}Input4 = InstanceInput { SourceOp = "Zoom", Source = "ShutterAngle", Name = "Obturateur", Default = 180 },\n`;
    txt += `${T(4)}Input5 = InstanceInput { SourceOp = "Zoom", Source = "Edges", Name = "Bords", Default = 3 },\n`;
    txt += `${T(3)}},\n`;
    txt += `${T(3)}Outputs = {\n${T(4)}MainOutput1 = InstanceOutput { SourceOp = "Zoom", Source = "Output" }\n${T(3)}},\n`;
    txt += `${T(3)}ViewInfo = GroupInfo { Pos = { 0, 0 } },\n`;
    txt += `${T(3)}Tools = ordered() {\n`;
    txt += `${T(4)}Zoom = Transform {\n`;
    txt += `${T(5)}CtrlWZoom = false,\n`;
    txt += `${T(5)}Inputs = {\n`;
    txt += `${T(6)}Size = Input { SourceOp = "ZoomTaille", Source = "Value" },\n`;
    if (angleValeurs) txt += `${T(6)}Angle = Input { SourceOp = "ZoomAngle", Source = "Value" },\n`;
    txt += `${T(6)}Pivot = Input { Value = { ${fmt(px)}, ${fmt(py)} } },\n`;
    txt += `${T(6)}Center = Input { Value = { ${fmt(px)}, ${fmt(py)} }, Expression = "Pivot" },\n`;
    txt += `${T(6)}Edges = Input { Value = 3 },\n`;
    txt += `${T(6)}MotionBlur = Input { Value = 1 },\n`;
    txt += `${T(6)}Quality = Input { Value = 6 },\n`;
    txt += `${T(6)}ShutterAngle = Input { Value = 180 },\n`;
    txt += `${T(6)}Input = Input { SourceOp = "", Source = "" },\n`;
    txt += `${T(5)}},\n`;
    txt += `${T(5)}ViewInfo = OperatorInfo { Pos = { 0, 0 } },\n`;
    txt += `${T(4)}},\n`;
    txt += `${T(4)}ZoomTaille = BezierSpline {\n`;
    txt += `${T(5)}SplineColor = { Red = 20, Green = 80, Blue = 255 },\n`;
    txt += `${T(5)}NameSet = true,\n`;
    txt += `${T(5)}KeyFrames = {\n${splineFusion(temps, valeurs, courbes)}\n${T(5)}}\n`;
    txt += `${T(4)}},\n`;
    if (angleValeurs) {
      txt += `${T(4)}ZoomAngle = BezierSpline {\n`;
      txt += `${T(5)}SplineColor = { Red = 120, Green = 160, Blue = 255 },\n`;
      txt += `${T(5)}NameSet = true,\n`;
      txt += `${T(5)}KeyFrames = {\n${splineFusion(temps, angleValeurs, courbes)}\n${T(5)}}\n`;
      txt += `${T(4)}},\n`;
    }
    txt += `${T(3)}},\n`;
    txt += `${T(2)}}\n`;
    txt += `${T(1)}},\n${T(1)}ActiveTool = "${nomGroupe}"\n}\n`;
    // la ligne "Input = Input { SourceOp = "" }" n'a pas lieu d'être : on la retire (l'entrée est reliée par MainInput1)
    return txt.replace(/\n\t+Input = Input \{ SourceOp = "", Source = "" \},/, '');
  }

  return { COURBES, CATALOGUE, CATEGORIES, bezierEase, duree, echelleA, angleA, valeurA, settingFusion, nomFichier };
});
