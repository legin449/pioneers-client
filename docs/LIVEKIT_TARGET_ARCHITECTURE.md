# Целевая архитектура LiveKit

Актуализировано: 2026-03-15.

## Цель

Каноничная архитектура проекта должна выглядеть так:

- WebSocket используется для presence и app-level signaling;
- LiveKit используется как единственный media transport;
- lifecycle звонка управляется централизованно;
- UI читает состояние из runtime и LiveKit-событий, а не из peer-specific примитивов.

Важное уточнение по состоянию на 2026-03-15: большая часть этой целевой архитектуры уже достигнута. Документ описывает и целевую модель, и оставшийся разрыв до полностью вычищенного состояния.

## 1. Авторизация и конфиг

Модули:

- `src/features/auth/login.js`
- `src/features/auth/session-storage.js`
- `src/features/auth/auth-state.js`
- `src/config/server-config.js`

Целевая модель:

- auth/session живут отдельно от звонка;
- API base URL, WebSocket URL, LiveKit URL и token endpoint настраиваются независимо;
- session restore переживает перезапуск приложения.

Статус:

- достигнуто;
- осталось только убрать environment-specific дефолты из документации/деплоя и формализовать backend contract для token endpoint.

## 2. Signaling слой

Модуль: `src/features/presence/websocket.js`

Целевая ответственность:

- `connect`
- `update` / online users
- heartbeat / reconnect
- `call`
- `reject`
- `call_ended`

Что не должно быть частью рабочего пути:

- `offer`
- `answer`
- `candidate`
- `turn_secret`

Целевой смысл signaling:

- `call` сообщает собеседнику, что его приглашают в конкретную LiveKit room;
- payload содержит `roomName` и call metadata;
- accept/reject/end остаются на уровне приложения, а не SDP.

Статус:

- целевая модель уже работает;
- в коде еще остались ignored-ветки deprecated типов, которые нужно удалить как финальный cleanup.

## 3. LiveKit service

Модуль: `src/features/call/livekit.js`

Целевая ответственность:

- создание и хранение единственного active `Room`;
- получение token и согласование `roomName`;
- connect/disconnect lifecycle;
- публикация локальных audio/video tracks;
- публикация screen share и screen share audio;
- подписка на удаленные треки;
- синхронизация runtime state;
- маршрутизация room events в UI и video manager.

Статус:

- по сути уже достигнуто;
- незакрытый хвост только в полировке naming и вычищении compatibility-слоя.

## 4. Runtime state

Каноничный store: `window.AppRuntime.state`

Целевые домены:

```js
{
  auth: {},
  call: {},
  media: {},
  livekit: {
    room: null,
    roomName: '',
    connectionState: 'disconnected',
    participants: []
  },
  ws: {},
  ui: {}
}
```

Целевая интерпретация:

- `livekit` описывает состояние media/session transport;
- `call.activeCall` является производным пользовательским состоянием звонка;
- alias-глобалы существуют только как временный compatibility layer.

Статус:

- достигнуто частично;
- store уже каноничен, но compatibility aliases и исторические media-поля еще остаются.

## 5. Local media controls

Модули:

- `src/media/local-tracks.js`
- `src/media/call-controls.js`
- `src/media/button-state.js`
- `src/media/screen-share-runtime.js`

Целевая модель:

- микрофон и камера живут как local tracks с публикацией через LiveKit;
- screen share публикуется через LiveKit;
- mute/unmute и quick mute работают на уровне track/publication state;
- UI не зависит от `RTCPeerConnection`.

Статус:

- фактически достигнуто;
- остались исторические имена некоторых runtime-полей (`displaySender`, `cameraSender`, `micSender`), которые уже не отражают реальную модель.

## 6. Remote media rendering

Модули:

- `src/features/call/videoManager.js`
- `src/core/video-manager-runtime.js`
- `src/media/avatar.js`

Целевая схема:

- `RoomEvent.TrackSubscribed` добавляет remote media в video manager;
- `TrackUnsubscribed` и participant disconnect очищают плитки;
- avatar fallback строится на фактическом наличии track-ов.

Статус:

- целевая схема реализована;
- дальнейшая работа здесь скорее про UI polish, чем про миграцию.

## 7. Пользовательские сценарии

### Исходящий звонок

1. Пользователь выбирает `Callee`.
2. Клиент получает token и room metadata.
3. Клиент подключается к LiveKit room.
4. Через WebSocket отправляется `call` с `roomName`.
5. UI переходит в in-call состояние.

### Входящий звонок

1. Через WebSocket приходит `call`.
2. Показывается incoming banner.
3. При accept клиент получает token и подключается в указанную room.
4. После `RoomEvent.Connected` открываются in-call controls.

### Завершение звонка

1. Пользователь нажимает завершение или получает `call_ended`.
2. Выполняется единый `leaveLiveKitCall()` / `resetCallSession()`.
3. Room, local media и UI очищаются согласованно.

## 8. Что уже выведено из эксплуатации

- `src/webrtc.js`
- `handleIncomingOffer`
- `getOffer`
- `getAnswer`
- `createOffer`
- SDP/ICE как часть основного пользовательского flow

## 9. Что осталось до полностью чистого состояния

1. Удалить ignored-ветки `offer/answer/candidate/turn_secret`.
2. Сократить compatibility aliases там, где они больше не нужны.
3. Доформализовать backend contract для `roomName` и token endpoint.
4. Убрать последние исторические названия в runtime/media-слое.
