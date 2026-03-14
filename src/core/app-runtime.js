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
            activeCall: false,
            pendingOffer: null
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
        webrtc: {
            pc: null,
            turnConfig: null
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
        bindAlias('authState', () => state.auth.authState, (value) => {
            state.auth.authState = value;
        });
        bindAlias('tokenRefreshPromise', () => state.auth.tokenRefreshPromise, (value) => {
            state.auth.tokenRefreshPromise = value;
        });
        bindAlias('Caller', () => state.call.caller, (value) => {
            state.call.caller = value;
        });
        bindAlias('Callee', () => state.call.callee, (value) => {
            state.call.callee = value;
        });
        bindAlias('activeCall', () => state.call.activeCall, (value) => {
            state.call.activeCall = Boolean(value);
        });
        bindAlias('pendingOffer', () => state.call.pendingOffer, (value) => {
            state.call.pendingOffer = value;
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
        bindAlias('pc', () => state.webrtc.pc, (value) => {
            state.webrtc.pc = value;
        });
        bindAlias('turn_config', () => state.webrtc.turnConfig, (value) => {
            state.webrtc.turnConfig = value;
        });
        bindAlias('livekitRoom', () => state.livekit.room, (value) => {
            state.livekit.room = value;
        });
        bindAlias('livekitRoomName', () => state.livekit.roomName, (value) => {
            state.livekit.roomName = value;
        });
        bindAlias('livekitConnectionState', () => state.livekit.connectionState, (value) => {
            state.livekit.connectionState = value;
        });
        bindAlias('livekitParticipants', () => state.livekit.participants, (value) => {
            state.livekit.participants = value;
        });
        bindAlias('socket', () => state.ws.socket, (value) => {
            state.ws.socket = value;
        });
        bindAlias('wsReconnectTimeoutId', () => state.ws.wsReconnectTimeoutId, (value) => {
            state.ws.wsReconnectTimeoutId = value;
        });
        bindAlias('wsReconnectAttempts', () => state.ws.wsReconnectAttempts, (value) => {
            state.ws.wsReconnectAttempts = value;
        });
        bindAlias('wsShouldReconnect', () => state.ws.wsShouldReconnect, (value) => {
            state.ws.wsShouldReconnect = Boolean(value);
        });
        bindAlias('wsReconnectStartedAt', () => state.ws.wsReconnectStartedAt, (value) => {
            state.ws.wsReconnectStartedAt = value;
        });
        bindAlias('wsManualReconnectRequired', () => state.ws.wsManualReconnectRequired, (value) => {
            state.ws.wsManualReconnectRequired = Boolean(value);
        });
        bindAlias('wsReconnectButtonBound', () => state.ws.wsReconnectButtonBound, (value) => {
            state.ws.wsReconnectButtonBound = Boolean(value);
        });
        bindAlias('wsPingCheckIntervalId', () => state.ws.wsPingCheckIntervalId, (value) => {
            state.ws.wsPingCheckIntervalId = value;
        });
        bindAlias('wsConnectingSince', () => state.ws.wsConnectingSince, (value) => {
            state.ws.wsConnectingSince = value;
        });
        bindAlias('wsLastHeartbeatAt', () => state.ws.wsLastHeartbeatAt, (value) => {
            state.ws.wsLastHeartbeatAt = value;
        });
        bindAlias('wsLastPingSentAt', () => state.ws.wsLastPingSentAt, (value) => {
            state.ws.wsLastPingSentAt = value;
        });
        bindAlias('wsDisconnectedDuringCall', () => state.ws.wsDisconnectedDuringCall, (value) => {
            state.ws.wsDisconnectedDuringCall = Boolean(value);
        });
        bindAlias('incomingCallContainer', () => state.ui.incomingCallContainer, (value) => {
            state.ui.incomingCallContainer = value;
        });
        bindAlias('incomingCallerName', () => state.ui.incomingCallerName, (value) => {
            state.ui.incomingCallerName = value;
        });
        bindAlias('acceptCallButton', () => state.ui.acceptCallButton, (value) => {
            state.ui.acceptCallButton = value;
        });
        bindAlias('rejectCallButton', () => state.ui.rejectCallButton, (value) => {
            state.ui.rejectCallButton = value;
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
