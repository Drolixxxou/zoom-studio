# Zoom Studio pour DaVinci Resolve

Des zooms in et out fluides, faits par un monteur, et une bibliothèque de whooshs. Tu glisses le tout directement sur ta timeline DaVinci Resolve.
Marche avec **DaVinci Resolve gratuit** et **Studio**, sur **Windows** et **macOS**.

Zoom Studio existe en deux formats :

| Le **plugin** : petit, au-dessus de DaVinci | L'**application** : le studio complet |
|---|---|
| ![Plugin Zoom Studio](docs/plugin.png) | ![Application Zoom Studio](docs/application.png) |
| Deux colonnes qui défilent : **zooms** et **whooshs**. Tu prends, tu glisses sur la timeline. | Aperçu en direct, **courbe de zoom modifiable**, cadence, calage du whoosh sur le zoom. Idéal sur un deuxième écran. |

---

## Ce qu'il y a dedans

### 30 zooms qui ne démarrent jamais sec
Chaque zoom accélère puis freine : la vitesse est nulle au départ et à l'arrivée, comme chez les bons monteurs.
Les zooms sont des effets Fusion à courbes de Bézier, avec **flou de mouvement** et **point de zoom** réglable (sur un visage par exemple).

- **Zoom in (12)** : Douceur, Classique YouTube, Court → long, Punch doux, Punch fort, Soyeux, Cinéma lent, Ken Burns, Dramatique, Plongée visage, Crescendo, Twist.
- **Zoom out (10)** : Recul doux, Classique out, Court → long out, Punch out, Soyeux out, Cinéma lent out, Ken Burns out, Grande révélation, Dézoom dramatique, Twist out.
- **Combos (8)** : Aller-retour punch, Emphase mot, Double marche, Triple marche, Pulse, Rebond, Respiration, Crash zoom.

### Un éditeur de courbe (application)
Glisse les points et les poignées pour régler ton zoom. Un graphe de vitesse montre la montée et la descente. Des formes toutes prêtes sont disponibles : Douce, Classique, Court → long, Crescendo, Cinéma…
L'option **Jamais de départ sec** est cochée par défaut : elle garde la vitesse à zéro au départ et à l'arrivée de chaque segment.
Clique sur **Envoyer ce zoom dans DaVinci**, et ton zoom rejoint les autres.

