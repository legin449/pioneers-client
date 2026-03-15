# План оставшихся работ

Актуализировано: 2026-03-15.

## Текущий статус

Ключевая миграция уже завершена, а основной cleanup после перехода на `LiveKit + webpack` уже сделан:

- проект собирается на `Electron Forge + webpack`;
- `Room` централизован в `src/features/call/livekit.js`;
- incoming/outgoing flow использует app-level `call/reject/call_ended`;
- `offer/answer/candidate` выведены из основного пользовательского сценария;
- локальные `microphone`, `camera` и `screen share` публикуются через LiveKit;
- `webrtc.js` удален;
- общий cleanup вынесен в `src/core/call-session-runtime.js`.
- auth/call/signaling больше не держатся на `window.*` compatibility-layer;
- legacy session keys и старый default token URL удалены;
- основные docs синхронизированы с текущим кодом.

Ниже не исторический план миграции, а текущий backlog до состояния "архитектура стабилизирована и эксплуатационно понятна".

## Приоритет 1. Зафиксировать внешний контракт

### Что сделать

- Формализовать backend contract для LiveKit token endpoint.
- Зафиксировать каноничный payload `call` и room invite.
- Явно договориться, кто является источником истины для `roomName`:
  - клиент;
  - backend;
  - backend с обязательным возвратом `roomName`.

### Критерий готовности

- входящий и исходящий flow не зависят от неявного поведения backend;
- документация и backend используют один и тот же контракт.

## Приоритет 2. Закрыть ручной QA

### Минимальный прогон

- логин и восстановление сессии;
- список онлайн-пользователей;
- исходящий звонок;
- входящий звонок и accept;
- reject звонка;
- завершение звонка локально и удаленно;
- reconnect WebSocket во время звонка;
- mute/unmute микрофона;
- camera on/off;
- screen share start/stop;
- screen share audio через native router на Linux;
- version modal;
- cleanup после разрыва.

### Критерий готовности

- все ключевые сценарии подтверждены ручной проверкой минимум на двух клиентах.

## Приоритет 3. Дочистить оставшиеся runtime/media хвосты

### Что сделать

- Пересмотреть исторические поля в `AppRuntime.state.media`, если они больше не несут смысла.
- Добить naming, где еще остались legacy `sender` semantics.
- Понять, можно ли со временем уйти от `webSecurity: false` в `src/main.js` без ломки self-hosted инсталляций без CORS.

### Критерий готовности

- в коде нет ложного впечатления, что старый WebRTC transport или старый signaling glue еще поддерживаются как рабочий путь;
- runtime-модель описывает только реально используемые сущности.
- сетевые ограничения и требования к self-hosted backend явно зафиксированы.

## Приоритет 4. Укрепить стабильность проекта

### Что сделать

- Добавить хотя бы минимальный test pipeline.
- Покрыть unit-тестами:
  - нормализацию signaling payload;
  - room state transitions;
  - cleanup `leaveLiveKitCall()` / `resetCallSession()`.
- Решить, нужна ли полная packaging parity с историческими `electron-builder` targets.

### Критерий готовности

- проект имеет базовый regression safety net;
- стратегия дистрибуции зафиксирована и отражена в документации.

## Рекомендуемый порядок

1. Сначала закрыть контракт `roomName` и token endpoint.
2. Затем прогнать ручной QA на двух клиентах.
3. Последним этапом добавить тесты и принять решение по packaging parity.

## Чеклист

- [x] Сборка проходит без ошибок
- [x] Есть единый service для `Room`
- [x] Incoming call не зависит от `offer`
- [x] Outgoing call не зависит от `createOffer()`
- [x] Локальные медиа публикуются через LiveKit
- [x] Удалены deprecated signaling ветки
- [x] Удален auth/call/signaling compatibility-layer на `window.*`
- [ ] Зафиксирован backend contract для `roomName`
- [ ] Проведен ручной QA ключевых сценариев
- [ ] Настроен минимальный test pipeline
