# Технический анализ и roadmap

Документ отражает текущее состояние проекта после последнего рефакторинга и служит ориентиром для следующих итераций.
Актуализировано: 2026-03-12.

## 1. Что уже улучшено
- P1: реализована perfect negotiation (glare protection) в `src/webrtc.js`.
- P1: исправлена race condition в `src/incoming.js`.
- P1: унифицирован async/стиль в `src/usersPanel.js`.
- P1: добавлено описание серверной части для чата.
- Вынесена единая конфигурация сервера в `src/config/server-config.js`.
- Добавлен runtime-store `AppRuntime` с доменным state и alias-совместимостью (`src/core/app-runtime.js`).
- Добавлен preload bridge с allowlist IPC каналов (`src/preload.js`).
- Реализовано хранение auth-сессии через localStorage + IPC-файл (`src/session-storage.js`, `src/index.js`).
- Добавлено восстановление сессии на старте и refresh токена с retry API на `401` (`src/login.js`).
- Устранены дубли URL-логики (`getApiUrl/getWsUrl`) в `login.js`, `usersPanel.js`, `websocket.js`.
- Убрана устаревшая дублирующая реализация `src/mediaControls.js`.
- В `media/call-controls.js` выделен общий синхронизатор UI-состояний кнопок.
- В `webrtc.js` сокращены повторы в управлении reconnect-таймерами.
- Для WebSocket реализован heartbeat + stale-connecting check + backoff reconnect + ручной reconnect fallback.
- Electron переведен на безопасную конфигурацию `contextIsolation: true` + `nodeIntegration: false` (`src/index.js`).
- Добавлены runtime-level обработчики ошибок (`window.onerror`, `unhandledrejection`) в `src/ui/runtime-errors.js`.

## 2. Актуальные риски
### P0
1. Критичных открытых рисков (`P0`) по текущему обзору не зафиксировано.

### P1
1. Mixed модель state management в renderer.
- Часть модулей уже опирается на `AppRuntime.state`, но остаются legacy-глобалы и косвенные связи.
- **Статус**: выполнено - все ключевые глобалы (activeCall, Callee, pc, turn_config, pendingOffer, micTrack) имеют AppRuntime aliases

2. Непоследовательный async-стиль.
- В коде одновременно используются `then/catch` и `async/await`.
- **Статус**: выполнено для usersPanel.js (GetOnliners)

3. Нет полной защиты от WebRTC glare.
- Отсутствует реализация perfect negotiation.
- **Статус**: реализовано в webrtc.js (generateOfferId + negotiationState)

4. Осталось окно гонки при `activeCall === true && !Callee`.
- В этот момент возможна обработка входящего `offer` до фиксации текущего собеседника (см. `CodeReview.md`).
- **Статус**: исправлено в incoming.js (handleIncomingOffer)

5. Чат пока демо.
- Сообщения и история не синхронизируются с сервером.
- **Статус**: требует серверную часть (см. ниже)



---

### Серверная часть для чата (P1-пункт 5)

Для полноценной работы чата необходимо реализовать на сервере следующие API:

**Требуемые эндпоинты:**

1. `GET /api/v1/chat/history/{username}` — получение истории сообщений с конкретным пользователем
   - Query params: `limit` (количество сообщений), `before` (timestamp для пагинации)
   - Response: `[{ id, from, to, text, timestamp }]`

2. `POST /api/v1/chat/message` — отправка сообщения
   - Body: `{ to: string, text: string }`
   - Response: `{ id, from, to, text, timestamp }`

3. `GET /api/v1/chat/unread` — получение количества непрочитанных сообщений
   - Response: `{ total: number, byUser: { [username]: number } }`

4. `POST /api/v1/chat/read/{messageId}` — отметка сообщения как прочитанного
   - Response: `{ success: boolean }`

**WebSocket события (опционально для real-time):**
- `chat_message` — входящее сообщение
- `typing` — индикация набора текста
- `presence` — статус онлайн/офлайн

**Примечание:** Реализация на клиенте уже подготовлена в `chat.js` — методы `fetchChatHistoryMock` и `sendCurrentMessage` нужно заменить на реальные API вызовы.

### P2
1. Нет CI-проверок качества.
- Нет линтера/форматтера/автотестов.
- **Статус**: выполнено — настроены ESLint + Prettier, добавлены npm scripts (`lint`, `format`, `format:check`).

2. Нет версионирования signaling-контракта.
- **Статус**: документировано — добавлена секция в `docs/PROTOCOL.md` с рекомендуемой схемой версионирования.

3. Таймеры входящих звонков не привязаны к жизненному циклу конкретного offer.
- **Статус**: выполнено — добавлен `activeOfferId` в `incomingState`, таймер привязан к конкретному offer.

## 3. Рекомендуемый порядок работ
### Этап 1: Безопасность и стабильность
1. Реализовать `perfect negotiation` для защиты от glare.
2. Закрыть race в `incoming.js` для состояния `activeCall === true && !Callee`.
3. Добавить тест-кейсы на auth/session restore и token refresh с websocket reconnect.

### Этап 2: Управляемость кода
1. Довести миграцию к явному store API (`AppRuntime`) без прямых legacy-глобалов.
2. Унифицировать async-стиль на `async/await`.
3. Добавить lint + formatter + базовые unit/integration тесты.

### Этап 3: Продуктовые улучшения
1. Реализовать настоящий backend-чат (history/send/read states).
2. Добавить unread/typing/presence.
3. Ввести версионирование signaling protocol + контрактные тесты.
