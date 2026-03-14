# Аудит миграции на LiveKit

Актуализировано: 2026-03-14.

## Контекст

Базой для сравнения взяты:

- текущий проект: `/home/oleg/pioneers-client`
- оригинал: `/home/oleg/test/pioneers-client`
- исходные документы оригинала: `docs/ARCHITECTURE.md`, `docs/PROTOCOL.md`

Сейчас проект находится в промежуточной стадии:

- signaling по WebSocket все еще является основным каналом координации звонка;
- legacy `RTCPeerConnection` все еще активно используется в жизненном цикле звонка и media controls;
- параллельно уже начата интеграция `livekit-client` для входящих и исходящих звонков.

Итог: это не полная миграция на LiveKit, а гибридный черновик, где новый стек уже подключен, но старый еще не выведен из эксплуатации.

## Что уже сделано

### 1. Подключены зависимости и новая сборка

- В `package.json` добавлены `livekit-client`, `@livekit/components-react`, `@livekit/components-styles`.
- Проект уже переведен на Electron Forge + webpack entry через `src/main.js` и `src/renderer.js`.

### 2. Начат вынос общего auth state

- Появился `src/auth-state.js` с `Caller`, `Callee`, `apiKey` и setter-функциями.
- Часть модулей уже переведена с прямой записи в глобалы на импортируемое состояние.

### 3. Начата интеграция LiveKit в call flow

- В `src/livekit.js` есть заготовки `GetLiveKitToken()`, `SendCall()` и `handleIncomingCall()`.
- В `src/media/call-controls.js` исходящий звонок уже пытается:
  - подготовить локальные медиа;
  - получить LiveKit token;
  - подключиться к комнате;
  - отправить сигнал `call` через WebSocket.
- В `src/incoming.js` принятие входящего звонка уже пытается:
  - получить LiveKit token;
  - создать `Room`;
  - подключиться к LiveKit.

### 4. Сохранен существующий signaling-контур

- `src/websocket.js` по-прежнему отвечает за:
  - регистрацию пользователя;
  - heartbeat/reconnect;
  - события `call`, `reject`, `call_ended`, `update`, `turn_secret`;
  - доставку legacy `offer` / `answer` / `candidate`.

Это полезно: presence и "ringing" уже можно оставить на WebSocket даже после отказа от кастомного WebRTC.

## Что еще остается legacy WebRTC

Ниже перечислены зоны, которые все еще завязаны на `pc`, SDP и ICE:

- `src/webrtc.js`
  - создание/сброс `RTCPeerConnection`;
  - offer/answer/candidate;
  - reconnect окна;
  - статус peer connection;
- `src/incoming.js`
  - логика `handleIncomingOffer()` и `processOffer()`;
  - создание `RTCPeerConnection` на входящем offer;
- `src/websocket.js`
  - обработка `offer`, `answer`, `candidate`, `turn_secret`;
- `src/media/local-tracks.js`
  - attach/remove треков через `pc.addTrack()` и sender-ы;
- `src/media/avatar.js`
  - логика опирается на `pc`, `activeCall`, sender-ы и peer lifecycle;
- `src/media/call-controls.js`
  - screen share публикуется через peer senders;
  - состояние звонка проверяется через `pc.connectionState`;
- `src/ui/app-status.js`
  - отражает статус legacy WebRTC.

Вывод: основная миграция еще впереди. Пока LiveKit добавлен поверх существующей модели, а не вместо нее.

## Текущие стопперы

### 1. Проект сейчас не собирается

При bundling `src/renderer.js` возникает ошибка:

`Cannot assign to import "pc"` в `src/incoming.js`

Причина:

- в `src/incoming.js` импортируется `pc` из `src/webrtc.js`;
- ниже есть присваивание `pc = new RTCPeerConnection(turn_config)`;
- импортируемые биндинги в ES modules неизменяемы.