### Des whooshs et des sons
- **Souffles** : Whoosh aérien, Souffle inversé.
- **Surplus** : 28 sons synthétisés (whooshs, risers, impacts, pops, glitchs).
- **Tes propres whooshs** : ajoute tes packs. Voir [Ajouter tes whooshs](#ajouter-tes-whooshs).

Dans l'application, quand tu choisis un son, il se cale tout seul sur le moment le plus rapide du zoom. Zoom Studio te dit où le poser, par exemple « 7 images avant le zoom ».

---

## Télécharger

**Option 1 : avec Git**
```bash
git clone https://github.com/Drolixxxou/zoom-studio.git
```

**Option 2 : sans Git**
Sur la page GitHub, clique sur **Code › Download ZIP**, puis dézippe le dossier là où tu veux le garder (par exemple dans `Documents`).

> Garde le dossier au même endroit après l'installation : DaVinci va chercher le plugin dedans. Si tu le déplaces, relance l'installation.

## Prérequis

- **DaVinci Resolve** 18 ou plus récent (gratuit ou Studio). Lance-le au moins une fois avant d'installer.
- **[Node.js](https://nodejs.org)** (version LTS). Il sert à installer la petite application du plugin.
- Seulement pour ajouter tes propres sons : **Python 3** avec `numpy` (`pip install numpy`) et **[ffmpeg](https://ffmpeg.org)**.

---

## Installer sur Windows

1. Ouvre **PowerShell** dans le dossier `zoom-studio` : clic droit dans le dossier › *Ouvrir dans le terminal*.
2. Lance :
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\installer.ps1 -Fps 30
   ```
   Remplace `30` par la cadence de tes timelines (`24`, `25`, `30`, `50` ou `60`).
3. **Redémarre DaVinci Resolve.**

L'installation met en place :
- les 30 zooms dans `%APPDATA%\Blackmagic Design\DaVinci Resolve\Support\Fusion\Templates\Edit\Effects\Zoom Studio` ;
- les scripts du menu **Workspace › Scripts** ;
- un raccourci **Zoom Studio** sur le bureau, qui ouvre l'application.

## Installer sur macOS

1. Ouvre le **Terminal** dans le dossier `zoom-studio` : clic droit sur le dossier › *Nouveau terminal au dossier*.
2. Lance :
   ```bash
   chmod +x installer.sh lancer.sh
   ./installer.sh 30
   ```
3. **Redémarre DaVinci Resolve.**

Les zooms vont dans `~/Library/Application Support/Blackmagic Design/DaVinci Resolve/Fusion/Templates/Edit/Effects/Zoom Studio`.
Au premier lancement, macOS peut bloquer l'application. Dans ce cas, va dans *Réglages Système › Confidentialité et sécurité* et clique sur **Ouvrir quand même**.

---

## Utiliser

### Le plugin (dans DaVinci)
**Workspace › Scripts › Zoom Studio (plugin)**

Une petite fenêtre s'ouvre au-dessus de DaVinci, avec les **zooms** à gauche et les **whooshs et sons** à droite.
- **Un son** : glisse-le sur ta timeline, comme un fichier depuis l'explorateur. Le bouton ▶ sert à l'écouter avant.
- **Un zoom** : glisse-le sur ta timeline. Si DaVinci ne l'accepte pas en glisser-déposer, il est de toute façon dans **Effects › Zoom Studio** (voir plus bas).
- **La barre de recherche** filtre les deux colonnes en même temps.
- **« Au-dessus »** garde la fenêtre devant DaVinci.

### L'application (grand écran)
**Workspace › Scripts › Zoom Studio (application)**, ou le raccourci sur le bureau.

- **Tester un zoom** : choisis-le, regarde-le dans le moniteur, et dépose une capture de ta vidéo pour tester dessus.
- **Choisir où zoomer** : glisse le point bleu.
- **Modifier la courbe** : utilise la durée et l'intensité, puis **Enregistrer dans Mes zooms**. Il apparaît aussi dans le plugin.
- **Envoyer ce zoom dans DaVinci** : l'installe dans les effets. Ou glisse **Glisse ce zoom sur ta timeline**.

### Les zooms dans DaVinci
Page **Montage › Effects › Zoom Studio** : glisse un zoom sur un clip.
- **Le zoom démarre au début du clip.** Coupe le clip (touche **B**) à l'endroit où tu veux que le zoom parte.
- **Dans l'Inspecteur**, tu peux régler :
  - **Point de zoom** ;
  - **Flou de mouvement** (activé par défaut) ;
  - **Qualité du flou** ;
  - **Obturateur** ;
  - **Bords**.
- **Pour retoucher la courbe dans DaVinci**, ouvre l'effet dans Fusion. C'est la spline *ZoomTaille* du Spline Editor.

### Tous les sons dans le Media Pool
**Workspace › Scripts › Zoom Studio - Importer les sons** les range dans le chutier **Zoom Studio - Sons**.
Astuce : glisse ce chutier dans tes **Power Bins** (*View › Show Power Bins*). Tes whooshs seront alors disponibles dans tous tes projets.

---

## Ajouter tes whooshs

1. Range tes sons dans `mes-sons-sources/`, avec un sous-dossier par catégorie :
   ```
   mes-sons-sources/
   ├── Whooshs courts/
   ├── Gros whooshs/
   └── Whooshs digitaux/
   ```
2. Lance :
   ```bash
   python outils/organiser-sons.py
   ```
   Les sons sont convertis en WAV 48 kHz 24 bits, et le silence est retiré au début et à la fin. Ils apparaissent **en premier** dans le plugin et l'application.

Tes sons restent sur ton ordinateur : `.gitignore` les exclut du dépôt.

## Changer la cadence

Les zooms sont réglés en images. Prends la **même cadence que ta timeline** :
- **Avec l'installateur** : relance-le avec la bonne valeur (`-Fps 25` sur Windows, `./installer.sh 25` sur macOS).
- **Depuis l'application** : choisis la cadence en haut, puis clique sur **Installer les 30 zooms**.

## Dépannage

| Problème | Solution |
|---|---|
| Je ne vois pas les zooms ni les scripts | Redémarre DaVinci. Vérifie que l'installation n'a pas affiché d'erreur. |
| Le zoom va trop vite ou trop lentement | La cadence ne correspond pas à ta timeline : voir [Changer la cadence](#changer-la-cadence). |
| Le plugin ne s'ouvre pas | Vérifie que Node.js est installé, puis relance l'installateur : il installe l'application. |
| Je vois du noir sur les bords | Laisse **Bords** sur *Mirror* dans l'Inspecteur, ou augmente un peu le zoom. |

---

## Structure du projet

```
zoom-studio/
├── app/                  application de bureau Electron (plugin + application, glisser-déposer)
├── studio/               interface (index.html = application, mini.html = plugin)
│   ├── zoomlib.js        catalogue des zooms, courbes de Bézier, génération Fusion (.setting)
│   └── sons/             whooshs et sons (sons.json, surplus/, mes-sons/)
├── effets/               les 30 effets Fusion générés
├── outils/
│   ├── generer-zooms.js  régénère les effets : node outils/generer-zooms.js 25
│   ├── fabriquer-sons.py synthétise les sons maison
│   └── organiser-sons.py range la bibliothèque (tes sons d'abord)
├── installer.ps1 / installer.sh   installation Windows / macOS
├── lancer.cmd / lancer.sh         ouvre le plugin ou l'application
└── serveur.ps1           version navigateur du studio (sans glisser-déposer)
```

## Comment c'est fait

- **Les zooms.** Ce sont des macros Fusion : un nœud `Transform` dont la taille suit une `BezierSpline`. Les poignées viennent de courbes `cubic-bezier(x1, 0, x2, 1)` : `y1 = 0` et `y2 = 1` garantissent une vitesse nulle aux extrémités. Le centre suit le pivot, pour que le point de zoom reste fixe.
- **Le glisser-déposer.** La version gratuite de DaVinci n'accepte pas les panneaux intégrés (« Workflow Integrations », réservés à Studio). Zoom Studio est donc une petite application Electron lancée depuis le menu **Workspace › Scripts**. Elle fait un vrai glisser-déposer de fichier (`startDrag`), comme l'explorateur.

## Licence

Code et sons maison sous licence [MIT](LICENSE). Les sons que tu ajoutes restent soumis à leur propre licence.
