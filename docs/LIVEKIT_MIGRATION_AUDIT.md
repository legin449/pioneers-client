# Аудит миграции на LiveKit

Актуализировано: 2026-03-15.

## Контекст

Сверка велась между:

- текущим проектом: `/home/oleg/pioneers-client`
- оригиналом: `/home/oleg/test/pioneers-client`

Вывод по состоянию ветки: миграция уже завершила главный технический переход. Проект больше не является гибридом между старым WebRTC-путем и новым transport-слоем. Каноничная схема сейчас такая:

- WebSocket — presence и signaling высокого уровня;
- LiveKit — media transport;
- `webrtc.js` удален;
- общий cleanup звонка живет в `src/core/call-session-runtime.js`.

## Что точно закрыто

### 1. Звонок больше не держится на `RTCPeerConnection`

- исходящий и входящий flow завязаны на `src/features/call/livekit.js`;
- `AppRuntime.state.livekit` стал каноничным runtime-доменом звонка;
- локальные `microphone`, `camera` и `screen share` публикуются через LiveKit;
- remote tracks синхронизируются через `RoomEvent.*`.

### 2. Signaling упрощен до app-level событий

Основной flow в `src/features/presence/websocket.js` использует:

- `call`
- `reject`
- `call_ended`
- `update`

`offer`, `answer`, `candidate`, `turn_secret` больше не участвуют в основном пользовательском сценарии.

### 3. Общий call lifecycle централизован

- `src/core/call-session-runtime.js` выполняет единый reset;
- logout, remote end, reject и local hangup больше не держат собственные разрозненные cleanup-ветки;
- UI и media reset вызываются согласованно.

### 4. Electron-side регрессии после перехода на Forge восстановлены

Ранее потерянные части уже возвращены:

- preload IPC bridge;
- `auth-session:*` handlers;
- `get-app-version` и `get-app-author`;
- `audio-router:start/stop`;
- native resource `build/modules/audio_router_rs.node`;
- упаковка `.node` ресурса через `forge.config.js`.

### 5. Конфиг LiveKit вынесен из жестких хардкодов transport-слоя

- LiveKit websocket URL хранится отдельно от API base URL;
- LiveKit token endpoint настраивается отдельно;
- эти значения переживают перезапуск через `localStorage`.

## Что еще остается открытым

### 1. Нужно формализовать backend contract для token endpoint

Клиент уже отправляет `roomName` и строит signaling вокруг него. Для стабильного incoming/outgoing flow backend должен:

- либо уважать переданный `roomName`,
- либо возвращать каноничное `roomName` вместе с token.

Это самый важный внешний контракт во всей миграции.

### 2. Нужно окончательно зафиксировать payload `call`

Сейчас в нем уже используются:

- `provider`
- `callId`
- `createdAt`
- `roomName`

Для room invite дополнительно идут:

- `invitation`
- `fromRoom`
- `caller`
- `callee`

Следующий шаг не технический, а контрактный: закрепить это с backend и документацией.

### 3. Нужен ручной QA реальных сценариев

Минимальный список для проверки:

- исходящий звонок;
- входящий звонок и accept;
- reject;
- local end / remote end;
- reconnect WebSocket во время звонка;
- camera on/off;
- mute/unmute mic;
- screen share start/stop;
- screen share audio через native router на Linux;
- startup restore auth-session и version modal.

### 4. Нужно дочистить legacy-хвосты

Остались не архитектурные, а санитарные хвосты:

- удалить ignored-ветки deprecated signaling типов;
- сократить alias/global compatibility слой там, где он уже не нужен;
- обновить naming в нескольких местах, где остались исторические `sender` semantics.

## Остаточные риски

### 1. Разъезд `roomName` между клиентом и token backend

Если backend проигнорирует `roomName`, два клиента могут подключиться в разные комнаты даже при корректном WebSocket `call`.

### 2. Неполная parity по packaging targets

Сейчас рабочая сборка ориентирована на Electron Forge. Исторические `electron-builder` distributable targets не перенесены в полном объеме.

### 3. Отсутствие автотестов на runtime/media сценарии

Это не блокирует работу приложения, но увеличивает риск тихих регрессий при следующих изменениях call flow.

## Вывод

Миграцию уже корректнее считать не "переходом с WebRTC", а этапом стабилизации уже готовой `LiveKit-first` архитектуры.

Главные незакрытые задачи сейчас:

- контракт `roomName` и token endpoint;
- ручной QA ключевых сценариев;
- cleanup deprecated signaling и compatibility-хвостов;
- полировка packaging и test pipeline.
