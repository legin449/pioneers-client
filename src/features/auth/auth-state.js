function getRuntimeState() {
    if (typeof window === 'undefined' || !window.AppRuntime?.state) {
        return null;
    }

    return window.AppRuntime.state;
}

export function getCaller() {
    return getRuntimeState()?.call?.caller || null;
}

export function getCallee() {
    return getRuntimeState()?.call?.callee || null;
}

export function getApiKey() {
    return getRuntimeState()?.auth?.apiKey || '';
}

export function setCaller(value) {
    const runtimeState = getRuntimeState();
    if (!runtimeState?.call) {
        return;
    }

    runtimeState.call.caller = value;
}

export function setCallee(value) {
    const runtimeState = getRuntimeState();
    if (!runtimeState?.call) {
        return;
    }

    runtimeState.call.callee = value;
}

export function setApiKey(value) {
    const runtimeState = getRuntimeState();
    if (!runtimeState?.auth) {
        return;
    }

    runtimeState.auth.apiKey = value;
}

export function getUserId() {
    return getRuntimeState()?.call?.userId || null;
}

export function setUserId(value) {
    const runtimeState = getRuntimeState();
    if (!runtimeState?.call) {
        return;
    }
    runtimeState.call.userId = value;
}
