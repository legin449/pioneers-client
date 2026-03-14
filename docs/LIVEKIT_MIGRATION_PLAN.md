# План миграции на LiveKit

Актуализировано: 2026-03-14.

## Принцип миграции

Миграция пойдет в два больших шага:

1. Стабилизировать гибридную ветку, чтобы приложение снова собиралось и имело один каноничный сценарий звонка.
2. Поэтапно убрать legacy WebRTC после переноса media lifecycle на LiveKit.

## Промежуточный статус

На 2026-03-14 уже сделано:

- проект стабильно собирается на webpack;
- `Room` централизован в `src/livekit.js`;
- LiveKit URL и token endpoint вынесены из transport-layer хардкодов в config;
- incoming/outgoing flow использует app-level `call/reject/call_ended`, а legacy `offer/answer/candidate` больше не участвуют в основном сценарии;
- локальные `microphone/camera/screen share` уже публикуются через LiveKit;
- обычные local media path больше не используют `pc.addTrack/removeTrack`;
- из runtime-кода удалены `pendingOffer`, `turn_config`, `status:peer` и неиспользуемый `screen-share-utils`;
- legacy `webrtc.js` удален, общий cleanup вынесен в `core/call-session-runtime.js`;
- основные circular dependencies после миграции на webpack устранены.

## Фаза 0. Стабилизация текущей ветки

Цель: вернуть проект в рабочее состояние без расширения функциональности.

### Задачи

- Исправить `src/incoming.js`, чтобы сборка проходила.
- Убрать конфликт между legacy incoming offer flow и новым `call` flow.
- Определить, какой сценарий сейчас временно является каноничным:
  - вариант A: только `call` + LiveKit room;
  - вариант B: временно оставить `offer/answer`, но не смешивать это с LiveKit в одном accept path.
- Убрать очевидные поломки:
  - `scheduledOfferId` без объявления;
  - несовпадение сигнатур `showIncomingCall(...)`;
  - локальные `Room()` без сохранения общего состояния;
  - `activeCall = false` сразу после исходящего `room.connect(...)`.

### Результат фазы

- приложение бандлится;
- входящий и исходящий сценарий не находятся в "двойной" логике;
- есть минимально стабильная отправная точка для дальнейшей миграции.

## Фаза 1. Ввести единый LiveKit service

Цель: убрать создание `Room` в разных местах и сделать один каноничный lifecycle звонка.

### Задачи

- Переписать `src/livekit.js` в service-слой.
- Добавить API уровня приложения:
  - `startOutgoingCall(callee)`
  - `acceptIncomingCall(callInfo)`
  - `rejectIncomingCall(callInfo)`
  - `leaveCall(reason)`
  - `connectRoom(...)`
  - `disconnectRoom(...)`
- Хранить `room`, `roomName`, `connectionState` и participant state в одном месте.
- Добавить домен `livekit` в `AppRuntime.state`.

### Файлы

- `src/livekit.js`
- `src/core/app-runtime.js`
- `src/auth-state.js` или отдельный `call-state` модуль при необходимости

### Критерии готовности

- `Room` создается только в одном модуле;
- UI и другие модули получают room state централизованно;
- завершение звонка не зависит от прямого доступа к локальной переменной `room`.

## Фаза 2. Перенести signaling на модель "call metadata"

Цель: сохранить WebSocket для координации, но убрать зависимость от SDP/ICE.

### Задачи

- Определить payload для `call`, например:
  - `roomName`
  - `caller`
  - `callee`
  - опционально `displayName`, `callId`, `createdAt`
- Изменить входящий сценарий:
  - `websocket.js` получает `call`;
  - `incoming.js` показывает баннер по `callInfo`;
  - accept/reject работают только с этим payload.
- Оставить `reject` и `call_ended` как app-level события.
- Постепенно перестать использовать:
  - `offer`
  - `answer`
  - `candidate`
  - `turn_secret`

### Файлы

- `src/websocket.js`
- `src/incoming.js`
- backend signaling contract

### Критерии готовности

- входящий звонок больше не зависит от `pendingOffer`;
- accept path не вызывает `getOffer()` / `createAnswer()`;
- `turn_config` больше не нужен для базового call flow.

## Фаза 3. Перенести local audio/video lifecycle

Цель: перевести микрофон и камеру на LiveKit publications.

### Задачи

- Отвязать `src/media/local-tracks.js` от `pc.addTrack/removeTrack`.
- Сделать слой:
  - `ensureLocalMicTrack()`
  - `ensureLocalCameraTrack()`
  - `publishLocalMic()`
  - `publishLocalCamera()`
  - `mute/unmute`
  - `unpublish`
