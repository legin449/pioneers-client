# Pioneers Client

Десктоп-клиент на Electron для авторизации, списка онлайн-пользователей, WebRTC-звонков (микрофон/камера/шаринг экрана) и встроенного чата.

Последняя актуализация документации: 2026-03-09.

## Возможности
- Логин через backend (`/api/v1/login`) с хранением токена в runtime.
- Настраиваемый URL сервера в UI с сохранением в `localStorage`.
- Автоматическое подключение к signaling WebSocket и авто-переподключение.
- WebRTC-call lifecycle: `offer/answer/candidate`, входящий баннер, accept/reject.
- Управление локальными медиа-треками: микрофон, камера, screen share.
- Быстрое отключение медиа (`Quick Mute All`) с восстановлением предыдущего состояния.
- Видеопанель с управлением плитками/фокусом/fullscreen через `VideoStreamManager`.
- Демо-чат (локальная история в памяти, без серверной синхронизации).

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
- `src/index.js` — main process (окна, media permissions, IPC).
- `src/index.html` / `src/index.css` — renderer layout и стили.
- `src/config/server-config.js` — единая конфигурация API/WS URL.
- `src/login.js` — login flow.
- `src/websocket.js` — signaling transport, reconnect, shared runtime state.
- `src/webrtc.js` — peer connection lifecycle, reconnect логика RTC.
- `src/incoming.js` — входящие звонки (баннер, ringtone, accept/reject).
- `src/usersPanel.js` — список пользователей и выбор собеседника.
- `src/chat.js` — демо-чат.
- `src/videoManager.js` — управление видео-потоками и layout.
- `src/media/*` — аватар, локальные треки, состояния кнопок, call controls.
- `src/ui/*` — DOM refs, статус-индикаторы, модалка версии, resize панели.

Подробности:
- [Архитектура](docs/ARCHITECTURE.md)
- [API и Signaling](docs/PROTOCOL.md)
- [Технический долг и roadmap](analyze.md)
- [Code Review (текущее состояние)](CodeReview.md)

## Порядок загрузки скриптов
Проект использует shared global scope (без ESM/CommonJS в renderer). Корректность зависит от порядка `<script>` в `src/index.html`, особенно:
1. `ui/dom-elements.js`
2. `config/server-config.js`
3. runtime-модули (`login.js`, `webrtc.js`, `websocket.js`, `media/*`, `usersPanel.js`)

## Runtime-состояние (глобальные переменные)
Ключевые runtime-поля определяются в `src/websocket.js` и используются в других модулях:
- Идентификация: `Caller`, `Callee`, `apiKey`
- Signaling/RTC: `socket`, `pc`, `turn_config`
- Локальные треки/стримы: `micTrack`, `cameraTrack`, `displayStream`, `cameraStream`, `micStream`
- Sender-ы: `micSender`, `cameraSender`, `displaySender`
- UI call-state: `activeCall`, `pendingOffer`

## Ограничения
- Renderer пока на shared globals, без централизованного store.
- Чат работает как демо-режим (in-memory).
- В main process включены `nodeIntegration: true` и `contextIsolation: false`.
- Нет автотестов и линтера (скрипт `lint` заглушка).

## Рекомендации для production
- Перейти на `contextIsolation: true`, `nodeIntegration: false`, безопасный preload API.
- Использовать только `https://` и `wss://`.
- Вынести shared state в явный store/event bus.
- Добавить lint/format/test pipeline.

## Лицензия
MIT
