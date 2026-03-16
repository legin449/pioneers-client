# Pioneers Client

Electron-клиент для авторизации, presence, LiveKit-звонков, screen share и чата с сервером.

Последняя актуализация документации: 2026-03-17.

## Что есть сейчас

- Логин через backend `POST /api/v1/login`.
- Хранение auth-сессии в runtime, `localStorage` и IPC-backed файле `userData/auth-session.json`.
- Авто-refresh токена и `authFetch(...)` с повтором запроса после `401`.
- Presence и app-level signaling через WebSocket с heartbeat, backoff reconnect и ручным fallback.
- Звонки в модели `LiveKit-first`:
  - исходящий звонок;
  - входящий accept/reject;
  - завершение локально и удаленно;
  - invite пользователя в уже активную room.
- Локальные медиа:
  - микрофон;
  - камера;
  - screen share;
  - mute/unmute audio у screen share;
  - quick mute all с восстановлением предыдущего состояния.
- Linux audio-router fallback для screen share audio через native `build/modules/audio_router_rs.node`.
- Видеопанель с tile/focus/fullscreen UX.
- Чат с сервером:
  - история сообщений;
  - отправка и получение файлов (изображения, видео, аудио);
  - drag-and-drop для файлов;
  - полноразмерный просмотр изображений и видео (клик по файлу);
  - системные уведомления о звонках;
  - сортировка по timestamp;
  - прокрутка вниз при новых сообщениях и открытии чата.
- Пользователи:
  - список онлайн с индикаторами статуса;
  - сортировка по последним взаимодействиям (звонки, сообщения);
  - бейджи непрочитанных сообщений;
  - автовыбор пользователя при начале звонка.
- Runtime error hooks и служебные UI-статусы.

## Технологии

- Electron Forge + webpack
- Electron `41.0.2`
- `livekit-client`
- WebSocket signaling
- HTTP API

## Команды

```bash
npm install
npm run start
npm run package
npm run make
```

Сейчас в `package.json` нет полноценных `test` и `lint` пайплайнов: есть только `lint`, который выводит заглушку.

## Структура проекта

- `src/main.js` — main process: окна, permissions, IPC, display capture grant, auth-session file IO, native audio-router bridge.
- `src/preload.js` — безопасный bridge `window.appBridge.invoke(...)`.
- `src/renderer.js` — точка входа renderer-слоя.
- `src/core/app-runtime.js` — каноничный runtime-store и event bus.
- `src/core/call-session-runtime.js` — общий cleanup звонка и UI reset.
- `src/core/video-manager-runtime.js` — shared runtime-обертка над video manager.
- `src/config/server-config.js` — API/WS/LiveKit URLs и их persistence.
- `src/features/auth/*` — auth state, login, refresh, session persistence.
- `src/features/call/*` — incoming-call UX, LiveKit lifecycle, video manager.
- `src/features/presence/*` — WebSocket signaling, signaling transport, online users, room invites.
- `src/features/chat/*` — чат с сервером: сообщения, файлы, системные уведомления.
- `src/media/*` — локальные треки, screen share runtime, аватары, media controls.
- `src/ui/*` — DOM refs, app status, audio notifications, resize, bootstrap, version modal.

## Документация

- [README](README.md) — краткий обзор проекта и текущих ограничений.
- [Архитектура](docs/ARCHITECTURE.md) — слои приложения и runtime-модель.
- [Протокол](docs/PROTOCOL.md) — HTTP API, auth/session transport и WebSocket signaling.
- [План оставшихся работ](docs/LIVEKIT_MIGRATION_PLAN.md) — не исторические фазы, а текущий backlog.

## Runtime state

Каноничное состояние хранится в `window.AppRuntime.state`:

- `auth` — токен, credentials, refresh promise.
- `call` — `caller`, `callee`, `activeCall`.
- `media` — локальные tracks/streams и quick mute snapshot.
- `livekit` — active room, `roomName`, `connectionState`, participants.
- `ws` — socket и состояние reconnect/heartbeat.
- `ui` — ссылки на incoming-call элементы.

Auth/call/signaling состояние больше не размазано по `window.*`-глобалам и читается через `AppRuntime.state` и модульные helper-ы. В media-домене еще остаются исторические runtime-поля уровня stream/track, но старые `*Sender`-поля уже удалены.

## Ограничения

- Signaling-протокол не версионирован.
- Packaging parity с историческим `electron-builder` еще не восстановлена один в один.
- LiveKit token endpoint по умолчанию environment-specific и требует настройки вне локального окружения.

## Лицензия

MIT
