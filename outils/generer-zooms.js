// Génère les 30 effets Fusion dans zoom-studio/effets/ (usage : node generer-zooms.js [fps])
const fs = require('fs');
const path = require('path');
const Z = require('../studio/zoomlib.js');

const fps = Number(process.argv[2]) || 30;
const sortie = path.join(__dirname, '..', 'effets');
fs.mkdirSync(sortie, { recursive: true });
for (const f of fs.readdirSync(sortie)) if (f.endsWith('.setting')) fs.unlinkSync(path.join(sortie, f));

for (const p of Z.CATALOGUE) {
  // contrôle qualité : aucun segment ne démarre ou ne finit avec de la vitesse
  p.cles.slice(1).forEach((c, i) => {
    const e = c[2];
    if (e[1] !== 0 || e[3] !== 1) throw new Error(`${p.id} segment ${i + 1} : départ ou arrivée sec`);
  });
  fs.writeFileSync(path.join(sortie, Z.nomFichier(p)), Z.settingFusion(p, fps), 'utf8');
}
console.log(`${Z.CATALOGUE.length} effets générés à ${fps} i/s dans ${sortie}`);
