# API и Signaling протокол

Актуализировано: 2026-03-12.

## 1. HTTP API
Базовый URL формируется в `src/config/server-config.js`.

### `POST /api/v1/login`
Назначение: авторизация пользователя/получение access token.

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
- Используется как первичная авторизация и как refresh при истечении токена.

### `GET /api/v1/getOnline`
Назначение: получить список онлайн-пользователей.

Request headers:
```http
Authorization: Bearer <token>
```

Использование в клиенте:
- Файл: `src/usersPanel.js`
- Запрос идёт через `authFetch(...)` (если доступен) с авто-refresh/retry на `401`.
- Ответ нормализуется через `normalizeUsers`.

## 2. Auth/session transport
Auth-сессия хранится в двух каналах:
- localStorage (`pioneers_auth_session_v2` + backup key)
- IPC-файл в `app.getPath('userData')/auth-session.json`

IPC каналы (`invoke`):
- `auth-session:write`
- `auth-session:read`
- `auth-session:clear`

Код:
- `src/session-storage.js`
- `src/preload.js`
- `src/index.js`

## 3. WebSocket Signaling
URL формируется `getWsUrl()` в `src/config/server-config.js` и открывается как:
```text
<ws-url>?token=<apiKey>
```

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
- `offer` — отправка SDP offer. **Формат**: `{ sdp: RTCSessionDescriptionInit, offerId: string }` (offerId добавлен для perfect negotiation/glare protection).
- `answer` — отправка SDP answer.
- `candidate` — отправка ICE candidate.
- `reject` — отклонение входящего звонка.
- `call_ended` — завершение звонка локальным пользователем.
- `media_state` — синхронизация состояния локальной камеры (`cameraEnabled`).
- `log` — runtime-диагностика с клиента (`ui/app-status.js`).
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

## 4. Reconnect поведение
### WebSocket
Реализовано в `src/websocket.js`:
- heartbeat проверка состояния сокета (`WS_PING_CHECK_INTERVAL_MS`, `WS_HEARTBEAT_TIMEOUT_MS`);
- stale-check состояния `CONNECTING` (`WS_CONNECTING_STALE_TIMEOUT_MS`);
- backoff reconnect (`WS_RECONNECT_BASE_DELAY_MS`, `WS_RECONNECT_MAX_DELAY_MS`);
- общее окно авто-переподключения (`WS_AUTO_RECONNECT_TIMEOUT_MS`);
- ручная кнопка reconnect после timeout;
- при auth-close — попытка refresh токена и reconnect.

### WebRTC
Реализовано в `src/webrtc.js`:
- reconnect попытки c ICE restart;
- delay между попытками (`WEBRTC_RECONNECT_DELAY_MS`);
- reconnect window timeout (`WEBRTC_RECONNECT_TIMEOUT_MS`);
- попытка восстановить signaling-состояние после reconnect WebSocket.

## 5. Версионирование протокола
Текущая версия: **v1** (не версионирована, de-facto).

### Рекомендуемая схема для production:
- Добавить поле `version` в каждый signaling message.
- Формат: `major.minor` (например, `v1.0`).
- При изменении контракта:
  - `major` — ломающие изменения (новые обязательные поля, изменённый формат).
  - `minor` — обратно-совместимые изменения (новые опциональные поля).

### Пример расширенного сообщения:
```json
{
  "type": "offer",
  "version": "v1.1",
  "from": "user1",
  "to": "user2",
  "data": {},
  "token": "..."
}
```

### Рекомендации:
- Хранить версию контракта в отдельном конфиг-файле или константе.
- При получении сообщения с несовместимой версией — логировать warning и опционально отклонять.
- Добавить integration-тесты на ключевые сценарии signaling (offer/answer/candidate sequence).

## 6. Perfect Negotiation (Glare Protection)
При одновременном offer от обоих сторон (glare) используется timestamp-based разрешение:
- Каждый offer содержит уникальный `offerId` формата `{timestamp}-{random}`.
- При получении входящего offer клиент сравнивает свой `sentOfferId` с входящим `offerId`.
- Если локальный `sentOfferId` больше (новее) — игнорируем входящий offer, ждём answer.
- Если входящий `offerId` больше — отзываем локальный offer и отвечаем на входящий.

## 7. Примечания
- Протокол не версионирован и не типизирован.
- Часть типов и payload-ов задается de-facto через код клиента/сервера.
- Для production рекомендуется добавить версию протокола и контрактные тесты.
