const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('zs', {
  bureau: true,
  glisserSon: (relatif) => ipcRenderer.send('glisser-son', relatif),
  glisserZoom: (nom, contenu) => ipcRenderer.send('glisser-zoom', { nom, contenu }),
  auDessus: (oui) => ipcRenderer.send('au-dessus', oui),
  ouvrirApplication: () => ipcRenderer.send('ouvrir-application'),
});
