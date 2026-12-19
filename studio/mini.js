/* Zoom Studio — plugin compact : on prend, on glisse sur la timeline */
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
  const BLEU = '#0a47ff', DOUX = '#8eabff', VOILE = '#f0f4ff';
  const fps = Number(localStorage.getItem('zs.fps')) || 30;
  const nf = (n, d = 2) => n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
  let sons = { categories: {}, sons: [] };
  let filtreZ = 'tout', filtreS = 'tout', recherche = '';
  let audio = null, lecture = null, boutonLecture = null;

  function prepare(canvas) {
    const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(r.width * dpr); canvas.height = Math.round(r.height * dpr);
    const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: r.width, h: r.height };
  }
  function pied(msg, ok) { const p = $('#pied'); p.textContent = msg; p.classList.toggle('ok', !!ok); }

  // glisser : le vrai fichier part vers DaVinci (rien n'est téléchargé)
  function glissable(li, lancer, nom) {
    li.draggable = true;
    li.addEventListener('dragstart', (e) => {
      e.preventDefault();
      if (!window.zs) { pied('Ouvre Zoom Studio depuis DaVinci pour glisser.'); return; }
      lancer();
      pied(`« ${nom} » : lâche-le sur ta timeline.`, true);
    });
  }
  const correspond = (...txt) => !recherche || txt.join(' ').toLowerCase().includes(recherche);

  // ---------------------------------------------------------------- zooms
  function lirePerso() { try { return JSON.parse(localStorage.getItem('zs.perso') || '[]'); } catch (_) { return []; } }
  function miniCourbe(canvas, p) {
    const { ctx, w, h } = prepare(canvas);
    const d = Z.duree(p), v = p.cles.map((c) => c[1]);
    const lo = Math.min(1, ...v), hi = Math.max(1, ...v), r = hi - lo || 0.1;
    ctx.fillStyle = VOILE; ctx.fillRect(0, 0, w, h);
    ctx.beginPath();
    for (let k = 0; k <= 40; k++) {
      const x = 3 + (w - 6) * k / 40, y = h - 3 - (Z.echelleA(p, d * k / 40) - lo) / r * (h - 6);
      k ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.strokeStyle = BLEU; ctx.lineWidth = 1.6; ctx.stroke();
  }
  function rendreZooms() {
    const cats = { ...Z.CATEGORIES, perso: 'Mes zooms' };
    const f = $('#filtres-zooms');
    if (!f.children.length) {
      [['tout', 'Tout'], ['in', 'In'], ['out', 'Out'], ['combo', 'Combos'], ['perso', 'Mes zooms']].forEach(([k, n]) => {
        const b = document.createElement('button'); b.className = 'puce' + (k === 'tout' ? ' actif' : ''); b.textContent = n;
        b.addEventListener('click', () => { filtreZ = k; [...f.children].forEach((x) => x.classList.toggle('actif', x === b)); rendreZooms(); });
        f.appendChild(b);
      });
    }
    const tous = Z.CATALOGUE.concat(lirePerso().map((p) => ({ ...p, cat: 'perso' })));
    const ul = $('#zooms'); ul.innerHTML = '';
    let n = 0;
    Object.entries(cats).forEach(([cat, nom]) => {
      if (filtreZ !== 'tout' && filtreZ !== cat) return;
      const liste = tous.filter((p) => p.cat === cat && correspond(p.nom, p.desc, nom));
      if (!liste.length) return;
      const g = document.createElement('li'); g.className = 'groupe'; g.textContent = nom; ul.appendChild(g);
      liste.forEach((p) => {
        const li = document.createElement('li'); li.className = 'item';
        const max = Math.max(...p.cles.map((c) => c[1]));
        li.innerHTML = '<canvas></canvas><div class="txt"><b></b><small></small></div>';
        $('b', li).textContent = p.nom;
        $('small', li).textContent = `${nf(Z.duree(p))} s · ${Math.round(max * 100)} %`;
        li.title = p.desc || p.nom;
        glissable(li, () => window.zs.glisserZoom(Z.nomFichier(p), Z.settingFusion(p, fps, null)), p.nom);
        ul.appendChild(li); n++;
        requestAnimationFrame(() => miniCourbe($('canvas', li), p));
      });
    });
    if (!n) ul.innerHTML = '<li class="vide">Aucun zoom ne correspond.</li>';
  }

  // ---------------------------------------------------------------- sons
  const chemin = (s) => `sons/${s.fichier.split('/').map(encodeURIComponent).join('/')}`;
  const buffers = new Map();
  async function buffer(s) {
    if (!buffers.has(s.id)) {
      audio = audio || new AudioContext();
      const b = await audio.decodeAudioData(await (await fetch(chemin(s))).arrayBuffer());
      buffers.set(s.id, b);
    }
    return buffers.get(s.id);
  }
  async function ecouter(s, bouton) {
    if (lecture) { try { lecture.stop(); } catch (_) {} }
    if (boutonLecture === bouton && bouton.classList.contains('actif')) { bouton.classList.remove('actif'); boutonLecture = null; return; }
    boutonLecture?.classList.remove('actif');
    const b = await buffer(s); audio.resume();
    lecture = audio.createBufferSource(); lecture.buffer = b; lecture.connect(audio.destination); lecture.start();
    bouton.classList.add('actif'); boutonLecture = bouton;
    lecture.onended = () => bouton.classList.remove('actif');
  }
  function onde(canvas, s) {
    buffer(s).then((b) => {
      const { ctx, w, h } = prepare(canvas);
      const d = b.getChannelData(0), n = 40, pas = Math.floor(d.length / n);
      ctx.fillStyle = DOUX;
      for (let i = 0; i < n; i++) {
        let m = 0; for (let j = i * pas; j < (i + 1) * pas; j += 8) m = Math.max(m, Math.abs(d[j]));
        const a = Math.max(0.5, m * (h / 2 - 1));
        ctx.fillRect(i * w / n, h / 2 - a, Math.max(1, w / n - 0.6), a * 2);
      }
    }).catch(() => {});
  }
  function rendreSons() {
    const f = $('#filtres-sons');
    if (!f.children.length) {
      [['tout', 'Tout'], ...Object.entries(sons.categories)].forEach(([k, n]) => {
        const b = document.createElement('button'); b.className = 'puce' + (k === 'tout' ? ' actif' : '');
        { const t = n.replace('Whooshs ', '').replace(' whooshs', '').replace(' (au cas où)', ''); b.textContent = t.charAt(0).toUpperCase() + t.slice(1); }
        b.addEventListener('click', () => { filtreS = k; [...f.children].forEach((x) => x.classList.toggle('actif', x === b)); rendreSons(); });
        f.appendChild(b);
      });
    }
    const ul = $('#sons'); ul.innerHTML = '';
    let n = 0;
    Object.entries(sons.categories).forEach(([cat, nom]) => {
      if (filtreS === 'tout' ? cat === 'surplus' && !recherche : filtreS !== cat) return;
      const liste = sons.sons.filter((s) => s.cat === cat && correspond(s.nom, nom));
      if (!liste.length) return;
      const g = document.createElement('li'); g.className = 'groupe'; g.textContent = nom; ul.appendChild(g);
      liste.forEach((s) => {
        const li = document.createElement('li'); li.className = 'item';
        li.innerHTML = '<button class="jouer" aria-label="Écouter"><svg viewBox="0 0 24 24"><path d="M7 4.5v15l12.5-7.5z" fill="currentColor"/></svg></button><div class="txt"><b></b><small></small></div><canvas class="onde"></canvas>';
        $('b', li).textContent = s.nom;
        $('small', li).textContent = `${nf(s.duree, 1)} s`;
        $('.jouer', li).addEventListener('click', (e) => { e.stopPropagation(); ecouter(s, e.currentTarget); });
        $('.jouer', li).draggable = false;
        glissable(li, () => window.zs.glisserSon(s.fichier), s.nom);
        ul.appendChild(li); n++;
        const c = $('.onde', li);
        new IntersectionObserver((ent, obs) => { if (ent[0].isIntersecting) { onde(c, s); obs.disconnect(); } }).observe(c);
      });
    });
    if (!n) ul.innerHTML = '<li class="vide">Aucun son ne correspond.</li>';
  }

  // ---------------------------------------------------------------- en-tête
  $('#recherche').addEventListener('input', (e) => { recherche = e.target.value.trim().toLowerCase(); rendreZooms(); rendreSons(); });
  if (window.zs) {
    window.zs.auDessus(true);
    $('#au-dessus').addEventListener('change', (e) => window.zs.auDessus(e.target.checked));
    $('#app-complete').addEventListener('click', () => window.zs.ouvrirApplication());
  } else {
    $('#app-complete').addEventListener('click', () => { location.href = 'index.html'; });
  }
  window.addEventListener('storage', () => rendreZooms()); // un zoom enregistré dans l'application apparaît ici

  (async () => {
    rendreZooms();
    try { sons = await chargerSons(); } catch (_) { /* hors serveur */ }
    rendreSons();
    pied(`Glisse un zoom ou un son sur ta timeline. Zooms réglés pour ${fps} i/s.`);
  })();
})();