Это означает, что ветка миграции сейчас не находится даже в минимально стабильном состоянии.

### 2. `src/incoming.js` находится в конфликтном состоянии

В файле одновременно живут две несовместимые модели:

- новая модель: `Room`, `RoomEvent`, `GetLiveKitToken()`;
- старая модель: `pendingOffer`, `handleIncomingOffer()`, `processOffer()`, `pc`, `turn_config`.

Дополнительно видны логические поломки:

- `showIncomingCall()` больше не принимает `offer`, но внизу все еще вызывается как `showIncomingCall(caller, { caller, data: offerData })`;
- внутри `showIncomingCall()` используется `scheduledOfferId`, но он не определен;
- `activeOfferId` добавлен, но корректно не заполняется;
- при accept скрытие баннера входящего звонка было частично убрано, а сценарий завершения не доведен.

### 3. `src/livekit.js` пока является заготовкой, а не единым service-слоем

Текущие проблемы:

- хардкод `http://192.168.77.54:8080/api/v1/GetToken`;
- хардкод `wss://livekit.zloilegin.ru`;
- нет общего singleton/manager для `Room`;
- не хранится room state в `AppRuntime`;
- есть дублирование таймаутов и runtime state из legacy `webrtc.js`;
- `handleIncomingCall()` фактически только показывает баннер.

### 4. Исходящий звонок через LiveKit не доведен до конца

В `src/media/call-controls.js`:

- создается новый `Room()` локальной переменной;
- соединение не складывается в общий runtime/service;
- после `room.connect(...)` выставляется `activeCall = false`;
- `resetCallSession()` все еще заточен под закрытие `pc`, а не `room`;
- кнопка завершения звонка по-прежнему сбрасывает legacy WebRTC session.

По сути, исходящий сценарий сейчас пытается "войти в LiveKit", но приложение не считает это полноценной активной сессией.

### 5. Media controls все еще привязаны к peer sender-ам

Даже если `Room.connect()` сработает, текущие кнопки камеры, микрофона и шаринга не смогут считаться завершенно мигрированными, потому что они управляют:

- `pc.addTrack/removeTrack`;
- sender-ами (`cameraSender`, `micSender`, `displaySender`);
- локальными потоками как частью legacy WebRTC lifecycle.

Для LiveKit нужен отдельный слой публикации/unpublish и состояние publication-ов.

## Что логично сохранить

При миграции не обязательно выбрасывать все существующие модули.

Стоит сохранить:

- `src/websocket.js` как transport для presence, списка онлайн-пользователей и событий "звонок / отклонение / завершение";
- `src/usersPanel.js` как UI выбора собеседника;
- `src/login.js`, `src/session-storage.js`, `src/config/server-config.js` как auth/config слой;
- `src/videoManager.js` как слой рендера плиток, если адаптировать его под LiveKit tracks/streams;
- UI-обвязку `src/media/button-state.js`, если перевести источники состояния с `pc` на `room/publications`.

## Рекомендуемая стратегия миграции

Самый безопасный путь:

1. Не пытаться сразу удалить весь legacy WebRTC.
2. Сначала стабилизировать гибридную ветку:
   - один service для LiveKit room;
   - один сценарий incoming/outgoing;
   - единый `leaveCall()`.
3. После этого по очереди перевести:
   - локальные треки;
   - удаленные треки;
   - screen share;
   - call status и cleanup.
4. И только затем удалять `offer/answer/candidate`, `turn_secret`, `pc` и связанные reconnect-механизмы.

## Короткий вывод

Миграция уже начата в правильном месте: через отделение signaling от media transport.

Но сейчас кодовая база находится между двумя архитектурами. Главная задача следующего этапа не "добавить еще немного LiveKit", а сделать единственную каноничную модель звонка, где:

- WebSocket отвечает за координацию;
- LiveKit отвечает за медиа;
- legacy WebRTC больше не участвует в call lifecycle.
