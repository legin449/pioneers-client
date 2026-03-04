# Pioneers Client — техническая документация

## 1. Назначение
`pioneers-client` — desktop-клиент на Electron для:
- авторизации пользователя;
- отображения списка онлайн-пользователей;
- p2p-звонков через WebRTC (аудио, камера, шаринг экрана);
- базового чата (сейчас демо-история и локальное хранение в памяти);
- управления раскладкой видео (grid / focus / fullscreen).

## 2. Стек и запуск
- Runtime: Electron (`electron@40.4.1`)
- Signaling/Data API: HTTP + WebSocket (сервер `81.23.153.140:8080`)
- RTC: WebRTC (`RTCPeerConnection`, `getUserMedia`, `getDisplayMedia`)
- Дополнительно: `electron-audio-loopback`

Скрипты (`package.json`):
- `npm run start` — dev запуск
- `npm run package` / `npm run make` — упаковка
- `npm run dist:mac` — сборка dmg

## 3. Архитектура файлов

### Main process
- `src/index.js`
  - Создает окно `BrowserWindow`
  - Настраивает разрешения камеры/захвата экрана
  - Обрабатывает ipc-события (`quit-app`, `toggle-fullscreen`, `second`)

### Renderer/UI
- `src/index.html` — каркас: login, sidebar, video panel, chat, incoming call panel.
- `src/index.css` — стиль интерфейса (Discord-like sidebar/chat + видео-режимы).
- `src/ui/dom-elements.js` — кэш DOM-элементов.
- `src/ui/app-status.js` — `logger` и статус peer connection.
- `src/ui/video-panel-resize.js` — resize логика панели видео.

### Бизнес-логика
- `src/login.js` — POST login, сохранение `apiKey`, инициализация WS.
- `src/websocket.js` — WebSocket signaling + общий runtime state (Caller/Callee/track/sender).
- `src/webrtc.js` — SDP/ICE обмен и состояние peer connection.
- `src/media/avatar.js` — локальный avatar/video tile + привязка локальных треков к peer.
- `src/media/button-state.js` — состояние и иконки кнопок mic/cam/share + настройки screen share.
- `src/media/local-tracks.js` — управление локальными camera/mic треками.
- `src/media/call-controls.js` — обработчики call/mic/cam/share/end и служебные call-функции.
- `src/videoManager.js` — добавление/удаление стримов, layout режимы, fullscreen, меню громкости.
- `src/incoming.js` — входящие вызовы (accept/reject + offer processing).
- `src/usersPanel.js` — список онлайн-пользователей и поиск.
- `src/chat.js` — локальный демо-чат и рендер сообщений.

## 4. Глобальное состояние
Проект использует shared-глобалы между скриптами, подключенными в `index.html` в фиксированном порядке.
После рефакторинга они сгруппированы по зонам ответственности в `src/ui/*` и `src/media/*`.

Ключевые переменные:
- Идентичность: `Caller`, `Callee`, `apiKey`
- Signaling: `socket`
- RTC: `pc`, `cameraSender`, `micSender`, `displaySender`
- Медиа: `cameraTrack`, `micTrack`, `cameraStream`, `micStream`, `displayStream`
- UI-состояние: `activeCall`, `pendingOffer`

Важно: корректность работы зависит от порядка загрузки `<script>` в `index.html`.

## 5. Сетевое взаимодействие

### HTTP
- `POST /api/v1/login`
  - body: `{ username, password }`
  - ответ: token
- `GET /api/v1/getOnline`
  - список online пользователей

### WebSocket
- URL: `ws://81.23.153.140:8080/ws`
- outbound сигналы:
  - `connect`
  - `offer`
  - `answer`
  - `candidate`
- inbound сигналы:
  - `offer`, `answer`, `candidate`, `update`, `reject`

## 6. Поток работы (end-to-end)

### Авторизация
1. Пользователь вводит логин/пароль.
2. `login.js` отправляет login request.
3. При успехе скрывается login-панель, показывается `App`, вызывается `connectWS()`.

### Инициация звонка
1. Нажатие кнопки call в `media/call-controls.js`.
2. Создается `RTCPeerConnection` (если не создан).
3. Запрашивается/подключается микрофон (`ensureMicTrack`).
4. Отправляется `offer` через signaling.
5. После `connected` отображаются in-call controls.

### Входящий звонок
1. `websocket.js` получает `offer`.
2. `incoming.js` решает: показать входящую плашку или обработать сразу.
3. При accept: поднимается локальное медиа, вызывается `getOffer()` -> `createAnswer()`.
4. Ответ отправляется через signaling.

### Медиа-контролы
- Mic: mute/unmute или запрос нового трека
- Camera: старт/стоп видео-трека
- Screen share: `getDisplayMedia` + addTrack в peer
- End call: закрытие `pc`, очистка стримов и локальных треков

## 7. Видео-менеджер
`VideoStreamManager` отвечает за DOM-представление видео-потоков:
- `addStream/removeStream/removeAllStreams`
- Режимы:
  - `grid` — сетка
  - `pip` — один главный + превью
  - `fullscreen` — полноэкранный фокус
- Дополнительно:
  - контекстное меню громкости на tile
  - fullscreen button на каждом tile
  - avatar overlay при аудио-only сценариях

## 8. Чат
`chat.js` пока не подключен к backend-истории/реальным сообщениям:
- история строится локально (`buildDemoHistoryFor`)
- отправка и «ответ» имитируются в памяти (`setTimeout`)
- данные живут в `Map` до перезагрузки окна

## 9. UI-структура
Экран состоит из 2-х основных панелей:
- `left-panel`: пользователь, поиск, список online
- `right-panel`: call header, video area, chat area

В CSS реализованы:
- базовая тема цветов;
- стили элементов списка пользователей;
- стили chat bubble;
- стили video-tile/focus/fullscreen/overlay controls.

## 10. Ограничения текущей реализации
- Без ESM/CommonJS модульной изоляции: скрипты всё ещё разделяют общий global scope.
- Чат не серверный (демо).
- Нет persistent storage пользовательских настроек.
- Нет логики реконнекта WebSocket/RTC.
- Нет централизованной error handling/telemetry.

## 11. Изменения после рефакторинга
- Удалены монолитные файлы `src/renderer.js` и `src/mediaControls.js`.
- Добавлены папки `src/ui/` и `src/media/` с разбиением по функционалу.
- Обновлён порядок подключения скриптов в `src/index.html` для новых модулей.
