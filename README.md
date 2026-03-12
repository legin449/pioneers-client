# Pioneers Client

Десктоп-клиент на Electron для авторизации, списка онлайн-пользователей, WebRTC-звонков (микрофон/камера/шаринг экрана) и встроенного чата.

Последняя актуализация документации: 2026-03-12.

## Возможности
- Логин через backend (`/api/v1/login`) с хранением токена в runtime.
- Настраиваемый URL сервера в UI с сохранением в `localStorage`.
- Восстановление auth-сессии при старте (через `session-storage.js`: localStorage + IPC файл `userData/auth-session.json`).
- Авто-обновление токена и повтор API-запроса при `401` (через `authFetch` + `refreshAuthToken`).
- Автоматическое подключение к signaling WebSocket и авто-переподключение (heartbeat + backoff + manual fallback).
- WebRTC-call lifecycle: `offer/answer/candidate`, входящий баннер, accept/reject.
- Управление локальными медиа-треками: микрофон, камера, screen share.
- Быстрое отключение медиа (`Quick Mute All`) с восстановлением предыдущего состояния.
- Видеопанель с управлением плитками/фокусом/fullscreen через `VideoStreamManager`.
- Демо-чат (локальная история в памяти, без серверной синхронизации).
- Runtime error hooks (`window.onerror`/`unhandledrejection`) через `ui/runtime-errors.js`.

## Технологии
- Electron `40.4.1`
- Electron Forge (`start/package/make/publish`)
- Electron Builder (сборка portable/dmg/pacman/AppImage)
- WebRTC (`RTCPeerConnection`, `getUserMedia`, `getDisplayMedia`)
- Signaling: WebSocket
- API: HTTP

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
npm run dist:win
npm run dist:mac
npm run dist:archlinux
npm run dist:appimage
```

## Структура проекта
- `src/index.js` — main process (окна, media permissions, IPC handlers, хранение auth-session файла).
- `src/preload.js` — `contextBridge` с allowlist каналов `invoke`.
- `src/index.html` / `src/index.css` — renderer layout и стили.
- `src/core/app-runtime.js` — централизованный runtime-store + алиасы legacy-глобалов.
- `src/config/server-config.js` — единая конфигурация API/WS URL.
- `src/session-storage.js` — restore/save/clear auth session (IPC + local backup).
- `src/login.js` — login flow, refresh токена, startup restore, logout.
- `src/websocket.js` — signaling transport, reconnect, heartbeat, message routing.
- `src/webrtc.js` — peer connection lifecycle, reconnect логика RTC.
- `src/incoming.js` — входящие звонки (баннер, ringtone, accept/reject).
- `src/usersPanel.js` — список пользователей, фильтр, выбор собеседника.
- `src/chat.js` — демо-чат.
- `src/videoManager.js` — управление видео-потоками и layout.
- `src/media/*` — аватар, локальные треки, screen-share fallback, состояния кнопок, call controls.
- `src/ui/*` — DOM refs, статус-индикаторы, runtime error hooks, модалка версии, resize панели, bootstrap.

Подробности:
- [Архитектура](docs/ARCHITECTURE.md)
- [API и Signaling](docs/PROTOCOL.md)
- [Технический долг и roadmap](analyze.md)
- [Code Review (текущее состояние)](CodeReview.md)

## Порядок загрузки скриптов
Renderer использует общий global scope, поэтому важен порядок `<script>` в `src/index.html`:
1. Базовый runtime и legacy-скрипты: `core/app-runtime.js`, `videoManager.js`, `incoming.js`, `ui/dom-elements.js`, `config/server-config.js`, `session-storage.js`.
2. Модульный bootstrap: `type="module" src="ui/bootstrap.js"` (инициализация версии и runtime error handlers).
3. Остальные runtime-скрипты: `ui/app-status.js`, `ui/video-panel-resize.js`, `login.js`, `webrtc.js`, `websocket.js`, `media/*`, `chat.js`, `usersPanel.js`.

## Runtime-состояние
Каноничное состояние хранится в `window.AppRuntime.state` (`src/core/app-runtime.js`) и сгруппировано по доменам:
- `auth`: `apiKey`, `authState`, `tokenRefreshPromise`
- `call`: `caller`, `callee`, `activeCall`, `pendingOffer`
- `media`: треки/стримы/sender-ы и `quickMuteSnapshot`
- `webrtc`: `pc`, `turnConfig`
- `ws`: сокет, heartbeat/reconnect флаги и таймеры
- `ui`: ссылки на входящий баннер

Для совместимости привязаны алиасы legacy-полей (`Caller`, `Callee`, `socket`, `pc`, `turn_config`, `micTrack` и др.).

## Ограничения
- В renderer остаётся зависимость от shared globals (через алиасы к `AppRuntime.state`).
- Чат работает как демо-режим (in-memory), требует серверную часть для полноценной работы.
- Нет автотестов (только lint + format).

## Исправления 2026-03-12 (P1)
- **Perfect negotiation**: добавлена защита от WebRTC glare через `offerId` и `negotiationState`.
- **Race condition**: исправлено окно гонки при `activeCall === true && !Callee`.
- **Async/await**: унифицирован стиль в `GetOnliners()`.

## Исправления 2026-03-12 (P2)
- **CI quality checks**: настроены ESLint + Prettier, добавлены npm scripts.
- **Signaling versioning**: документировано в `docs/PROTOCOL.md`.
- **Incoming timers**: таймеры привязаны к конкретному offer через `activeOfferId`.

## Рекомендации для production
- Сохранить текущий безопасный режим Electron (`contextIsolation: true`, `nodeIntegration: false`, IPC через preload allowlist).
- Использовать только `https://` и `wss://`.
- Довести миграцию с legacy-глобалов на явный store/event bus API.
- Добавить lint/format/test pipeline.

## Лицензия
MIT
