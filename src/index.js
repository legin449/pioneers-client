const { app, BrowserWindow, desktopCapturer, session, ipcMain} = require('electron');
const { initMain } = require('electron-audio-loopback');
const path = require('node:path');
// app.commandLine.appendSwitch('enable-accelerated-mjpeg-decode');
// app.commandLine.appendSwitch('enable-accelerated-video');
// app.commandLine.appendSwitch('ignore-gpu-blocklist');
// app.commandLine.appendSwitch('enable-native-gpu-memory-buffers');
// app.commandLine.appendSwitch('enable-gpu-rasterization');
// app.commandLine.appendSwitch('enable-oop-rasterization');
// app.commandLine.appendSwitch('disable-gpu-driver-bug-workarounds');
app.commandLine.appendSwitch('use-angle=vulkan');
let mainWindow;

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (require('electron-squirrel-startup')) {
  app.quit();
}

ipcMain.on('quit-app', () => {
  app.quit();
});

initMain()

/**
 * Creates main Electron window, configures media permissions and loads renderer page.
 *
 * @returns {void}
 */
const createMainWindow = () => {
  // Create the browser window.
  mainWindow = new BrowserWindow({
    width: 800,
    height: 600,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      contextIsolation: false,
      nodeIntegration: true,
      preload: path.join(__dirname, 'preload.js'),
      hardwareAcceleration: true,
    },
  });
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    desktopCapturer.getSources({ types: ['screen', 'window'] }).then((sources) => {
      // Grant access to the first screen found.
      callback({ video: sources[0], audio: 'loopback' })
    })
    // If true, use the system picker if available.
    // Note: this is currently experimental. If the system picker
    // is available, it will be used and the media request handler
    // will not be invoked.
  }, { useSystemPicker: true })
  session.defaultSession.setDevicePermissionHandler((details) => {
  if (details.deviceType === 'camera') {
    // Return true to grant permission automatically, 
    // or false to deny, or implement custom logic/prompt.
    return true; 
  }
  return false;
});
  // and load the index.html of the app.
  mainWindow.loadFile(path.join(__dirname, 'index.html'));
  const toggleFullscreen = () => {
    const isFullScreen = mainWindow.isFullScreen();
    mainWindow.setFullScreen(!isFullScreen);
  };
  mainWindow.setMenu(null)
  // Open the DevTools.
  mainWindow.webContents.openDevTools();
};

/**
 * Creates additional app window that loads the same renderer page.
 *
 * @returns {void}
 */
const createSecondaryWindow = () => {
  // Create the browser window.
  secondary = new BrowserWindow({
    width: 800,
    height: 600,
    minWidth: 800,
    minHeight: 600,
    webPreferences: {
      contextIsolation: false,
      nodeIntegration: true,
      preload: path.join(__dirname, 'preload.js'),
      hardwareAcceleration: true,
    },
  });
  secondary.loadFile(path.join(__dirname, 'index.html'));
  secondary.setMenu(null)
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

ipcMain.on('second', async (event, messages) => {
  createSecondaryWindow()
});

ipcMain.on('toggle-fullscreen', async (event, messages) => {
  const isFullScreen = mainWindow.isFullScreen();
  mainWindow.setFullScreen(!isFullScreen);
});
// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and import them here.
