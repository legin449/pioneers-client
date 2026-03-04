# Анализ и рекомендации: как сделать приложение ближе к Discord

## 1. Краткий вывод
Сейчас приложение уже имеет базу Discord-подобного UX (левая панель, онлайн-список, встроенный чат, call controls, видео-раскладки), но не хватает:
- продвинутой навигационной модели (сервера/каналы/DM);
- устойчивости real-time транспорта;
- полноценных social-фич (статусы, typing, unread, notifications);
- слоя качества/безопасности, характерного для production Discord-like клиентов.

Ниже — практичный roadmap без изменения текущего кода в этом шаге.

## 2. Что уже хорошо
- Разделение логики на файлы по зонам ответственности.
- Есть signaling-пайплайн `offer/answer/candidate`.
- Есть входящий call-баннер.
- Есть `VideoStreamManager` с несколькими layout режимами.
- Есть UX-элементы для камеры/микрофона/screen share.

## 3. Технические проблемы (по коду)

### P0 (критично)
1. Небезопасная конфигурация Electron.
- `contextIsolation: false` и `nodeIntegration: true` в `src/index.js`.
- Для Discord-like клиента это слишком рискованно: XSS -> RCE сценарии.

2. Нешифрованные endpoint-ы.
- HTTP и WS в явном виде (`http://...`, `ws://...`) в `src/login.js`, `src/websocket.js`, `src/usersPanel.js`.
- Для production требуется HTTPS/WSS.

3. Высокая связность через глобалы.
- Состояние размазано между `websocket.js`, `media/*`, `webrtc.js`, `incoming.js`.
- Ошибка в одном скрипте легко ломает весь runtime.

4. Нет стратегии reconnect/heartbeat.
- В `src/websocket.js` отсутствуют `close/error/retry` механизмы.
- При потере сети клиент не восстанавливается автоматически.

### P1 (существенно)
1. Смешение callback/async стилей.
- В коде есть и `then/catch`, и `async/await`.
- Усложняет отладку и унифицированный error handling.

2. Недоделанные/неиспользуемые куски логики.
- `getOffer()` содержит неиспользуемый `try/catch` parse-блок (`src/webrtc.js`).
- `toggleFullscreen` функция объявлена и не используется (`src/index.js`).

3. Риски в обработке входящих звонков.
- `showIncomingCall` создает `setTimeout` без отмены предыдущих таймеров (`src/incoming.js`).
- При серии вызовов возможны гонки/ложные reject.

4. Чат пока полностью mock.
- `src/chat.js` хранит историю только в памяти и имитирует ответы.

### P2 (улучшения качества)
1. Нет линтинга/форматтера/тестов.
2. Нет централизованного логгера и user-facing ошибок.
3. Нет feature flags и явной версии клиентского протокола signaling.

## 4. Что добавить, чтобы ощущалось как Discord

### Навигация и информационная архитектура
1. Добавить 3-колоночную модель:
- Колонка 1: серверы (иконки)
- Колонка 2: каналы/DM
- Колонка 3: контент (чат/звонок)

2. Разделить типы каналов:
- Text channels
- Voice channels
- DM/Group DM

3. Постоянная нижняя user-плашка:
- аватар, username, статус, quick mute/deafen/settings.

### Real-time social UX
1. Typing indicators.
2. Unread badges и mention counters.
3. Last seen / presence состояния (online, idle, dnd, offline).
4. Toast-notifications для входящих call/message.
5. Звуковые события (join/leave, incoming call, mention).

### Voice/Video UX
1. Отдельный voice state panel:
- список участников в voice,
- активный speaker,
- кто muted/deafened.

2. Push-to-talk + хоткеи.
3. Device selector:
- вход/выход аудио,
- камера,
- тест микрофона.

4. Улучшение call reliability:
- ICE restart,
- reconnection в фоне,
- индикация network quality (RTT/packet loss).

### Chat UX
1. Реальная история с пагинацией.
2. Reply/quote, edit/delete, reactions.
3. Attachment upload + превью изображений.
4. Поиск по сообщениям.
5. Локальный draft на канал/DM.

## 5. UX/UI улучшения под Discord-стиль
1. Уплотнить левую панель (строки пользователей/каналов меньше по высоте).
2. Добавить hover actions (call, message, invite) у элементов списка.
3. Добавить контекстные меню (пользователь/сообщение/канал).
4. Добавить consistent spacing scale (4/8/12/16/24).
5. Добавить skeleton loaders в online list/chat history.
6. Добавить состояния empty/error/loading во всех основных блоках.

## 6. Рекомендуемая поэтапная реализация

### Этап 1 (быстрый win, 1-2 недели)
1. Вынести конфиг API/WS URL в единый `config`.
2. Добавить reconnect для WebSocket + UI-статус соединения.
3. Убрать глобальные утечки (`json`, `value`, и т.п.) и включить строгий lint.
4. Сделать чат не mock: history + send через backend.
5. Добавить unread + typing.

### Этап 2 (стабильность, 2-4 недели)
1. Продолжить рефактор в модульное состояние (store/event bus) поверх текущего разбиения `ui/*` и `media/*`.
2. Переподключение RTC + обработка network transitions.
3. Device settings modal + push-to-talk.
4. Тесты на signaling flow и call lifecycle.

### Этап 3 (Discord-like polish, 4+ недель)
1. Серверы/каналы/DM-модель и routing.
2. Message actions (reply/edit/delete/reactions).
3. Продвинутые voice features (active speaker, quality HUD, stage mode).
4. Desktop notifications + sounds + user preferences persistence.

## 7. Приоритеты с учетом ценности
- Максимальный прирост UX при минимальном риске: reconnect + real chat + unread/typing.
- Максимальный прирост “ощущения Discord”: навигационная модель сервер/канал/DM + voice state panel.
- Максимальный прирост production-готовности: security hardening Electron + HTTPS/WSS + тесты.
