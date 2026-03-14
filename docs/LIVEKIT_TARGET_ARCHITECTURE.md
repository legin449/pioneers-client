# Целевая архитектура миграции на LiveKit

Актуализировано: 2026-03-14.

## Цель

Перевести проект с кастомного WebRTC signaling + `RTCPeerConnection` на схему:

- WebSocket используется для presence и call signaling высокого уровня;
- LiveKit используется как единственный media transport;
- legacy `webrtc.js` перестает быть центром звонка.

## Целевая модель по слоям

### 1. Авторизация и конфиг

Остаются без существенных изменений:

- `src/login.js`
- `src/session-storage.js`
- `src/config/server-config.js`
- `src/auth-state.js`

Что нужно добавить:

- конфиг LiveKit URL и endpoint получения token не должен быть захардкожен;
- настройки LiveKit должны собираться из server config или отдельного runtime config.

### 2. Signaling слой

`src/websocket.js` остается, но меняет ответственность.

Что оставляем:

- `connect`
- `update` / online users
- heartbeat / reconnect
- `call`
- `reject`
- `call_ended`

Что убираем после завершения миграции:

- `offer`
- `answer`
- `candidate`
- `turn_secret`

Новый смысл signaling:

- `call` сообщает собеседнику, что его приглашают в LiveKit room;
- payload должен содержать идентификатор комнаты и, при необходимости, метаданные вызова;
- accept/reject/end остаются на уровне приложения, не на уровне SDP.

### 3. LiveKit service

Нужен один центральный модуль, например на базе `src/livekit.js`, который станет каноничной точкой работы со звонком.

Он должен отвечать за:

- создание и хранение `Room`;
- `connectToRoom(roomName, token)`;
- `disconnectFromRoom(reason)`;
- публикацию локальных audio/video tracks;
- публикацию screen share;
- подписку на удаленные треки;
- обновление runtime state;
- маршрутизацию room events в UI.

Важно:

- `Room` не должен создаваться локальными переменными в разных файлах;
- во всем приложении должен существовать один каноничный active room state.

### 4. Runtime state

В `AppRuntime.state` нужен отдельный домен `livekit`, например:

```js
livekit: {
  room: null,
  roomName: '',
  connectionState: 'disconnected',
  localParticipantSid: '',
  remoteParticipants: []
}
```

После этого `call.activeCall` должен определяться от состояния LiveKit room, а не от `pc.connectionState`.

### 5. Local media controls

Текущее поведение модулей `avatar.js`, `local-tracks.js`, `call-controls.js` нужно перестроить так:

- микрофон:
  - создаем/переиспользуем local audio track;
  - publish/unpublish или mute/unmute через LiveKit participant/publication;
- камера:
  - создаем local video track;
  - publish/unpublish через LiveKit;
- screen share:
  - публикуем display track через LiveKit;
  - управление mute/unmute аудио шаринга делаем через LiveKit track publication.

Sender-ы `pc.addTrack()` и прямые зависимости от `RTCPeerConnection` должны исчезнуть.

### 6. Remote media rendering

`src/videoManager.js` можно оставить, но адаптировать к LiveKit.

Целевая схема:

- `RoomEvent.TrackSubscribed` -> добавить видео/аудио в `videoManager`;
- `RoomEvent.TrackUnsubscribed` / participant disconnect -> удалить плитки;
- avatar fallback должен строиться от наличия subscribed/published track-ов, а не от состояния peer connection.

### 7. Входящий и исходящий сценарии

#### Исходящий звонок

1. Пользователь выбирает `Callee`.
2. Клиент просит backend создать или выдать room identity/token.
3. Клиент подключается к LiveKit room.
4. Через WebSocket отправляется `call` с room metadata.
5. UI переходит в состояние исходящего звонка.

#### Входящий звонок

1. Приходит `call` через WebSocket.
2. Показывается incoming banner.
3. При accept клиент получает token и подключается в указанную LiveKit room.
4. После `RoomEvent.Connected` открываются in-call controls.

#### Завершение звонка

1. Пользователь нажимает завершение или получает `call_ended`.
2. Выполняется единый `leaveCall()`:
   - disconnect room;
   - cleanup local tracks/publications;
   - очистка UI;
   - сброс `Callee` и call state.

## Предлагаемая декомпозиция модулей

### Оставить и адаптировать

- `src/livekit.js` -> превратить в `room service`
- `src/websocket.js` -> только app signaling
- `src/videoManager.js` -> рендер подписанных потоков
- `src/media/call-controls.js` -> UI-кнопки, без прямой работы с `pc`
- `src/media/local-tracks.js` -> фабрика/кеш local tracks
- `src/media/avatar.js` -> fallback UI для LiveKit track presence

### Постепенно вывести из эксплуатации

- `src/webrtc.js`
- `handleIncomingOffer/getOffer/getAnswer/createOffer`
- обработку `offer/answer/candidate/turn_secret`

## Граница удаления legacy

`src/webrtc.js` можно удалять только когда одновременно выполнены условия:

1. Incoming и outgoing звонки работают без SDP/ICE.
2. Камера и микрофон публикуются только через LiveKit.
3. Screen share работает через LiveKit.
4. Завершение звонка и reconnect не зависят от `pc`.
5. UI-статусы больше не читают `pc.connectionState`.

До этого момента допустим адаптерный слой, но не смешивание двух каноничных состояний в одном и том же user flow.
