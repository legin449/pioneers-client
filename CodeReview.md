# Code Review

Дата ревью: 2026-03-09

Область ревью:
- `src/websocket.js`
- `src/webrtc.js`
- `src/incoming.js`
- `src/media/avatar.js`

## Findings

### P0-1: Во время активного звонка автоматически принимается offer от любого пользователя
Где:
- `src/incoming.js:224`
- `src/incoming.js:227`
- `src/incoming.js:260`

Как есть:
- При `hasActiveCall() === true` любой входящий `offer` сразу уходит в `processOffer(caller, offerData)`.
- Внутри `processOffer` выполняется `Callee = caller`, то есть текущий собеседник перезаписывается.

Как должно быть:
- Если звонок уже активен и `caller !== Callee`, нужно отправить `reject/busy` и игнорировать offer.
- Автообработка offer допустима только для текущего `Callee` (renegotiation того же peer).

Почему:
- Иначе возможно «перехватывание» активной сессии третьим пользователем.
- Это ломает инвариант «один активный peer на звонок».

### P0-2: При восстановлении WebSocket возможна двойная отправка offer
Где:
- `src/websocket.js:381`
- `src/websocket.js:385`
- `src/webrtc.js:467`

Как есть:
- В `ws.onopen` при `activeCall` вызывается `createOffer()`.
- Затем в том же `onopen` вызывается `handleWebSocketReconnected(...)`, который тоже запускает re-offer через `attemptWebRtcReconnect(...)`.

Как должно быть:
- Оставить один источник re-offer (лучше `handleWebSocketReconnected`).
- Добавить дедупликацию/lock на период pending renegotiation.

Почему:
- Два offer подряд повышают вероятность `InvalidStateError`, glare и рассинхронизации signaling state.

### P1-1: Вызов `createOffer()` в `ws.onopen` без обработки Promise
Где:
- `src/websocket.js:382`

Как есть:
- `createOffer()` вызывается без `await` и без `.catch(...)`.

Как должно быть:
- `createOffer().catch(...)` или `await` внутри `async`-обработчика.

Почему:
- Ошибки negotiation теряются как unhandled rejection, ухудшается наблюдаемость и стабильность.

### P1-2: Нет защиты от glare при обработке входящего offer
Где:
- `src/webrtc.js:321`
- `src/webrtc.js:323`

Как есть:
- Код сразу делает `setRemoteDescription(offer)` без проверки `pc.signalingState`.

Как должно быть:
- Реализовать pattern perfect negotiation (`makingOffer`, `isPolite`, `ignoreOffer`, rollback при необходимости).

Почему:
- При пересекающихся renegotiation с обеих сторон возможны ошибки состояния и «зависшие» звонки.

### P2-1: Таймер авто-отклонения входящего звонка не привязан к конкретному offer
Где:
- `src/incoming.js:140`

Как есть:
- `setTimeout(..., 30000)` создается каждый раз, но его id не хранится и не отменяется при новом входящем offer.

Как должно быть:
- Хранить `incomingOfferTimeoutId`, сбрасывать перед созданием нового таймера.
- Привязывать таймер к `pendingOffer` (id/timestamp), чтобы старый таймер не влиял на новый offer.

Почему:
- При серии входящих offer возможны гонки и недетерминированные отклонения.

## Итог
- Критично исправить `P0-1` и `P0-2` перед релизом.
- После этого закрыть `P1` блок для устойчивости reconnect/renegotiation.
- `P2-1` снижает риск UI/сигнальных гонок и улучшает предсказуемость UX.
