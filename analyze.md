# Technical Analysis

Актуализировано: 2026-03-14.

## Что изменилось относительно оригинала

- Проект ушел от `webrtc.js` и `RTCPeerConnection` как основы call flow.
- Основной transport для звонка теперь LiveKit.
- Signaling упрощен до app-level событий.
- Сборка переведена на Electron Forge + webpack.

## Что уже хорошо

- Один каноничный LiveKit room lifecycle.
- WebSocket reconnect и auth refresh сохранились.
- Локальные медиа и screen share интегрированы в новую архитектуру.
- Восстановлен preload/main IPC для auth-session, version modal и audio-router.

## Что еще требует внимания

### 1. Packaging parity

В оригинале были отдельные `electron-builder` цели:

- `dist:win`
- `dist:mac`
- `dist:archlinux`
- `dist:appimage`

В текущей ветке основной путь сборки уже Forge-first. Если нужна полная функциональная parity по артефактам, это отдельная задача.

### 2. LiveKit token contract

Сейчас клиент ожидает, что backend:

- примет `roomName`, либо
- вернет согласованный `roomName` вместе с token.

Это внешний контракт, который стоит формализовать.

### 3. Legacy globals

`AppRuntime.state` уже стал каноничным store, но часть модулей все еще работает через alias-глобалы. Это не критично для текущей ветки, но усложняет поддержку.

### 4. Deprecated signaling types

`offer`, `answer`, `candidate`, `turn_secret` больше не нужны для рабочего сценария, но еще видны как ignored-ветки в `websocket.js`.

### 5. Автотесты

В оригинале были unit tests для части media-логики, а в текущей ветке test script не настроен. Это не ломает приложение напрямую, но увеличивает риск регрессий.

## Рекомендуемый следующий шаг

1. Решить, нужна ли полная parity по packaging targets.
2. Зафиксировать backend contract для LiveKit token endpoint.
3. Очистить deprecated signaling ветки после backend rollout.
4. Вернуть хотя бы минимальный test pipeline для media/runtime сценариев.
