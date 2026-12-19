'use strict';
const { app, BrowserWindow, ipcMain, shell, dialog, Menu, ShareMenu, nativeImage, clipboard } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { createLibraryStore, validateLibrary, readLibrary, httpUrl, parseCapture } = require('./library.cjs');
const { getMetadata, getSharePreview } = require('./metadata.cjs');
const { createSource } = require('./update-source.cjs');
const { createUpdater } = require('./updater.cjs');
const { createSync, syncFolder } = require('./sync.cjs');
const { claimProfile } = require('./profile.cjs');
const { createSharing, validateShareFile } = require('./share-system.cjs');
const { createMailer } = require('./mail.cjs');
require('../dist/mail-preview.js');

const indexPath = path.resolve(__dirname, '../dist/index.html');
const indexUrl = pathToFileURL(indexPath).href;
let mainWindow;
let store;
let sharing;
let compose;
let pendingCapture = null;
let metadataInFlight = 0;
let updater;
let syncing = Promise.resolve();
let shutdown = 'running';
const version = app.isPackaged ? app.getVersion() : require('../package.json').version;

function capture(raw) {
  const value = parseCapture(raw);
  if (!value) return;
  if (!mainWindow && app.isReady() && store) {
    pendingCapture = value;
    createWindow();
    return;
  }
  if (!mainWindow || mainWindow.webContents.isLoading()) pendingCapture = value;
  else mainWindow.webContents.send('curio:capture', value);
  if (mainWindow) { if (mainWindow.isMinimized()) mainWindow.restore(); mainWindow.show(); mainWindow.focus(); }
}
function external(raw) {
  try { const url = httpUrl(raw); shell.openExternal(url.href).catch(() => {}); } catch { /* Do not send other protocols to the OS. */ }
}
function assertSender(event) {
  if (!mainWindow || event.sender !== mainWindow.webContents || event.senderFrame !== mainWindow.webContents.mainFrame || event.senderFrame.url.split(/[?#]/)[0] !== indexUrl) {
    throw new Error('This operation is only available to the Mimati window.');
  }
}
function registerHandlers() {
  ipcMain.handle('curio:sync', (event, action) => {
    assertSender(event);
    const task = syncing.then(async () => {
      if (shutdown !== 'running') return {retry:true};
      if (action === 'state') return store.state();
      if (action === 'scan' || action === 'check') return store.scan(action === 'check');
      if (action === 'apply') return store.apply();
      if (action === 'publish') return store.publish();
      if (action === 'connect') {
        const picker = await dialog.showOpenDialog(mainWindow, {
          title:'Choose a private folder for device sync', properties:['openDirectory', 'createDirectory']
        });
        if (picker.canceled || !picker.filePaths[0]) return store.state();
        const folder = syncFolder(picker.filePaths[0]);
        const choice = await dialog.showMessageBox(mainWindow, {
          type:'question', title:'Sync devices', message:'Merge your entire library with this folder?',
          detail:folder + '\n\nAnyone with access can read and change your links, notes and images, including archived cards. Choose a private folder you control. Mimati saves a local backup first. Changes and deletions will sync across connected devices.',
          buttons:['Connect and merge', 'Cancel'], cancelId:1, defaultId:1
        });
        return choice.response === 0 && shutdown === 'running' ? store.connect(folder) : store.state();
      }
      if (action === 'disconnect') {
        const choice = await dialog.showMessageBox(mainWindow, {
          type:'question', title:'Sync devices', message:'Stop syncing this computer?',
          detail:'Your library stays on this computer. Files already in the sync folder stay there for the other devices.',
          buttons:['Disconnect', 'Cancel'], cancelId:1, defaultId:1
        });
        return choice.response === 0 ? store.disconnect() : store.state();
      }
      throw Error('Unknown sync action.');
    });
    syncing = task.catch(() => {});
    return task;
  });
  ipcMain.handle('curio:share-native', (event, output) => {
    assertSender(event);
    return sharing.native(mainWindow, output);
  });
  ipcMain.handle('curio:prepare-drag', (event, output) => {
    assertSender(event);
    return sharing.prepareDrag(mainWindow, output);
  });
  ipcMain.handle('curio:start-drag', (event, token) => {
    assertSender(event);
    return sharing.startDrag(mainWindow, token);
  });
  ipcMain.handle('curio:cancel-drag', (event, token) => {
    assertSender(event);
    return sharing.cancelDrag(mainWindow, token);
  });
  ipcMain.handle('curio:email-draft', (event, output) => {
    assertSender(event);
    return sharing.withAttachment(mainWindow, output, file => compose(file, output.preview));
  });
  ipcMain.handle('curio:copy-email', (event, preview) => {
    assertSender(event);
    clipboard.write(globalThis.MimatiMail.preview(preview));
  });
  ipcMain.handle('curio:share', async (event, {format, content, title}) => {
    assertSender(event);
    validateShareFile(format, content);
    const result = await dialog.showSaveDialog(mainWindow, {
      title:'Save a copy to share', defaultPath:globalThis.CurioModel.shareFilename(title),
      filters:[{name:'Web page', extensions:['html']}]
    });
    if (result.canceled || !result.filePath) return {canceled:true};
    if (path.extname(result.filePath).toLowerCase() !== '.html') throw Error('Unexpected file extension.');
    await fs.writeFile(result.filePath, content, {mode:0o600});
    return {canceled:false};
  });
  ipcMain.handle('curio:updates', async (event, action) => {
    assertSender(event);
    if (action === 'state') return updater.state();
    if (!app.isPackaged || shutdown !== 'running' || updater.state().status === 'unsupported') return updater.state();
    if (action === 'check') return updater.check();
    if (action === 'disable') return updater.disable();
    if (action === 'enable' && !updater.state().enabled) {
      const {response} = await dialog.showMessageBox(mainWindow, {
        type: 'question', title: 'Mimati updates',
        message: process.platform === 'win32' ? 'Turn on update notifications?' : 'Turn on automatic updates for Mimati?',
        detail: process.platform === 'win32'
          ? 'Mimati checks GitHub for new releases. You choose when to download the ZIP. Quitting Mimati never starts an installer.'
          : 'Mimati downloads updates from GitHub. You choose when to open the Mac installer.',
        buttons: ['Turn on', 'Cancel'], cancelId: 1, defaultId: 1
      });
      if (response === 0 && shutdown === 'running') return updater.enable();
    }
    if (action === 'install' && process.platform === 'darwin' && updater.state().status === 'ready') {
      await updater.openMac();
    }
    return updater.state();
  });
  ipcMain.handle('curio:load', event => { assertSender(event); return store.load(); });
  ipcMain.handle('curio:save', (event, value) => { assertSender(event); return store.save(value); });
  const previewHandler = handler => async (event, raw, cover) => {
    assertSender(event);
    if (metadataInFlight >= 4) throw new Error('Please wait for the other previews to finish.');
    metadataInFlight++;
    try { return await handler(raw, cover); } finally { metadataInFlight--; }
  };
  ipcMain.handle('curio:metadata', previewHandler(getMetadata));
  ipcMain.handle('curio:share-preview', previewHandler(getSharePreview));
  ipcMain.handle('curio:export', async (event, value) => {
    assertSender(event);
    const library = validateLibrary(value);
    const result = await dialog.showSaveDialog(mainWindow, { title: 'Export your Mimati library', defaultPath: `Mimati-backup-${new Date().toISOString().slice(0, 10)}.json`, filters: [{ name: 'Mimati library', extensions: ['json'] }] });
    if (result.canceled || !result.filePath) return { canceled: true };
    await fs.writeFile(result.filePath, JSON.stringify(library, null, 2), { mode: 0o600 });
    return { canceled: false, filePath: result.filePath };
  });
  ipcMain.handle('curio:import', async event => {
    assertSender(event);
    const result = await dialog.showOpenDialog(mainWindow, { title: 'Import a Mimati library', properties: ['openFile'], filters: [{ name: 'Mimati library', extensions: ['json'] }] });
    if (result.canceled || !result.filePaths[0]) return null;
    const library = await readLibrary(result.filePaths[0]);
    if (!library) throw new Error('The selected file could not be read.');
    return library; // The renderer confirms/merges and then calls saveLibrary.
  });
}
function showAbout() {
  // On Mac the app menu is still available after closing the last window.
  if (!mainWindow) createWindow();
  const win = mainWindow;
  if (win.isMinimized()) win.restore();
  win.show();
  const show = () => win.webContents.send('curio:about');
  if (win.webContents.isLoadingMainFrame()) win.webContents.once('did-finish-load', show);
  else show();
}
function createWindow() {
  mainWindow = new BrowserWindow({ width: 1440, height: 950, minWidth: 760, minHeight: 600, backgroundColor: '#f6fbfa', title: 'Mimati', icon: path.resolve(__dirname, '../dist/assets/icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), nodeIntegration: false, contextIsolation: true,
      sandbox: true, webSecurity: true, spellcheck: true, additionalArguments: ['--curio-version=' + version] }
  });
  mainWindow.webContents.setWindowOpenHandler(({ url }) => { external(url); return { action: 'deny' }; });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url.split(/[?#]/)[0] !== indexUrl) { event.preventDefault(); external(url); }
  });
  mainWindow.webContents.on('will-attach-webview', event => event.preventDefault());
  mainWindow.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  mainWindow.webContents.session.setPermissionCheckHandler(() => false);
  mainWindow.webContents.on('did-finish-load', () => { if (pendingCapture) { const value = pendingCapture; pendingCapture = null; mainWindow.webContents.send('curio:capture', value); } });
  mainWindow.on('closed', () => { mainWindow = null; });
  mainWindow.loadFile(indexPath);
  const mac = process.platform === 'darwin';
  const about = { id: 'about-curio', label: 'About Mimati', click: showAbout };
  const template = [
    ...(mac ? [{ label: app.name, submenu: [
      about, { type: 'separator' }, { role: 'services' }, { type: 'separator' },
      { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' },
      { type: 'separator' }, { role: 'quit' }
    ] }] : []),
    { role: 'editMenu' },
    { label: 'View', submenu: [{ role: 'reload' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' },
    ...(!mac ? [{ label: 'Help', submenu: [about] }] : [])
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

const singleInstance = claimProfile(app);
if (!singleInstance) app.quit();
else {
  app.on('second-instance', (_event, argv) => {
    const deepLink = argv.find(arg => arg.startsWith('curio://'));
    if (deepLink) capture(deepLink);
    else if (mainWindow) { mainWindow.show(); mainWindow.focus(); }
  });
  app.on('open-url', (event, url) => { event.preventDefault(); capture(url); });
  app.whenReady().then(() => {
    const directory = app.getPath('userData');
    sharing = createSharing({
      directory, platform:process.platform, ShareMenu,
      dragIcon:nativeImage.createFromPath(path.join(__dirname, '../dist/assets/icon.png')).resize({width:48,height:48}),
      helper:app.isPackaged ? path.join(process.resourcesPath, 'MimatiShare.exe')
        : path.resolve(__dirname, '../windows-share/out/MimatiShare.exe')
    });
    const mac = process.platform === 'darwin';
    const binary = mac ? 'MimatiMail' : 'MimatiMail.exe';
    compose = createMailer({
      platform:process.platform,
      helper:app.isPackaged ? path.join(mac ? path.dirname(process.execPath) : process.resourcesPath, binary)
        : path.resolve(__dirname, mac ? '../mac-mail/out' : '../windows-mail/out', binary)
    });
    store = createSync({directory, store:createLibraryStore(path.join(directory, 'curio-library.json'))});
    updater = createUpdater({
      directory, version,
      source: createSource(), platform: app.isPackaged ? process.platform : 'development',
      openPath: file => shell.openPath(file),
      changed: state => {
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('curio:update-state', state);
      }
    });
    if (app.isPackaged) void updater.start();
    if (app.isPackaged) app.setAsDefaultProtocolClient('curio');
    registerHandlers();
    const deepLink = process.argv.find(arg => arg.startsWith('curio://'));
    if (deepLink) capture(deepLink);
    if (!mainWindow) createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
    else if (store) syncing = syncing.then(() => store.flush(() => !mainWindow && shutdown === 'running')).catch(() => {});
  });
  // Finish pending local saves on quit. Never wait for a download or launch a program.
  app.on('will-quit', event => {
    if (shutdown === 'finished' || !store) return;
    event.preventDefault();
    if (shutdown !== 'running') return;
    shutdown = 'draining';
    const drain = async () => {
      // A disconnected network drive must not hold up quitting. Local writes
      // always finish even if the folder is still offline when we close.
      let active = true;
      const flush = syncing.then(() => store.flush(() => active && !mainWindow)).catch(() => {});
      await Promise.race([flush, new Promise(resolve => setTimeout(resolve, 5000).unref())]);
      active = false;
      await store.wait();
    };
    updater.prepareQuit();
    Promise.all([drain(), sharing.dispose()])
      .catch(() => { console.error('Could not finish saving Mimati before quitting.'); })
      .finally(() => {
        // Electron resets its quitting flag after the cancelled event returns.
        setImmediate(() => { shutdown = 'finished'; app.quit(); });
      });
  });
}
