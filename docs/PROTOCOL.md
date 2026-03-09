# API и Signaling протокол

Актуализировано: 2026-03-09.

## 1. HTTP API
Базовый URL формируется в `src/config/server-config.js`.

### `POST /api/v1/login`
Назначение: авторизация пользователя.

Request body:
```json
{
  "username": "string",
  "password": "string"
}
```

Response (минимально используемое поле):
```json
{
  "token": "string"
}
```

Использование в клиенте:
- Файл: `src/login.js`
- Токен сохраняется в `apiKey` runtime-переменную.

### `GET /api/v1/getOnline`
Назначение: получить список онлайн-пользователей.

Использование в клиенте:
- Файл: `src/usersPanel.js`
- Ответ нормализуется через `normalizeUsers`.

## 2. WebSocket Signaling
URL формируется `getWsUrl()` в `src/config/server-config.js`.

### Общий формат outbound сообщения
```json
{
  "type": "string",
  "from": "Caller",
  "to": "Callee",
  "data": {},
  "token": "apiKey"
}
```

Отправка выполняется через `sendCallSignal()` (`src/websocket.js`).

### Outbound типы
- `connect` — регистрация текущего пользователя в signaling backend.
- `offer` — отправка SDP offer.
- `answer` — отправка SDP answer.
- `candidate` — отправка ICE candidate.
- `reject` — отклонение входящего звонка.
- `call_ended` — завершение звонка локальным пользователем.
- `media_state` — синхронизация состояния локальной камеры (`cameraEnabled`).
- `ping` / `pong` — heartbeat сигналы для проверки живости сокета.

### Inbound типы
- `offer` — входящий вызов/SDP offer.
- `answer` — ответ на локальный offer.
- `candidate` — удаленный ICE candidate.
- `update` с `data === "onliners"` — обновить онлайн-лист.
- `reject` — удаленный пользователь отклонил звонок.
- `call_ended` — удаленный пользователь завершил звонок.
- `media_state` — состояние камеры удаленного пользователя.
- `turn_secret` — данные TURN/STUN сервера для `RTCPeerConnection`.
- `ping` / `pong` / `pingpong` — heartbeat сообщения.

## 3. Reconnect поведение
### WebSocket
Реализовано в `src/websocket.js`:
- heartbeat проверка состояния сокета (`WS_PING_CHECK_INTERVAL_MS`);
- backoff reconnect (`WS_RECONNECT_BASE_DELAY_MS`, `WS_RECONNECT_MAX_DELAY_MS`);
- общее окно авто-переподключения (`WS_AUTO_RECONNECT_TIMEOUT_MS`);
- ручная кнопка reconnect после timeout.

### WebRTC
Реализовано в `src/webrtc.js`:
- reconnect попытки c ICE restart;
- delay между попытками (`WEBRTC_RECONNECT_DELAY_MS`);
- reconnect window timeout (`WEBRTC_RECONNECT_TIMEOUT_MS`);
- попытка восстановить signaling-состояние после reconnect WebSocket.

## 4. Примечания
- Протокол не версионирован и не типизирован.
- Часть типов и payload-ов задается de-facto через код клиента/сервера.
- Для production рекомендуется добавить версию протокола и контрактные тесты.
