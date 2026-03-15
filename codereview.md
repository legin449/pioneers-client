# Code Review

Дата ревью: 2026-03-15

Объём просмотра:
- весь `src/`
- `package.json`
- быстрый аудит зависимостей через `npm audit`

## Главные выводы

- Главный риск проекта сейчас не в UI, а в security-модели Electron: приложение фактически отключает базовые браузерные защиты.
- Второй крупный риск: логин, пароль и токены хранятся в открытом виде и дополнительно гуляют по WebSocket.
- По производительности код пока будет жить на небольшом числе пользователей, но список пользователей и чат уже построены так, что при росте данных начнутся лишние полные перерисовки.
- Есть архитектурный риск со state management: часть модулей читает `auth-state.js`, часть читает `window/AppRuntime`, и эти источники не синхронизируются.

## Findings

### 1. Critical: в Electron отключены почти все базовые защиты

Где:
- `src/main.js:47-54`
- `src/main.js:241-252`
- `src/main.js:288-295`

Что происходит:
- `webSecurity: false`
- `allowRunningInsecureContent: true`
- принудительно вырезается `Content-Security-Policy` из всех ответов
- доступ к камере и микрофону выдаётся автоматически
- screen capture выбирается программно, без жёсткого ограничения источника

Почему это опасно:
- Любая XSS или загрузка недоверенного ресурса в renderer превращается в доступ к сессии, токенам, камере, микрофону и screen-share.
- В Electron это особенно опасно, потому что renderer в таком режиме становится значительно ближе к “привилегированному” контексту.

Что рекомендую:
- вернуть `webSecurity: true`
- убрать `allowRunningInsecureContent`
- не вырезать CSP глобально, а описать нормальную политику в `index.html`/сервере
- выдавать media permissions только по ожидаемому origin/сценарию
- отдельно ограничить screen capture и не полагаться на “первый доступный source”

### 2. High: логин, пароль и токен сохраняются в открытом виде

Где:
- `src/features/auth/session-storage.js:41-63`
- `src/features/auth/session-storage.js:117-145`
- `src/features/auth/session-storage.js:167-183`
- `src/features/auth/login.js:114-167`
- `src/features/auth/login.js:471-483`
- `src/main.js:147-174`

Что происходит:
- сессия хранит `username`, `password`, `token`, `serverUrl`, `client`
- те же данные пишутся в `localStorage`
- те же данные пишутся в файл `auth-session.json` внутри `userData`
- на старте пароль восстанавливается обратно в поле ввода

Почему это опасно:
- Любой компромисс renderer, XSS, локальный доступ к профилю пользователя или утечка файла сразу раскрывает действующие credentials.
- Хранение именно пароля, а не refresh token, сильно увеличивает ущерб от утечки.

Что рекомендую:
- убрать хранение пароля полностью
- перейти на refresh token + access token
- refresh token хранить через OS keychain/secure storage
- в renderer держать только короткоживущий access token
- не восстанавливать пароль обратно в DOM

### 3. High: токен утечёт через WebSocket URL и через payload каждого сигнала

Где:
- `src/features/presence/websocket.js:148-162`
- `src/features/presence/websocket.js:251-261`
- `src/features/presence/websocket.js:449`
- `src/ui/app-status.js:19-25`
- `src/ui/runtime-errors.js:27-44`

Что происходит:
- WebSocket открывается как `...?token=...`
- токен дополнительно вкладывается в каждый `sendCallSignal(...)`
- heartbeat тоже отправляет токен
- логгер шлёт диагностические данные по тому же каналу
- глобальные runtime errors тоже попадают в логгер

Почему это опасно:
- query string часто попадает в reverse proxy logs, access logs, crash dumps и телеметрию
- токен в каждом сообщении расширяет поверхность утечки без явной пользы, если соединение уже аутентифицировано на handshake
- в канал логов могут уходить stack traces, внутренние сообщения об ошибках и служебные данные

Что рекомендую:
- передавать токен только в одном месте: либо в handshake, либо в коротком auth-message после открытия сокета
- убрать токен из обычных signaling payload и heartbeat
- не использовать query params для bearer token, если сервер можно поменять
- логи и runtime errors не отправлять в боевой signaling канал без отдельной серверной политики

### 4. High: в приложении два несвязанных источника правды для auth/call state

Где:
- `src/features/auth/auth-state.js:5-30`
- `src/core/app-runtime.js:3-17`
- `src/core/app-runtime.js:70-79`
- `src/features/auth/login.js:293-299`
- `src/features/auth/login.js:383-393`
- `src/features/presence/usersPanel.js:12-18`
- `src/features/presence/usersPanel.js:39-52`

