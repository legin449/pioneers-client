# Аудит миграции на LiveKit

Актуализировано: 2026-03-14.

## Контекст

Базой для сравнения взяты:

- текущий проект: `/home/oleg/pioneers-client`
- оригинал: `/home/oleg/test/pioneers-client`

Сейчас проект уже не является гибридом в прежнем смысле. Основной call flow переведен на схему:

- WebSocket отвечает за presence и app-level signaling;
- LiveKit отвечает за media transport;
- legacy `webrtc.js` удален;
- общий call cleanup вынесен в `src/core/call-session-runtime.js`.

## Что уже сделано

### 1. Сборка и модульный граф стабилизированы

- проект работает на `Electron Forge + webpack`;
- устранены runtime ошибки после перехода на webpack;
- circular dependencies в `src/renderer.js` больше не фиксируются.

### 2. LiveKit стал каноничным transport-слоем

- `src/livekit.js` хранит active `Room` и состояние подключения;
- `AppRuntime.state.livekit` является основным runtime-доменом звонка;
- локальные `microphone`, `camera` и `screen share` публикуются через LiveKit;
- room events используются для remote tracks и локального screen share preview.

### 3. Signaling переведен на app-level события

В `src/websocket.js` основной сценарий использует:

- `call`
- `reject`
- `call_ended`
- `update`

Сигнал `media_state` больше не нужен: наличие камеры и screen share определяется по фактическим LiveKit tracks и tile streams.

Legacy события `offer`, `answer`, `candidate`, `turn_secret` больше не участвуют в основном пользовательском сценарии.

### 4. Общий call lifecycle вынесен в отдельный runtime-модуль

- `src/core/call-session-runtime.js` отвечает за единый cleanup;
- завершение звонка больше не зависит от `RTCPeerConnection`;
- `src/login.js`, `src/websocket.js` и UI-слой используют общий call-session API.

### 5. Конфиг LiveKit вынесен из transport-layer хардкодов

- LiveKit URL и token endpoint теперь берутся из `src/config/server-config.js`;
- текущий runtime может хранить эти значения отдельно от базового API/WebSocket URL.

## Что еще требует внимания

### 0. Восстановить потерянный Electron-side функционал после перехода на Forge

Во время сверки с оригиналом были найдены реальные регрессии вне LiveKit-слоя:

- пропавший preload IPC bridge;
- пропавшие `auth-session:*` handlers;
- пропавшие `get-app-version/get-app-author`;
- пропавшие `audio-router:start/stop`;
- отсутствие `build/modules/audio_router_rs.node` в текущем дереве проекта.

На 2026-03-14 это уже исправлено в текущей ветке:

- `src/main.js` снова обслуживает нужные IPC каналы;
- `src/preload.js` снова публикует `window.appBridge.invoke(...)`;
- `src/session-storage.js` снова использует IPC-backed persistence;
- `build/modules/audio_router_rs.node` и сопутствующие build resources возвращены;
- `forge.config.js` обновлен для упаковки native `.node` ресурсов.

### 1. Проверить backend contract для LiveKit token endpoint

Клиент теперь отправляет `roomName` при запросе токена и использует его же в payload `call`.

Открытый вопрос:

- backend должен либо уважать переданный `roomName`, либо возвращать согласованный `roomName` вместе с token.

Это сейчас самый важный внешний контракт для корректного incoming/outgoing flow.

### 2. Довести signaling payload до окончательной формы

Сейчас в `call` уже передаются:

- `provider`
- `callId`
- `createdAt`
- `roomName`

Следующий логичный шаг:

- закрепить этот контракт и при необходимости синхронизировать его с backend/documentation.

### 3. Довести QA и telemetry для room/track contract

В `src/livekit.js` уже добавлены диагностические логи по:

- запросу token и итоговому `roomName`;
- подключению к комнате;
- подписке и отписке от remote tracks;
- локальной публикации screen share.

Это должно помочь быстро понять, подключаются ли оба клиента в одну room и действительно ли приходят remote track subscriptions.

### 4. Обновить документацию под текущее состояние

`docs/LIVEKIT_TARGET_ARCHITECTURE.md` и `docs/LIVEKIT_MIGRATION_PLAN.md` уже частично обновлены, но audit раньше описывал старое гибридное состояние.

После текущего этапа стоит считать актуальным следующее:

- `RTCPeerConnection` больше не является частью основного call lifecycle;
- `webrtc.js` больше не существует;
- screen share и local media уже живут в LiveKit-first модели.

## Остаточные риски

### 1. Логика входящего звонка зависит от корректного `roomName`

Если token backend проигнорирует `roomName`, у двух клиентов могут получиться разные комнаты даже при корректном WebSocket `call`.

### 2. Нужен ручной QA ключевых сценариев

Минимально важно проверить:

- исходящий звонок;
- входящий звонок и accept;
- reject;
- local end / remote end;
- свой preview screen share;
- screen share stop;
- screen share audio через native router на Linux;
- version modal и startup restore auth-session после перезапуска приложения;
- reconnect WebSocket во время звонка.

### 3. Решить вопрос packaging parity с оригиналом

С точки зрения desktop distribution часть функциональности пока не перенесена один в один:

- в оригинале были `electron-builder` цели под `portable/dmg/pacman/AppImage`;
- текущая ветка подтверждена на `electron-forge package`, но не повторяет весь набор исторических distributable targets.

## Короткий вывод

Миграция уже перешла из стадии "гибридного черновика" в стадию LiveKit-first реализации.

Главные незавершенные задачи теперь не в удалении legacy WebRTC, а в:

- финализации signaling/token contract;
- ручной проверке call flow;
- полировке runtime/UI поведения в реальных звонках.
