// main.js
const { app, BrowserWindow, ipcMain, dialog, nativeImage } = require('electron');
const path = require('path');
const fsp = require('fs/promises');
const fs = require('fs');

async function createWindow() {
  const iconPath = resolveIconPath();
  const win = new BrowserWindow({
    width: 1300,
    height: 950,
    resizable: false,
    show: false,
    icon: iconPath,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true
    }
  });

  win.once('ready-to-show', () => win.show());

  // ✅ Charge ton HTML local directement, plus besoin de serveur
  const indexPath = path.join(__dirname, 'public', 'index.html');
  console.log('Chargement direct de:', indexPath);
  win.loadFile(indexPath);
}

app.whenReady().then(() => {
  console.log('🚀 Application prête, ouverture de la fenêtre...');
  const iconPath = resolveIconPath();

  if (process.platform === 'darwin' && iconPath) {
    const dockIcon = nativeImage.createFromPath(iconPath);
    if (!dockIcon.isEmpty()) app.dock.setIcon(dockIcon);
  }

  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });

  // Export / import (inchangé)
  ipcMain.handle('export-state', async (_event, payload) => {
    const win = BrowserWindow.getFocusedWindow();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const defaultPath = path.join(app.getPath('documents'), `fm_lineup_${timestamp}.json`);
    const { canceled, filePath } = await dialog.showSaveDialog(win, {
      title: 'Exporter une sauvegarde',
      defaultPath,
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (canceled || !filePath) return { canceled: true };
    await fsp.writeFile(filePath, JSON.stringify(payload, null, 2), 'utf-8');
    return { canceled: false, filePath };
  });

  ipcMain.handle('import-state', async () => {
    const win = BrowserWindow.getFocusedWindow();
    const { canceled, filePaths } = await dialog.showOpenDialog(win, {
      title: 'Importer une sauvegarde',
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile']
    });
    if (canceled || !filePaths?.length) return null;
    const raw = await fsp.readFile(filePaths[0], 'utf-8');
    return JSON.parse(raw);
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

function resolveIconPath() {
  const candidates = [
    path.join(__dirname, 'resources', 'icon.icns'),
    path.join(__dirname, 'public', 'icon', 'FP.png')
  ];
  return candidates.find(candidate => fs.existsSync(candidate));
}
