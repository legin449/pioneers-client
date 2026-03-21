# Refactor Quickstart

## 1. Перед началом
- `git status`
- `find src -name '*.js' -print0 | xargs -0 wc -l | sort -nr | head -n 20`
- `npm run lint --silent`

## 2. Делай маленький шаг
- Один тип изменений за итерацию:
  - удалить debug/мертвый код,
  - убрать дубли,
  - сократить большие функции через helper'ы,
  - убрать избыточные комментарии/JSDoc.

## 3. Проверки после шага
- Точечно:
  - `npx --yes eslint <changed-files> --no-eslintrc --env browser,es2022 --parser-options '{"sourceType":"module"}' --rule 'no-unused-vars:error' --rule 'no-undef:error'`
- Глобально:
  - `npm run lint --silent`
- Изменения:
  - `git diff --stat`

## 4. Минимальный smoke
- Чат: send/receive/edit/delete + файлы.
- Звонок: start/end + mic/cam + screen share.
- UI: нет явных JS ошибок в консоли.

## 5. Критерий готовности
- Линт зеленый.
- Основные флоу работают.
- Строк стало меньше или код стал проще без изменения поведения.
