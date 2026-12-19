// Zoom Studio — application de bureau (Electron)
// Permet le vrai glisser-déposer d'un fichier (son ou zoom) depuis le studio vers la timeline de DaVinci Resolve.
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const RACINE = path.join(__dirname, '..', 'studio');
const SONS = path.join(RACINE, 'sons');
const SUPPORT = process.platform === 'darwin'
  ? path.join(os.homedir(), 'Library', 'Application Support', 'Blackmagic Design', 'DaVinci Resolve', 'Fusion')
  : path.join(process.env.APPDATA || '', 'Blackmagic Design', 'DaVinci Resolve', 'Support', 'Fusion');
const EFFETS = path.join(SUPPORT, 'Templates', 'Edit', 'Effects', 'Zoom Studio');
const GLISSES = path.join(os.tmpdir(), 'Zoom Studio');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.wav': 'audio/wav', '.png': 'image/png', '.svg': 'image/svg+xml' };

const nomSur = (n) => { let s = path.basename(String(n)).replace(/[\\/:*?"<>|]/g, ''); return s.endsWith('.setting') ? s : s + '.setting'; };
function installer(fichiers) {
  fs.mkdirSync(EFFETS, { recursive: true });
  for (const f of fichiers) fs.writeFileSync(path.join(EFFETS, nomSur(f.nom)), f.contenu, 'utf8');
  return fichiers.length;
}

// ---------------------------------------------------------------- serveur local (même API que serveur.ps1)
function serveur() {
  return new Promise((ok) => {
    const s = http.createServer((req, res) => {
      const json = (o, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
      const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (url === '/api/etat') {
        const installes = fs.existsSync(EFFETS) ? fs.readdirSync(EFFETS).filter((f) => f.endsWith('.setting')) : [];
        return json({ ok: true, dossier: EFFETS, installes, bureau: true });
      }
      if (req.method === 'POST' && url.startsWith('/api/')) {
        let corps = '';
        req.on('data', (c) => { corps += c; });
        req.on('end', () => {
          try {
            const o = corps ? JSON.parse(corps) : {};
            if (url === '/api/installer') return json({ ok: true, n: installer(o.fichiers || []), dossier: EFFETS });
            if (url === '/api/ouvrir-sons') { shell.openPath(SONS); return json({ ok: true }); }
            json({ ok: false }, 404);
          } catch (e) { json({ ok: false, erreur: String(e) }, 500); }
        });
        return;
      }
      const fichier = path.normalize(path.join(RACINE, url === '/' ? 'index.html' : url));
      if (!fichier.startsWith(RACINE) || !fs.existsSync(fichier) || !fs.statSync(fichier).isFile()) { res.writeHead(404); return res.end('Introuvable'); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(fichier).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(fichier).pipe(res);
    });
    // port fixe : l'application et le plugin partagent ainsi « Mes zooms » et la cadence
    s.once('error', () => s.listen(0, '127.0.0.1', () => ok(s.address().port)));
    s.listen(8766, '127.0.0.1', () => ok(s.address().port));
  });
}

// ---------------------------------------------------------------- glisser-déposer vers DaVinci
const icones = new Map();
async function icone(fichier) {
  const ext = path.extname(fichier);
  if (!icones.has(ext)) icones.set(ext, await app.getFileIcon(fichier, { size: 'normal' }));
  return icones.get(ext);
}
// un son : on glisse le vrai fichier WAV du studio
ipcMain.on('glisser-son', async (e, relatif) => {
  const fichier = path.normalize(path.join(SONS, relatif));
  if (!fichier.startsWith(SONS) || !fs.existsSync(fichier)) return;
  e.sender.startDrag({ file: fichier, icon: await icone(fichier) });
});
// un zoom : on l'installe dans les effets de DaVinci et on glisse son fichier .setting
ipcMain.on('glisser-zoom', async (e, { nom, contenu }) => {
  installer([{ nom, contenu }]);
  fs.mkdirSync(GLISSES, { recursive: true });
  const fichier = path.join(GLISSES, nomSur(nom));
  fs.writeFileSync(fichier, contenu, 'utf8');
  e.sender.startDrag({ file: fichier, icon: await icone(path.join(SONS, 'sons.json')) });
});
ipcMain.on('au-dessus', (e, oui) => BrowserWindow.fromWebContents(e.sender)?.setAlwaysOnTop(!!oui, 'floating'));

// ---------------------------------------------------------------- fenêtres
// « plugin » : petite fenêtre au-dessus de DaVinci (zooms | sons) ; « application » : le studio complet.
let port = 0;
const fenetres = {};
function ouvrir(mode) {
  if (fenetres[mode] && !fenetres[mode].isDestroyed()) { fenetres[mode].show(); fenetres[mode].focus(); return; }
  const plugin = mode === 'plugin';
  const f = new BrowserWindow({
    width: plugin ? 560 : 1180, height: plugin ? 620 : 780,
    minWidth: plugin ? 380 : 900, minHeight: plugin ? 320 : 600,
    backgroundColor: '#ffffff', title: plugin ? 'Zoom Studio' : 'Zoom Studio — application', autoHideMenuBar: true,
    alwaysOnTop: plugin,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true },
  });
  if (plugin) f.setAlwaysOnTop(true, 'floating');
  f.loadURL(`http://127.0.0.1:${port}/${plugin ? 'mini.html' : ''}`);
  fenetres[mode] = f;
}
const modeDemande = (argv) => (argv.includes('--plugin') ? 'plugin' : 'application');
ipcMain.on('ouvrir-application', () => ouvrir('application'));

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => ouvrir(modeDemande(argv)));
  app.whenReady().then(async () => {
    port = await serveur();
    ouvrir(modeDemande(process.argv));
  });
  app.on('window-all-closed', () => app.quit());
}
