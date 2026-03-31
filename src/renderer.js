import './index.css';
import { initTitleBar } from './ui/title-bar.js'
import './core/app-runtime.js'
import './features/call/videoManager.js'
import './ui/dom-elements.js';
import './config/server-config.js';
import './ui/bootstrap.js'
import './ui/app-status.js'
import './ui/audio-notifications.js'
import './ui/video-panel-resize.js'
import './core/call-session-runtime.js';
import './features/auth/login.js';
import './features/call/livekit.js';
import './features/presence/websocket.js';
import './media/local-tracks.js'
import './media/avatar.js'
import './media/button-state.js'
import { initCallControls } from './media/call-controls.js';
import { initChatModule } from './features/chat/chat.js';
import { initUsersPanel } from './features/presence/usersPanel.js';
import { initIncomingCallRuntime } from './features/call/incoming.js';

initIncomingCallRuntime();
initCallControls();
initChatModule();
initUsersPanel();
initTitleBar();
