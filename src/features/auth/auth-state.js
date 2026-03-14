/**
 * Shared authentication state to avoid circular dependencies.
 */

export let Caller = null;
export let Callee = null;
export let apiKey = '';

/**
 * Updates Caller value.
 * @param {string|null} value
 */
export function setCaller(value) {
    Caller = value;
}

/**
 * Updates Callee value.
 * @param {string|null} value
 */
export function setCallee(value) {
    Callee = value;
}

/**
 * Updates apiKey value.
 * @param {string} value
 */
export function setApiKey(value) {
    apiKey = value;
}
