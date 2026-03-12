# Code Review

Дата ревью: 2026-03-09
Статус: **Закрыто** — P1-issues исправлены 2026-03-12. P2-issues (lint/versioning/timers) частично закрыты.

## P2 Прогресс (2026-03-12)
- **CI quality**: настроены ESLint + Prettier.
- **Signaling versioning**: документировано.
- **Incoming timers**: привязаны к offer lifecycle.

Область ревью:
- `src/websocket.js`
- `src/webrtc.js`
- `src/incoming.js`
- `src/media/avatar.js`

## Findings

### P1-1: Нет полной защиты от glare при обработке входящего offer
Где:
- `src/webrtc.js:323`
- `src/webrtc.js:327`

Как есть:
- Код сразу вызывает `setRemoteDescription(offer)` и формирует `answer`.
- Нет pattern `perfect negotiation` (`makingOffer`, `isPolite`, `ignoreOffer`, rollback).

Как должно быть:
- Добавить `perfect negotiation` flow и проверки `pc.signalingState` перед применением offer.
- Обрабатывать коллизии renegotiation через rollback/ignore, в зависимости от роли peer.

Почему:
- Иначе при одновременной renegotiation возможны ошибки состояния и зависание звонка.

### P1-2: Есть окно гонки при активном звонке, если `Callee` еще не зафиксирован
Где:
- `src/incoming.js:249`
- `src/incoming.js:250`
- `src/incoming.js:291`

Как есть:
- Busy-защита срабатывает только при `Callee && caller !== Callee`.
- Если `activeCall === true`, но `Callee` еще пустой, входящий `offer` может уйти в `processOffer(...)`, где `Callee` перезапишется.

Как должно быть:
- При `hasActiveCall() === true` и неизвестном `Callee` отклонять внешние `offer` как `busy` до завершения инициализации текущей сессии.
- Либо фиксировать `Callee` раньше в call-flow и не допускать состояния `activeCall=true && !Callee`.

Почему:
- Это редкий, но реальный race, который может нарушить инвариант «один активный peer».

## Закрыто с прошлого ревью
- Исправлен сценарий auto-accept offer от третьего пользователя при активном звонке (`busy` reject для `caller !== Callee`): `src/incoming.js:250-253`.
- Убрана двойная отправка `offer` при `WebSocket onopen`; восстановление перенесено в единый flow `handleWebSocketReconnected`: `src/websocket.js:382-385`, `src/webrtc.js:451-475`.
- Закрыт unhandled promise в negotiation: `createOffer().catch(...)` в `src/webrtc.js:376-378`.
- Таймер входящего вызова теперь хранится/сбрасывается и привязан к конкретному `pendingOffer`: `src/incoming.js:5`, `src/incoming.js:154-166`.

## Итог
- Критичных (`P0`) проблем в ревью-области не обнаружено.
- Перед релизом желательно закрыть `P1-1` (glare) и `P1-2` (race при незаданном `Callee`).
