const appVersionButton = document.getElementById('app-version-button');
const appVersionModal = document.getElementById('app-version-modal');
const appVersionCloseButton = document.getElementById('app-version-close');
const appVersionValue = document.querySelector('.app-version-value');
const appAuthorValue = document.querySelector('.app-author-value');
const { ipcRenderer } = require('electron');
/**
 * Shows app version modal.
 *
 * @returns {void}
 */
function openAppVersionModal() {
    if (!appVersionModal) return;
    appVersionModal.classList.remove('hidden');
}

/**
 * Hides app version modal.
 *
 * @returns {void}
 */
function closeAppVersionModal() {
    if (!appVersionModal) return;
    appVersionModal.classList.add('hidden');
}

if (appVersionButton) {
    appVersionButton.addEventListener('click', openAppVersionModal);
}

if (appVersionCloseButton) {
    appVersionCloseButton.addEventListener('click', closeAppVersionModal);
}

if (appVersionModal) {
    appVersionModal.addEventListener('click', (event) => {
        if (event.target === appVersionModal) {
            closeAppVersionModal();
        }
    });
}

document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && appVersionModal && !appVersionModal.classList.contains('hidden')) {
        closeAppVersionModal();
    }
});

// get version project
ipcRenderer.invoke('get-app-version').then((version) => {
    if (appVersionValue) {
        appVersionValue.textContent = version;
    }
}).catch(() => {
    if (appVersionValue) {
        appVersionValue.textContent = 'unknown';
    }
});

// get autor project
ipcRenderer.invoke('get-app-author').then((authorName) => {
    if (appAuthorValue) {
        appAuthorValue.textContent = `Developer: ${authorName}`;
    }
}).catch(() => {
    if (appAuthorValue) {
        appAuthorValue.textContent = 'Developer: unknown';
    }
});
