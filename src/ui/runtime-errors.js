/**
 * Sends structured runtime error to logger and console.
 *
 * @param {string} scope
 * @param {string} action
 * @param {unknown} error
 * @param {Record<string, unknown>} [context]
 * @returns {void}
 */
function reportRuntimeError(scope, action, error, context = {}) {
    const normalizedError =
        error instanceof Error ? error : new Error(String(error || 'unknown error'));
    const payload = {
        scope,
        action,
        error: normalizedError.message,
        stack: normalizedError.stack,
        ...context,
    };

    if (typeof window.logger === 'function') {
        window.logger(payload);
    }

    console.error(`[${scope}] ${action}:`, normalizedError, context);
}

/**
 * Binds runtime-level global handlers.
 *
 * @returns {void}
 */
export function initRuntimeErrors() {
    window.reportRuntimeError = reportRuntimeError;

    window.addEventListener('error', (event) => {
        reportRuntimeError('runtime', 'window-error', event.error || event.message, {
            filename: event.filename,
            lineno: event.lineno,
            colno: event.colno,
        });
    });

    window.addEventListener('unhandledrejection', (event) => {
        reportRuntimeError('runtime', 'unhandled-rejection', event.reason);
    });
}
