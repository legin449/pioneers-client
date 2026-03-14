const { app, BrowserWindow, desktopCapturer, session } = require('electron');
const path = require('node:path');

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (require('electron-squirrel-startup')) {
  app.quit();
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

const createWindow = () => {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: {
      preload: MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY,
      webSecurity: false, // Disable CORS restrictions for API calls
      allowRunningInsecureContent: true, // Allow mixed content (HTTP/HTTPS)
    },
  });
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
  // and load the index.html of the app.
  mainWindow.loadURL(MAIN_WINDOW_WEBPACK_ENTRY);

  // Open the DevTools.
  mainWindow.webContents.openDevTools();
};

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Disable CSP completely - remove all CSP headers
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    const headers = { ...details.responseHeaders };
    delete headers['Content-Security-Policy'];
    delete headers['content-security-policy'];
    delete headers['X-Content-Security-Policy'];
    delete headers['x-content-security-policy'];
    callback({ responseHeaders: headers });
  });

  createWindow();

  // On OS X it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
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

// In this file you can include the rest of your app's specific main process
// code and you can also put them in separate files and import them here.