Что происходит:
- `auth-state.js` хранит `Caller`, `Callee`, `apiKey` как модульные переменные
- `AppRuntime` хранит те же сущности отдельно в `window`
- `setCaller/setCallee/setApiKey` обновляют только модульное состояние
- другие модули местами читают только `window/AppRuntime`

Практический эффект:
- состояние может расходиться
- текущий пользователь может не фильтроваться из onliners
- `callee` и `apiKey` могут быть валидны в одних модулях и пусты в других
- такой разъезд особенно неприятен при reconnect, logout и восстановлении сессии

Что рекомендую:
- выбрать один state store
- самый простой путь: сделать `AppRuntime.state` единственным источником правды и поверх него дать маленькие getter/setter helper-функции
- убрать прямое чтение из `window.*`

### 5. Medium: production-логика сломана, поэтому диагностика будет утекать всегда

Где:
- `src/ui/app-status.js:1-25`
- `src/ui/dom-elements.js:23`

Что происходит:
- в `app-status.js` импортируется `app` из `dom-elements.js`
- это DOM-элемент `#App`, а не Electron `app`
- проверка `if (!app.isPackaged)` всегда истинна, потому что у DOM-элемента нет `isPackaged`

Почему это важно:
- debug logging фактически всегда включён
- логи ещё и пересылаются через `sendCallSignal("log", ...)`
- это усиливает риск из finding #3 и засоряет канал

Что рекомендую:
- получать `isPackaged` через уже существующий IPC `app-meta:get`
- отключить сетевую отправку логов по умолчанию для production

### 6. Medium: список пользователей перерисовывается целиком на каждый ввод и каждое обновление

Где:
- `src/features/presence/usersPanel.js:185-188`
- `src/features/presence/usersPanel.js:221-224`
- `src/features/presence/usersPanel.js:264-338`

Что происходит:
- `renderUsersList()` полностью очищает `userList.innerHTML`
- затем заново строит все элементы и навешивает все listeners
- это происходит на каждый `input`, на каждый fetch onliners, на каждый select

Почему это замедлится:
- при десятках/сотнях пользователей начнутся заметные лишние layout/reflow и GC
- обработчики кликов создаются заново на каждый рендер

Что рекомендую:
- добавить debounce на поиск
- использовать `DocumentFragment`
- перейти на event delegation на контейнере списка
- по возможности обновлять только diff, а не весь список

### 7. Medium: чат также рендерится полным rebuild-ом истории

Где:
- `src/features/chat/chat.js:80-112`
- `src/features/chat/chat.js:169-183`

Что происходит:
- при каждом сообщении чат очищается через `innerHTML = ''`
- затем полностью собирается заново

Почему это неприятно:
- пока история моковая, проблема незаметна
- как только появится реальная история или пагинация, это станет лишней работой и источником дёрганий scroll/selection

Что рекомендую:
- append новых сообщений без полной очистки
- виртуализировать длинные истории
- отделить рендер “initial history” от рендера “new incoming/outgoing message”

### 8. Medium: в проекте нет автоматических quality gates

Где:
- `package.json:8-15`

Что происходит:
- `lint` сейчас это заглушка `"echo \"No linting configured\""`
- тестов/типизации/проверок на security-регрессии не видно

Почему это важно:
- такие проблемы, как отключённый CSP, split state и утечка токена в URL, обычно отлавливаются именно автопроверками

Что рекомендую:
- добавить ESLint
- минимум smoke-тесты на login/logout/reconnect
- отдельно проверки на Electron security config

## Зависимости

`npm audit --omit=dev --json` показал 4 moderate уязвимости в production-цепочке:
- `electron`
- `electron-audio-loopback`
- `extract-zip`
- `yauzl`

`npm audit --json` показал 36 уязвимостей суммарно, из них 24 high, в основном в dev/build-цепочке `electron-forge`, `@electron/rebuild`, `tar`, `webpack-dev-server`.

Практический совет:
- production-цепочку обновить в первую очередь
- отдельно проверить, нет ли более свежего/поддерживаемого аналога для `electron-audio-loopback`
- dev-зависимости тоже обновить, особенно если сборка запускается на CI или у внешних контрибьюторов

## Что бы я делал по приоритету

1. Вернуть безопасную Electron-конфигурацию: `webSecurity`, CSP, media permissions, screen capture policy.
2. Убрать хранение пароля и перестроить auth на refresh token + secure storage.
3. Убрать токен из WebSocket query string и из обычных signaling payload.
4. Свести auth/call state к одному store.
5. Починить production logging и перестать слать runtime-логи по signaling.
6. После этого заняться UI-оптимизациями списка пользователей и чата.

## Коротко

Если смотреть только на “ускорение”, здесь есть несколько нормальных оптимизаций UI. Но если смотреть на приложение целиком, самые важные задачи сейчас: security hardening Electron, защита credentials и упрощение state management. Они дадут больше пользы, чем любые микроправки рендера.
