# API и signaling-протокол

Актуализировано: 2026-03-15.

## 1. Конфигурация URL

URL управляются через `src/config/server-config.js`.

Клиент хранит в `localStorage`:

- `pioneers_server_url`
- `pioneers_livekit_url`
- `pioneers_livekit_token_url`

Базовые правила:

- backend API URL должен быть `https://...`, либо `http://localhost/...`;
- WebSocket URL вычисляется автоматически из API base URL как `<ws(s)>://<host>/ws`;
- LiveKit websocket URL задается отдельно;
- LiveKit token endpoint задается отдельно и может отличаться от основного API.

## 2. HTTP API

### `POST /api/v1/login`

Назначение: авторизация пользователя и получение access token.

Request body:

```json
{
  "username": "string",
  "password": "string"
}
```

Минимально ожидаемый response:

```json
{
  "token": "string"
}
```

Используется в `src/features/auth/login.js`.

### `GET /api/v1/getOnline`

Назначение: получить список онлайн-пользователей.

Request headers:

```http
Authorization: Bearer <token>
```

Используется в `src/features/presence/usersPanel.js`.

Клиент нормализует несколько форм ответа к виду:

```json
[
  { "username": "alice", "online": true }
]
```

Допускаются:

- массив строк;
- массив объектов с `username` или `name`;
- отсутствие поля `online`, тогда пользователь считается online.

## 3. LiveKit token endpoint

URL endpoint задается в `server-config.js`.

### Request

Клиент отправляет `POST` с bearer token и JSON-телом:

```json
{
  "username": "string",
  "roomName": "string"
}
```

`roomName` желателен для согласованного incoming/outgoing flow. Если backend сам пересчитывает имя комнаты, он должен вернуть каноничное значение в ответе.

### Response

Клиент поддерживает две формы ответа:

1. Просто строка-токен:

```json
"<jwt>"
```

2. Объект:

```json
{
  "token": "<jwt>",
  "roomName": "resolved-room-name"
}
```

Если backend возвращает `roomName`, именно оно становится каноничным именем комнаты на клиенте.

## 4. Auth/session transport

Auth-сессия хранится в нескольких местах:

- `localStorage`:
  - `pioneers_auth_session_v2`
  - legacy keys для миграции
  - `pioneers_auth_session_backup`
- IPC-backed файл:
  - `app.getPath('userData')/auth-session.json`

IPC invoke-каналы:

- `auth-session:write`
- `auth-session:read`
- `auth-session:clear`

Источником истины считается IPC-файл, если preload bridge доступен. `localStorage` используется как резервный и миграционный слой.

## 5. WebSocket signaling

URL строится из `getWsUrl()` и открывается в виде:

```text
<ws-url>?token=<apiKey>
```

### Общий outbound формат

```json
{
  "type": "string",
  "from": "Caller",
  "to": "Callee",
  "data": {},
  "token": "apiKey"
}
```

Отправка идет через `sendCallSignal()` из `src/features/presence/websocket.js`.

### Актуальные outbound типы

- `connect` — регистрация пользователя в signaling backend.
- `call` — исходящий вызов или invite в уже активную room.
- `reject` — отклонение входящего звонка.
- `call_ended` — завершение активного звонка.
- `ping`
- `pong`

`log` исторически поддерживается форматом транспорта, но не является частью основного пользовательского flow.

### `call` payload

Обычный исходящий вызов содержит:

```json
{
  "provider": "livekit",
  "callId": "string",
  "createdAt": "ISO string",
  "roomName": "string"
}
```

Invite в уже активную room дополнительно использует:

```json
{
  "provider": "livekit",
  "invitation": true,
  "callId": "string",
  "createdAt": "ISO string",
  "roomName": "string",
  "fromRoom": "string",
  "caller": "string",
  "callee": "string"
}
```

### Актуальные inbound типы

- `call` — входящий вызов или room invite.
- `update` с `data === "onliners"` — перезагрузить online users.
- `reject` — удаленный пользователь отклонил вызов.
- `call_ended` — удаленный пользователь завершил звонок.
- `ping`
- `pong`
- `pingpong`

### Deprecated inbound типы

Клиент все еще распознает, но уже не использует:

- `offer`
- `answer`
- `candidate`
- `turn_secret`

Они логируются как deprecated и игнорируются.

## 6. Reconnect и отказоустойчивость

### WebSocket

В `src/features/presence/websocket.js` сейчас реализованы:

- heartbeat check каждые 5 секунд;
- reconnect при heartbeat timeout в 15 секунд;
- stale detection для `CONNECTING` дольше 10 секунд;
- exponential backoff от 1 до 10 секунд;
- автоматический reconnect window до 30 секунд;
- manual reconnect button после timeout;
- попытка silent token refresh при auth-related close.

### LiveKit

Клиент держит active room централизованно в `src/features/call/livekit.js`.

При завершении или cleanup выполняются:

- disconnect room;
- очистка published/subscribed track state;
- сброс `AppRuntime.state.livekit`;
- cleanup video tiles и локальных media state через call-session runtime.

## 7. Примечания

- Signaling-протокол не версионирован.
- Контракт LiveKit token endpoint стоит формализовать на backend-уровне.
- `media_state` больше не участвует в основном сценарии: наличие камеры и screen share определяется по фактическим track-ам.
