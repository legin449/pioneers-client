const {
    app,
    BrowserWindow,
    desktopCapturer,
    session,
    ipcMain,
    systemPreferences,
} = require('electron');
const { createRequire } = require('node:module');
const path = require('node:path');
const fsSync = require('node:fs');
const fs = require('node:fs/promises');
const packageJson = require('../package.json');
const { initMain } = require('electron-audio-loopback');

if (require('electron-squirrel-startup')) {
    app.quit();
}

initMain();

let mainWindow = null;
let secondaryWindow = null;

const WINDOW_BOUNDS = {
    width: 800,
    height: 600,
    minWidth: 800,
    minHeight: 600,
};

const AUTH_SESSION_FILE_NAME = 'auth-session.json';
const AUDIO_ROUTER_MODULE_RELATIVE_PATH = path.join('build', 'modules', 'audio_router_rs.node');
const AUDIO_ROUTER_MODULE_CANDIDATES = [
    path.resolve(__dirname, '..', AUDIO_ROUTER_MODULE_RELATIVE_PATH),
    path.resolve(__dirname, '..', '..', AUDIO_ROUTER_MODULE_RELATIVE_PATH),
    path.resolve(process.cwd(), AUDIO_ROUTER_MODULE_RELATIVE_PATH),
];

if (process.resourcesPath) {
    AUDIO_ROUTER_MODULE_CANDIDATES.push(
        path.join(process.resourcesPath, 'app.asar.unpacked', AUDIO_ROUTER_MODULE_RELATIVE_PATH),
        path.join(process.resourcesPath, AUDIO_ROUTER_MODULE_RELATIVE_PATH),
        path.join(process.resourcesPath, 'build', 'modules', 'audio_router_rs.node'),
        path.join(process.resourcesPath, 'modules', 'audio_router_rs.node'),
        path.join(process.resourcesPath, 'audio_router_rs.node')
    );
}

let audioRouterModulePath = null;
let audioRouterModule = null;
const nodeRequire =
    typeof __non_webpack_require__ === 'function'
        ? __non_webpack_require__
        : createRequire(__filename);

function getAuthSessionFilePath() {
    return path.join(app.getPath('userData'), AUTH_SESSION_FILE_NAME);
}

function buildWindowWebPreferences() {
    return {
        preload: MAIN_WINDOW_PRELOAD_WEBPACK_ENTRY,
        contextIsolation: true,
        nodeIntegration: false,
        // Renderer talks directly to self-hosted backends on arbitrary origins.
        // Keeping webSecurity disabled preserves current deployments that don't expose CORS.
        webSecurity: false,
    };
}

function createAppWindow() {
    return new BrowserWindow({
        ...WINDOW_BOUNDS,
        webPreferences: buildWindowWebPreferences(),
    });
}

