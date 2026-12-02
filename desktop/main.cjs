const path = require('node:path');
const { fileURLToPath } = require('node:url');
const { app, BrowserWindow, dialog, Menu, screen, session } = require('electron');

const game = path.join(__dirname, 'game');

function localAsset(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'file:' || parsed.host) return '';
    const name = path.relative(game, fileURLToPath(parsed));
    if (name === '..' || name.startsWith('..' + path.sep) || path.isAbsolute(name)) return '';
    return name;
  } catch {
    return '';
  }
}

app.setAppUserModelId('Regz.Gull.Flight');
app.whenReady().then(async () => {
  Menu.setApplicationMenu(null);
  const area = screen.getPrimaryDisplay().workAreaSize;
  const win = new BrowserWindow({
    title: '砾鸥 · MS 驾驶模拟器',
    icon: path.join(__dirname, 'gull.ico'),
    width: Math.min(area.width, 1536), height: Math.min(area.height, 960),
    minWidth: Math.min(area.width, 820), minHeight: Math.min(area.height, 600),
    backgroundColor: '#101b20', show: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true }
  });
  const contents = win.webContents;
  const ses = session.defaultSession;
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
    (_request, done) => done({ cancel: true }));
  ses.setPermissionRequestHandler((requester, permission, done) => {
    done(requester === contents && localAsset(requester.getURL()) === 'index.html' && permission === 'pointerLock');
  });
  contents.on('will-navigate', event => { if (!localAsset(event.url)) event.preventDefault(); });
  contents.setWindowOpenHandler(({ url }) => {
    if (localAsset(url)) void contents.loadURL(url);
    return { action: 'deny' };
  });
  ses.on('will-download', (event, item) => {
    const name = localAsset(item.getURL());
    const ext = path.extname(name).toLowerCase();
    const model = name.startsWith('assets' + path.sep) && ext === '.glb';
    const drawing = path.dirname(name) === '设定图' && ext === '.png';
    if (!model && !drawing) {
      event.preventDefault();
      return;
    }
    item.setSaveDialogOptions({
      title: model ? '保存机体模型' : '保存机体设定图',
      defaultPath: path.join(app.getPath('downloads'), path.basename(name)),
      filters: [{ name: model ? '三维模型' : 'PNG 图像', extensions: [ext.slice(1)] }]
    });
  });
  contents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || input.isAutoRepeat) return;
    if (input.key === 'F11') {
      event.preventDefault();
      win.setFullScreen(!win.isFullScreen());
    } else if (input.alt && input.key === 'ArrowLeft' && localAsset(contents.getURL()) !== 'index.html') {
      event.preventDefault();
      if (contents.navigationHistory.canGoBack()) contents.navigationHistory.goBack();
    }
  });
  win.once('ready-to-show', () => win.show());
  try {
    await win.loadFile(path.join(game, 'index.html'));
  } catch (err) {
    dialog.showErrorBox('砾鸥无法启动', '请完整解压游戏，保留砾鸥.exe 旁边的 resources 文件夹。\n\n' + err.message);
    app.quit();
  }
});
app.on('window-all-closed', () => app.quit());
