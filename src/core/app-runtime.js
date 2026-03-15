(function initAppRuntime(globalScope) {
    const eventHandlers = new Map();
    const state = {
        auth: {
            apiKey: '',
            authState: {
                username: '',
                password: '',
                client: ''
            },
            tokenRefreshPromise: null
        },
        call: {
            caller: null,
            callee: null,
            activeCall: false
        },
        media: {
            displaySender: null,
            displayStream: null,
            cameraSender: null,
            cameraStream: null,
            micSender: null,
            micStream: null,
            cameraTrack: null,
            micTrack: null,
            quickMuteSnapshot: null
        },
        livekit: {
            room: null,
            roomName: '',
            connectionState: 'disconnected',
            participants: []
        },
        ws: {
            socket: null,
            wsReconnectTimeoutId: null,
            wsReconnectAttempts: 0,
            wsShouldReconnect: false,
            wsReconnectStartedAt: null,
            wsManualReconnectRequired: false,
            wsReconnectButtonBound: false,
            wsPingCheckIntervalId: null,
            wsConnectingSince: null,
            wsLastHeartbeatAt: null,
            wsLastPingSentAt: null,
            wsDisconnectedDuringCall: false
        },
        ui: {
            incomingCallContainer: null,
            incomingCallerName: null,
            acceptCallButton: null,
            rejectCallButton: null
        }
    };

    function bindAlias(alias, getter, setter) {
        if (Object.prototype.hasOwnProperty.call(globalScope, alias)) {
            return;
        }

        Object.defineProperty(globalScope, alias, {
            configurable: true,
            enumerable: false,
            get: getter,
            set: setter
        });
    }

    function bindStateAliases() {
        bindAlias('apiKey', () => state.auth.apiKey, (value) => {
            state.auth.apiKey = value;
        });
        bindAlias('Caller', () => state.call.caller, (value) => {
            state.call.caller = value;
        });
        bindAlias('Callee', () => state.call.callee, (value) => {
            state.call.callee = value;
        });
        bindAlias('displaySender', () => state.media.displaySender, (value) => {
            state.media.displaySender = value;
        });
        bindAlias('displayStream', () => state.media.displayStream, (value) => {
            state.media.displayStream = value;
        });
        bindAlias('cameraSender', () => state.media.cameraSender, (value) => {
            state.media.cameraSender = value;
        });
        bindAlias('cameraStream', () => state.media.cameraStream, (value) => {
            state.media.cameraStream = value;
        });
        bindAlias('micSender', () => state.media.micSender, (value) => {
            state.media.micSender = value;
        });
        bindAlias('micStream', () => state.media.micStream, (value) => {
            state.media.micStream = value;
        });
        bindAlias('cameraTrack', () => state.media.cameraTrack, (value) => {
            state.media.cameraTrack = value;
        });
        bindAlias('micTrack', () => state.media.micTrack, (value) => {
            state.media.micTrack = value;
        });
        bindAlias('quickMuteSnapshot', () => state.media.quickMuteSnapshot, (value) => {
            state.media.quickMuteSnapshot = value;
        });
    }

    bindStateAliases();

    function on(eventName, handler) {
        if (typeof eventName !== 'string' || typeof handler !== 'function') {
            return () => {};
        }

        if (!eventHandlers.has(eventName)) {
            eventHandlers.set(eventName, new Set());
        }

        const handlers = eventHandlers.get(eventName);
        handlers.add(handler);

        return () => {
            handlers.delete(handler);
            if (handlers.size === 0) {
                eventHandlers.delete(eventName);
            }
        };
    }

    function emit(eventName, payload) {
        const handlers = eventHandlers.get(eventName);
        if (!handlers || handlers.size === 0) {
            return;
        }

        handlers.forEach((handler) => {
            try {
                handler(payload);
            } catch (error) {
                console.error(`AppRuntime event handler error for "${eventName}":`, error);
            }
        });
    }

    globalScope.AppRuntime = {
        state,
        on,
        emit
    };
})(typeof window !== 'undefined' ? window : globalThis);