function setupCommonWindowState(targetWindow) {
    targetWindow.loadURL(MAIN_WINDOW_WEBPACK_ENTRY);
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

function resolveAudioRouterModulePath() {
    if (audioRouterModulePath && fsSync.existsSync(audioRouterModulePath)) {
        return audioRouterModulePath;
    }

    const foundPath = AUDIO_ROUTER_MODULE_CANDIDATES.find((candidatePath) =>
        fsSync.existsSync(candidatePath)
    );
    if (!foundPath) {
        throw new Error(
            `audio_router_rs.node not found. Checked: ${AUDIO_ROUTER_MODULE_CANDIDATES.join(', ')}`
        );
    }

    audioRouterModulePath = foundPath;
    return audioRouterModulePath;
}

function loadAudioRouterModule() {
    if (audioRouterModule) {
        return audioRouterModule;
    }

    audioRouterModule = nodeRequire(resolveAudioRouterModulePath());
    return audioRouterModule;
}

function unloadAudioRouterModule() {
    const modulePath = audioRouterModulePath;
    audioRouterModule = null;

    if (!modulePath) {
        return;
    }

    try {
        const resolvedModulePath =
            typeof nodeRequire.resolve === 'function'
                ? nodeRequire.resolve(modulePath)
                : modulePath;
        if (nodeRequire.cache && resolvedModulePath in nodeRequire.cache) {
            delete nodeRequire.cache[resolvedModulePath];
        }
    } catch (_) {
        // Nothing to unload from cache.
    }
}

function normalizeAudioRouterStartOptions(rawOptions) {
    const options = rawOptions && typeof rawOptions === 'object' ? rawOptions : {};
    const virtualSinkName =
        typeof options.virtualSinkName === 'string' ? options.virtualSinkName.trim() : '';
    const virtualMicName =
        typeof options.virtualMicName === 'string' ? options.virtualMicName.trim() : '';

    if (!virtualSinkName) {
        throw new Error('audio-router:start requires virtualSinkName');
    }

    if (!virtualMicName) {
        throw new Error('audio-router:start requires virtualMicName');
    }

    return { virtualSinkName, virtualMicName };
}

function installSessionHandlers() {
    ipcMain.handle('get-app-version', () => {
        const packageName =
            packageJson.productName || packageJson.packageName || packageJson.name || 'unknown';
        return `${packageName}-${app.getVersion()}`;
    });
    ipcMain.handle('get-app-author', () => packageJson.author?.name || 'unknown');
    ipcMain.handle('app-meta:get', () => ({ isPackaged: app.isPackaged }));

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

    ipcMain.handle('audio-router:start', (_event, rawOptions) => {
        const { virtualSinkName, virtualMicName } = normalizeAudioRouterStartOptions(rawOptions);
        const nativeModule = loadAudioRouterModule();

        if (typeof nativeModule.startRouter !== 'function') {
            throw new Error('audio_router_rs.node does not export startRouter');
        }

        if (typeof nativeModule.isRouterRunning === 'function' && nativeModule.isRouterRunning()) {
            return true;
        }

        try {
            nativeModule.startRouter({
                virtualSinkName,
                virtualMicName,
            });
            return true;
        } catch (error) {
            const message = error && error.message ? error.message : String(error);
            if (/already running/i.test(message)) {
                return true;
            }
            throw error;
        }
    });

    ipcMain.handle('audio-router:stop', () => {
        let nativeModule = audioRouterModule;
        if (!nativeModule) {
            try {
                nativeModule = loadAudioRouterModule();
            } catch (_) {
                return true;
            }
        }

        try {
            if (typeof nativeModule.stopRouter !== 'function') {
                throw new Error('audio_router_rs.node does not export stopRouter');
            }

            if (
                typeof nativeModule.isRouterRunning === 'function' &&
                !nativeModule.isRouterRunning()
            ) {
                return true;
            }

            nativeModule.stopRouter();
            return true;
        } catch (error) {
            const message = error && error.message ? error.message : String(error);
            if (/not running/i.test(message)) {
                return true;
            }
            throw error;
        } finally {
            unloadAudioRouterModule();
        }
    });
}

function createMainWindow() {
    mainWindow = createAppWindow();
    const useSystemPicker = process.platform !== 'linux';

    session.defaultSession.setDisplayMediaRequestHandler(
        (request, callback) => {
            desktopCapturer.getSources({ types: ['screen', 'window'] }).then((sources) => {
                callback(buildDisplayGrant(request, sources));
            });
        },
        { useSystemPicker }
    );

    session.defaultSession.setDevicePermissionHandler((details) => {
        if (details.deviceType === 'camera' || details.deviceType === 'microphone') {
            return true;
        }
        return false;
    });

    setupCommonWindowState(mainWindow);

    if (!app.isPackaged) {
        mainWindow.webContents.openDevTools();
    }
}

function createSecondaryWindow() {
    secondaryWindow = createAppWindow();
    setupCommonWindowState(secondaryWindow);
}

ipcMain.on('quit-app', () => {
    app.quit();
});

ipcMain.on('second', () => {
    createSecondaryWindow();
});

ipcMain.on('toggle-fullscreen', () => {
    if (!mainWindow) {
        return;
    }

    mainWindow.setFullScreen(!mainWindow.isFullScreen());
});

app.whenReady().then(async () => {
    if (process.platform === 'darwin') {
        await systemPreferences.askForMediaAccess('microphone');
        await systemPreferences.askForMediaAccess('camera');
    }

    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
        const headers = { ...details.responseHeaders };
        delete headers['Content-Security-Policy'];
        delete headers['content-security-policy'];
        delete headers['X-Content-Security-Policy'];
        delete headers['x-content-security-policy'];
        callback({ responseHeaders: headers });
    });

    installSessionHandlers();
    createMainWindow();

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createMainWindow();
        }
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});