- Адаптировать `src/media/call-controls.js` под LiveKit publication state.
- Обновить `src/media/button-state.js`, чтобы оно читало состояние не из `pc`, а из room/publications.

### Файлы

- `src/media/local-tracks.js`
- `src/media/call-controls.js`
- `src/media/button-state.js`

### Критерии готовности

- камера и микрофон работают без `pc`;
- кнопки состояния не читают `pc.connectionState`;
- нет прямого `addTrack/removeTrack` для обычных медиа.

## Фаза 4. Перенести remote tracks и video layout

Цель: сделать LiveKit единственным источником удаленных медиа в UI.

### Задачи

- Подписать `RoomEvent.TrackSubscribed`, `TrackUnsubscribed`, `ParticipantConnected`, `ParticipantDisconnected`.
- Адаптировать `videoManager` к LiveKit media stream/track lifecycle.
- Пересобрать avatar fallback на основе присутствия remote/local publications.

### Файлы

- `src/livekit.js`
- `src/videoManager.js`
- `src/media/avatar.js`
- `src/websocket.js` или другой модуль, если обработчики будут вынесены

### Критерии готовности

- remote media отображается только через события LiveKit;
- отключение участника корректно очищает плитки;
- avatar fallback не зависит от legacy peer state.

## Фаза 5. Перенести screen share

Цель: убрать зависимость screen share от sender-ов `RTCPeerConnection`.

### Задачи

- Публиковать display/video/audio track через LiveKit.
- Сохранить Linux/audio-router fallback, если он нужен, но отвязать его от peer sender-ов.
- Переписать stop/start screen share cleanup через LiveKit publications.

### Файлы

- `src/media/call-controls.js`
- `src/media/screen-share-utils.js`
- `src/livekit.js`

### Критерии готовности

- screen share стартует и останавливается без `displaySender`;
- mute/unmute аудио шаринга работает без `pc`;
- cleanup после stop не оставляет висячих публикаций.

## Фаза 6. Удалить legacy WebRTC слой

Цель: завершить миграцию и убрать старый транспорт.

### Задачи

- Удалить обработку `offer/answer/candidate/turn_secret` из `src/websocket.js`.
- Удалить или радикально сократить `src/webrtc.js`.
- Выпилить обращения к:
  - `pc`
  - `turn_config`
  - sender-ам
  - `getOffer/getAnswer/createOffer`
- Обновить `src/ui/app-status.js` на отображение статуса LiveKit room вместо peer connection.

### Критерии готовности

- в приложении нет user-facing сценариев, завязанных на `RTCPeerConnection`;
- `pc` больше не участвует в call lifecycle;
- старый signaling контракт не нужен для звонка.

## Фаза 7. Тестирование и регрессия

Цель: проверить, что миграция не сломала базовые сценарии.

### Минимальный тестовый набор

- логин и восстановление сессии;
- список онлайн-пользователей;
- исходящий звонок;
- входящий звонок;
- reject звонка;
- завершение звонка локально и удаленно;
- reconnect WebSocket во время звонка;
- mute/unmute микрофона;
- камера on/off;
- screen share start/stop;
- cleanup после разрыва.

### Что стоит добавить в автотесты

- unit-тесты на нормализацию signaling payload;
- unit-тесты на room state transitions;
- smoke-тесты на `leaveCall()` cleanup;
- отдельный чек на отсутствие импорта и записи в mutable ES module bindings.

## Рекомендуемый порядок работ на ближайшие итерации

### Итерация 1

- закрыть Фазу 0;
- определить финальный payload для `call`;
- сделать единый `Room` service.

### Итерация 2

- перевести incoming/outgoing flow на `call metadata`;
- перестать использовать `pendingOffer` в основном сценарии.

### Итерация 3

- перевести микрофон и камеру на LiveKit publications;
- обновить call controls.

### Итерация 4

- перевести remote tracks и screen share;
- удалить основной объем legacy WebRTC.

## Чеклист выполнения

- [x] Сборка проходит без ошибок
- [x] Есть единый service для `Room`
- [x] Incoming call не зависит от `offer`
- [x] Outgoing call не зависит от `createOffer()`
- [x] Камера работает через LiveKit
- [x] Микрофон работает через LiveKit
- [x] Screen share работает через LiveKit
- [x] Завершение звонка делает единый cleanup
- [x] `websocket.js` не обрабатывает SDP/ICE
- [x] `webrtc.js` удален или больше не участвует в звонке
