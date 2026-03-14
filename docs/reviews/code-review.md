# Code Review Snapshot

Актуализировано: 2026-03-15.

Сверка выполнена между:

- текущим проектом: `/home/oleg/pioneers-client`
- оригиналом: `/home/oleg/test/pioneers-client`

## Findings

### Medium

1. Packaging parity с оригиналом пока неполная.

В оригинале были `electron-builder` цели для `portable`, `dmg`, `pacman`, `AppImage`. Текущая ветка подтверждена для `electron-forge package` и `electron-forge make`, но не повторяет весь исторический набор distribution targets.

Статус: открыто.

2. WebSocket protocol cleanup еще не завершен.

`offer`, `answer`, `candidate`, `turn_secret` больше не участвуют в call flow, но все еще оставлены как ignored-ветки в `src/features/presence/websocket.js`.

Статус: открыто.

### Low

3. Default LiveKit token URL environment-specific.

`src/config/server-config.js` содержит дефолт, который подходит не для любого окружения и требует ручной настройки вне локальной инфраструктуры.

Статус: открыто.

4. Compatibility layer все еще достаточно широкий.

`AppRuntime.state` уже каноничен, но alias-глобалы и часть исторических media-полей пока остаются ради совместимости.

Статус: открыто.

## Ранее найденные high-severity проблемы

Эти регрессии были обнаружены раньше и уже закрыты в текущей ветке:

- восстановлен preload IPC bridge;
- возвращены `auth-session:*` handlers;
- восстановлены `get-app-version` и `get-app-author`;
- возвращен native audio-router bridge;
- восстановлен IPC-backed auth session storage;
- возвращен `build/modules/audio_router_rs.node` и его упаковка.

## Что функционально сохранилось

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
- version modal UI;
- invite в активную LiveKit room.

## Проверка

- `npm run package` заявлен как рабочий путь сборки.
- `npm test` не запускался, потому что в текущем `package.json` нет script `test`.
