# Technical Analysis

Актуализировано: 2026-03-15.

## Summary

Проект уже не находится в середине миграции. Технически это рабочий `LiveKit-first` клиент с сохраненным Electron-side функционалом и еще не до конца вычищенными compatibility-хвостами.

## Что изменилось относительно оригинала

- Базовый call flow ушел от `webrtc.js` и `RTCPeerConnection`.
- Media transport полностью держится на LiveKit.
- Signaling упрощен до app-level событий.
- Сборка переведена на Electron Forge + webpack.
- IPC bridge и native audio-router восстановлены после форковой перестройки.

## Сильные стороны текущей ветки

- Один каноничный LiveKit room lifecycle.
- WebSocket reconnect и auth refresh сохранены.
- Локальные медиа и screen share встроены в новую архитектуру.
- `AppRuntime.state` стал понятным центром состояния.
- Auth session переживает перезапуск через IPC-backed storage.

## Открытые инженерные вопросы

### 1. Token contract

Главный внешний риск в том, что `roomName` должен быть одинаково понят backend и обоим клиентам.

### 2. Legacy cleanup

Deprecated signaling типы и часть alias-глобалов уже не нужны для рабочего flow, но пока остаются в коде ради совместимости.

### 3. Packaging strategy

Текущая ветка живет в Forge-first модели. Полная parity по историческим distributable targets не доказана и может требовать отдельного решения.

### 4. Test coverage

Минимального regression pipeline пока нет, а значит любые следующие изменения call flow лучше сопровождать хотя бы smoke/unit-тестами.

## Рекомендуемый следующий шаг

1. Формализовать `roomName` / token endpoint contract.
2. Прогнать ручной QA на двух клиентах.
3. После этого удалить deprecated signaling ветки.
4. Добавить минимальный test pipeline.
