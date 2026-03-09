/**
 * @returns {{invoke: (channel: string, ...args: unknown[]) => Promise<unknown>}|null}
 */
function getAppBridge() {
    if (typeof window === 'undefined' || !window.appBridge || typeof window.appBridge.invoke !== 'function') {
        return null;
    }

    return window.appBridge;
}

/**
 * Initializes app version modal interactions and metadata.
 *
 * @returns {void}
 */
export function initAppVersionModal() {
    const appVersionButton = document.getElementById('app-version-button');
    const appVersionModal = document.getElementById('app-version-modal');
    const appVersionCloseButton = document.getElementById('app-version-close');
    const appVersionValue = document.querySelector('.app-version-value');
    const appAuthorValue = document.querySelector('.app-author-value');

    function openAppVersionModal() {
        if (!appVersionModal) return;
        appVersionModal.classList.remove('hidden');
    }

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

    const appBridge = getAppBridge();
    if (!appBridge) {
        if (appVersionValue) {
            appVersionValue.textContent = 'unknown';
        }
        if (appAuthorValue) {
            appAuthorValue.textContent = 'Developer: unknown';
        }
        return;
    }

    appBridge.invoke('get-app-version').then((version) => {
        if (appVersionValue) {
            appVersionValue.textContent = typeof version === 'string' ? version : 'unknown';
        }
    }).catch(() => {
        if (appVersionValue) {
            appVersionValue.textContent = 'unknown';
        }
    });

    appBridge.invoke('get-app-author').then((authorName) => {
        if (appAuthorValue) {
            appAuthorValue.textContent = `Developer: ${typeof authorName === 'string' ? authorName : 'unknown'}`;
        }
    }).catch(() => {
        if (appAuthorValue) {
            appAuthorValue.textContent = 'Developer: unknown';
        }
    });
}
