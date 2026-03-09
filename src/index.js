const { app, BrowserWindow, desktopCapturer, session, ipcMain, systemPreferences} = require('electron');
const { initMain } = require('electron-audio-loopback');
const path = require('node:path');
const fs = require('node:fs/promises');
const packageJson = require('../package.json');

let mainWindow;
let secondaryWindow;

const WINDOW_BOUNDS = {
  width: 800,
  height: 600,
  minWidth: 800,
  minHeight: 600,
};

app.whenReady().then(async () => {
  if (process.platform === 'darwin') {
    await systemPreferences.askForMediaAccess('microphone');
    await systemPreferences.askForMediaAccess('camera');
  }
});


function buildWindowWebPreferences() {
  return {
    contextIsolation: false,
    nodeIntegration: true,
    preload: path.join(__dirname, 'preload.js'),
    hardwareAcceleration: true,
  };
}

function createAppWindow() {
  return new BrowserWindow({
    ...WINDOW_BOUNDS,
    webPreferences: buildWindowWebPreferences(),
  });
}

function setupCommonWindowState(targetWindow) {
  targetWindow.loadFile(path.join(__dirname, 'index.html'));
  targetWindow.setMenu(null);
}

function buildDisplayGrant(request, sources) {
  const screenSource = sources.find((source) => source.id.startsWith('screen:'));
  const selectedSource = screenSource || sources[0];

  if (!selectedSource) {
    return {};
  }

  const grant = { video: selectedSource };
  if (request.audio !== false) {
    grant.audio = 'loopback';
  }

  return grant;
}

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (require('electron-squirrel-startup')) {
  app.quit();
}

ipcMain.on('quit-app', () => {
  app.quit();
});

ipcMain.handle('get-app-version', () => {
  const packageName = packageJson.packageName || packageJson.name || 'unknown';
  return `${packageName}-${app.getVersion()}`;
});
ipcMain.handle('get-app-author', () => packageJson.author?.name || 'unknown');
ipcMain.handle('app-meta:get', () => ({ isPackaged: app.isPackaged }));

const AUTH_SESSION_FILE_NAME = 'auth-session.json';

function getAuthSessionFilePath() {
  return path.join(app.getPath('userData'), AUTH_SESSION_FILE_NAME);
}

ipcMain.handle('auth-session:write', async (_, rawPayload) => {
  const filePath = getAuthSessionFilePath();
  await fs.writeFile(filePath, String(rawPayload || ''), 'utf8');
  return true;
});

ipcMain.handle('auth-session:read', async () => {
  const filePath = getAuthSessionFilePath();
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
});

ipcMain.handle('auth-session:clear', async () => {
  const filePath = getAuthSessionFilePath();
  try {
    await fs.unlink(filePath);
  } catch (error) {
    if (!error || error.code !== 'ENOENT') {
      throw error;
    }
  }
  return true;
});

initMain()

/**
 * Creates main Electron window, configures media permissions and loads renderer page.
 *
 * @returns {void}
 */
const createMainWindow = () => {
  mainWindow = createAppWindow();
  const useSystemPicker = process.platform !== 'linux';

  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    desktopCapturer.getSources({ types: ['screen', 'window'] }).then((sources) => {
      callback(buildDisplayGrant(request, sources));
    });
    // If true, use the system picker if available.
    // Note: this is currently experimental. If the system picker
    // is available, it will be used and the media request handler
    // will not be invoked.
  }, { useSystemPicker })
  session.defaultSession.setDevicePermissionHandler((details) => {
  if (details.deviceType === 'camera' || details.deviceType === 'microphone') {
    // Return true to grant permission automatically, 
    // or false to deny, or implement custom logic/prompt.
    return true; 
  }
  return false;
});
  setupCommonWindowState(mainWindow);
  // Open the DevTools.
  if (!app.isPackaged) {
    mainWindow.webContents.openDevTools();
  }
};

/**
 * Creates additional app window that loads the same renderer page.
 *
 * @returns {void}
 */
const createSecondaryWindow = () => {
  secondaryWindow = createAppWindow();
  setupCommonWindowState(secondaryWindow);
  // Open the DevTools.
  // secondary.webContents.openDevTools();
};

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  createMainWindow();

  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

ipcMain.on('second', async (event, messages) => {
  createSecondaryWindow()
});

ipcMain.on('toggle-fullscreen', async (event, messages) => {
  const isFullScreen = mainWindow.isFullScreen();
  mainWindow.setFullScreen(!isFullScreen);
});
// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and import them here.
