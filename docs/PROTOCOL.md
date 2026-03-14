# API и Signaling протокол

Актуализировано: 2026-03-14.

## 1. HTTP API

Базовый URL формируется в `src/config/server-config.js`.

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

Использование в клиенте:

- `src/login.js`

### `GET /api/v1/getOnline`

Назначение: получить список онлайн-пользователей.

Request headers:

```http
Authorization: Bearer <token>
```

Использование в клиенте:

- `src/usersPanel.js`

Клиент принимает разные формы ответа и нормализует их к:

```json
[
  { "username": "alice", "online": true }
]
```

## 2. LiveKit token endpoint

URL endpoint задается отдельно от базового API и хранится в `server-config.js`.

### Request

Клиент отправляет `POST` с bearer token и телом:

```json
{
  "username": "string",
  "roomName": "string"
}
```

Поле `roomName` опционально, но текущий клиент старается передавать его для согласованного incoming/outgoing flow.

### Response

Поддерживаются две фактические формы:

1. Строка-токен:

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

Если backend возвращает `roomName`, клиент использует именно его как каноничное имя комнаты.

## 3. Auth/session transport

Auth-сессия хранится в двух каналах:

- `localStorage`:
  - `pioneers_auth_session_v2`
  - legacy keys для миграции
- IPC-файл:
  - `app.getPath('userData')/auth-session.json`

IPC invoke-каналы:

- `auth-session:write`
- `auth-session:read`
- `auth-session:clear`

Код:

- `src/session-storage.js`
- `src/preload.js`
- `src/main.js`

## 4. WebSocket signaling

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

Отправка выполняется через `sendCallSignal()` из `src/websocket.js`.

### Актуальные outbound типы

- `connect` — регистрация текущего пользователя в signaling backend.
- `call` — app-level вызов или room invite.
- `reject` — отклонение входящего звонка.
- `call_ended` — завершение активного звонка.
- `log` — runtime-диагностика.
- `ping`
- `pong`

### `call` payload

Исходящий вызов обычно содержит:

```json
{
  "provider": "livekit",
  "callId": "string",
  "createdAt": "ISO string",
  "roomName": "string"
}
```

Invite в уже активную room дополнительно может содержать:

```json
{
  "invitation": true,
  "fromRoom": "string",
  "caller": "string",
  "callee": "string"
}
```

### Актуальные inbound типы

- `call` — входящий вызов или приглашение в существующую LiveKit room.
- `update` с `data === "onliners"` — обновить онлайн-лист.
- `reject` — удаленный пользователь отклонил вызов.
- `call_ended` — удаленный пользователь завершил звонок.
- `ping`
- `pong`
- `pingpong`

### Deprecated inbound типы

Клиент все еще узнает, но больше не использует:

- `offer`
- `answer`
- `candidate`
- `turn_secret`

Они логируются как deprecated и игнорируются.

## 5. Reconnect поведение

### WebSocket

Реализовано в `src/websocket.js`:

- heartbeat check;
- stale detection для зависшего `CONNECTING`;
- exponential backoff reconnect;
- manual reconnect button после timeout;
- попытка silent token refresh при auth-close.

### LiveKit

Клиент держит active room централизованно в `src/livekit.js`.

При завершении или cleanup:

- room disconnect;
- очистка published/subscribed track state;
- сброс `AppRuntime.state.livekit`;
- очистка video tiles и локальных media state через call-session runtime.

## 6. Примечания

- Протокол signaling не версионирован.
- Контракт LiveKit token endpoint еще стоит стабилизировать на backend-уровне.
- `media_state` больше не участвует в основном user flow: наличие камеры и screen share определяется по фактическим track-ам.
