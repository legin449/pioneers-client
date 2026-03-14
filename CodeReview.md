# Code Review

Актуализировано: 2026-03-14.

Сверка выполнена между:

- текущим проектом: `/home/oleg/pioneers-client`
- оригиналом: `/home/oleg/test/pioneers-client`

## Findings

### High

1. Electron IPC слой был частично потерян при переходе на Forge/webpack.
   Затронутые функции:
   - `auth-session:*`
   - `get-app-version`
   - `get-app-author`
   - `audio-router:start`
   - `audio-router:stop`

   Статус: исправлено в текущей ветке через `src/main.js` и `src/preload.js`.

2. Renderer ожидал session persistence API, но фактически полагался только на `localStorage`.

   Последствие:
   - терялось файловое хранение `userData/auth-session.json`.

   Статус: исправлено через возврат `session-storage` import и preload-only IPC flow.

3. Screen share audio-router оставался в renderer-коде, но main-process bridge и native resource были утрачены.

   Последствие:
   - ломался Linux fallback для аудио screen share.

   Статус: исправлено в коде и восстановлены ресурсы `build/modules/audio_router_rs.node`.

### Medium

4. Packaging parity с оригиналом пока неполная.

   В оригинале были `electron-builder` цели для `portable/dmg/pacman/AppImage`.
   В текущей ветке рабочая сборка подтверждена для `electron-forge package`, но прежние distribution targets не перенесены в полном объеме.

   Статус: открыто.

5. WebSocket protocol cleanup не завершен.

   `offer`, `answer`, `candidate`, `turn_secret` больше не используются, но еще присутствуют как ignored-ветки.

   Статус: открыто, низкий runtime риск.

### Low

6. Default LiveKit token URL environment-specific.

   `src/config/server-config.js` по умолчанию содержит внутренний адрес, который требует ручной настройки вне локального окружения.

   Статус: открыто.

## Что не потеряли

- логин и refresh токена;
- restore auth session;
- online users list;
- demo-чат;
- входящий и исходящий call flow;
- reject и remote end;
- микрофон и камера;
- screen share;
- quick mute all;
- WebSocket reconnect;
- runtime error hooks;
- app version modal UI;
- invite в активную LiveKit room.

## Проверка

- `npm run package` проходит успешно после внесенных исправлений.
- `npm test` не выполнялся, потому что в текущем `package.json` нет script `test`.
