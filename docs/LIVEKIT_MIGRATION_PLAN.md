# План оставшихся работ по LiveKit

Актуализировано: 2026-03-15.

## Текущий статус

Ключевая миграция уже завершена:

- проект собирается на `Electron Forge + webpack`;
- `Room` централизован в `src/features/call/livekit.js`;
- incoming/outgoing flow использует app-level `call/reject/call_ended`;
- `offer/answer/candidate` выведены из основного пользовательского сценария;
- локальные `microphone`, `camera` и `screen share` публикуются через LiveKit;
- `webrtc.js` удален;
- общий cleanup вынесен в `src/core/call-session-runtime.js`.

Ниже не исторический план миграции, а текущий backlog до состояния "архитектура стабилизирована и дочищена".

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

## Приоритет 3. Дочистить legacy-хвосты

### Что сделать

- Удалить ignored-обработчики `offer/answer/candidate/turn_secret` из `src/features/presence/websocket.js`.
- Уменьшить compatibility-слой alias-глобалов там, где это уже безопасно.
- Пересмотреть исторические поля в `AppRuntime.state.media`, если они больше не несут смысла.
- Добить naming, где еще остались legacy `sender` semantics.

### Критерий готовности

- в коде нет ложного впечатления, что старый WebRTC transport еще поддерживается как рабочий путь;
- runtime-модель описывает только реально используемые сущности.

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
3. После этого удалить deprecated signaling ветки.
4. Последним этапом добавить тесты и принять решение по packaging parity.

## Чеклист

- [x] Сборка проходит без ошибок
- [x] Есть единый service для `Room`
- [x] Incoming call не зависит от `offer`
- [x] Outgoing call не зависит от `createOffer()`
- [x] Локальные медиа публикуются через LiveKit
- [ ] Зафиксирован backend contract для `roomName`
- [ ] Проведен ручной QA ключевых сценариев
- [ ] Удалены deprecated signaling ветки
- [ ] Настроен минимальный test pipeline
