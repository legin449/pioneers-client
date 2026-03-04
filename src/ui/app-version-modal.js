const appVersionButton = document.getElementById('app-version-button');
const appVersionModal = document.getElementById('app-version-modal');
const appVersionCloseButton = document.getElementById('app-version-close');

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
