# Pioneers Client

Десктоп-клиент на Electron для авторизации, списка онлайн-пользователей, LiveKit-звонков, screen share и встроенного demo-чата.

Последняя актуализация документации: 2026-03-14.

## Возможности

- Логин через backend (`POST /api/v1/login`) с хранением access token в runtime.
- Настраиваемый URL backend-сервера с сохранением в `localStorage`.
- Восстановление auth-сессии при старте:
  - backup в `localStorage`;
  - IPC-backed файл `userData/auth-session.json`.
- Авто-обновление токена и повтор API-запросов при `401` через `authFetch(...)`.
- Автоматическое подключение к signaling WebSocket с heartbeat, backoff reconnect и manual fallback.
- Звонки через LiveKit:
  - исходящий вызов;
  - входящий accept/reject;
  - завершение локально и удаленно;
  - приглашение пользователя в уже активную room.
- Управление локальными медиа:
  - микрофон;
  - камера;
  - screen share;
  - mute/unmute audio для screen share.
- Linux audio-router fallback для screen share audio через native `audio_router_rs.node`.
- Quick Mute All с восстановлением предыдущего media state.
- Видеопанель с tile/focus/fullscreen UX через `VideoStreamManager`.
- Demo-чат с локальной историей в памяти.
- Runtime error hooks через `ui/runtime-errors.js`.

## Технологии

- Electron Forge + webpack
- Electron `41.0.2`
- LiveKit (`livekit-client`)
- WebSocket signaling
- HTTP API

## Быстрый старт

### Требования

- Node.js 20+
- npm 10+

### Установка и запуск

```bash
npm install
npm run start
```

### Сборка

```bash
npm run package
npm run make
```

## Структура проекта

- `src/main.js` — main process: окна, media permissions, IPC handlers, screen capture grant, auth-session file IO, native audio-router bridge.
- `src/preload.js` — preload bridge `window.appBridge.invoke(...)` с allowlist IPC-каналов.
- `src/renderer.js` — webpack entry renderer-слоя.
- `src/index.html` / `src/index.css` — layout и стили UI.
- `src/core/app-runtime.js` — централизованный runtime-store и event bus.
- `src/core/call-session-runtime.js` — единый cleanup call lifecycle.
- `src/config/server-config.js` — API/WS/LiveKit config.
- `src/session-storage.js` — restore/save/clear auth session.
- `src/login.js` — login flow, refresh токена, startup restore, logout.
- `src/websocket.js` — signaling transport, reconnect, heartbeat, message routing.
- `src/livekit.js` — LiveKit room lifecycle, token fetch, local publish, remote tracks.
- `src/incoming.js` — UX входящего звонка.
- `src/usersPanel.js` — online users, filter, callee selection, invite menu.
- `src/chat.js` — demo-чат.
- `src/videoManager.js` — рендер и управление видеопотоками.
- `src/media/*` — локальные треки, аватары, screen share, media controls, button state.
- `src/ui/*` — DOM refs, status/logging, version modal, audio notifications, resize, bootstrap.

Подробности:

- [Архитектура](docs/ARCHITECTURE.md)
- [API и Signaling](docs/PROTOCOL.md)
- [LiveKit migration audit](docs/LIVEKIT_MIGRATION_AUDIT.md)
- [Технический анализ](analyze.md)
- [Code review и сверка с оригиналом](CodeReview.md)

## Runtime state

Каноничное состояние хранится в `window.AppRuntime.state` и сгруппировано по доменам:

- `auth`: токен, логин/пароль, refresh promise.
- `call`: `caller`, `callee`, `activeCall`.
- `media`: локальные tracks/streams/senders и quick mute snapshot.
- `livekit`: active room, `roomName`, `connectionState`, participants.
- `ws`: socket, reconnect/heartbeat state.
- `ui`: ссылки на входящий баннер.

Для совместимости сохранены alias-глобалы (`Caller`, `Callee`, `apiKey`, `socket`, `livekitRoom`, `quickMuteSnapshot` и др.).

## Ограничения

- Протокол signaling не версионирован.
- WebSocket все еще принимает deprecated типы `offer/answer/candidate/turn_secret`, но клиент их только игнорирует.
- Demo-чат не синхронизируется с сервером.
- Ветка уже перешла на LiveKit-first модель, но packaging parity с оригинальным `electron-builder` пока неполная.

## Лицензия

MIT
