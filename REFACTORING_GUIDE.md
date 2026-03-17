# Руководство по рефакторингу Pioneers Client

## 📋 Что уже сделано

### 1. Настроены инструменты форматирования

**ESLint + Prettier настроены:**
- `.eslintrc.json` - правила линтинга
- `.prettierrc` - правила форматирования
- `.editorconfig` - единый стиль редактора
- `.eslintignore` и `.prettierignore` - исключения

**Правила ESLint:**
- Максимум 300 строк в файле
- Максимум 50 строк в функции
- Максимум 3 параметра в функции
- Обязательные JSDoc комментарии
- Запрет `var`, предпочтение `const`
- Единый стиль стрелочных функций

### 2. Создана структура для групповых чатов

```
src/features/group-chat/
├── constants/
│   └── group-chat.constants.js    # Константы и helper функции
├── utils/
│   ├── validation.js              # Функции валидации
│   └── formatting.js              # Функции форматирования
├── handlers/                      # WebSocket обработчики (пока пусто)
├── stores/                        # State management (пока пусто)
├── services/                      # Бизнес-логика (пока пусто)
└── group-chat.js                  # Основной файл (будет рефакториться)
```

### 3. Вынесены константы

**Файл:** `src/features/group-chat/constants/group-chat.constants.js`

**Что включает:**
- Лимиты (MAX_GROUP_NAME_LENGTH, MESSAGES_LOAD_LIMIT, etc.)
- Префиксы (GROUP_CALL_ROOM_PREFIX)
- Типы сообщений (WS_MESSAGE_TYPES)
- Helper функции (generateGroupCallRoomName, isValidGroupCallRoomName, etc.)
- Утилиты (formatFileSize, isImageType, isVideoType, etc.)

### 4. Созданы утилиты валидации

**Файл:** `src/features/group-chat/utils/validation.js`

**Функции:**
- `validateGroupData()` - валидация данных группы
- `validateMessageData()` - валидация сообщения
- `validateMember()` - валидация участника
- `validateGroupChatId()` - валидация ID группы
- `validateIncomingMessage()` - валидация входящего сообщения
- `validateGroupDataFromServer()` - валидация данных от сервера

### 5. Созданы утилиты форматирования

**Файл:** `src/features/group-chat/utils/formatting.js`

**Функции:**
- `formatTime()` - форматирование времени
- `formatDateTime()` - форматирование даты и времени
- `formatRelativeTime()` - относительное время
- `escapeHtml()` - экранирование HTML
- `truncateText()` - урезание текста
- `parseMarkdown()` - парсинг Markdown
- `getFirstLetter()` - первая буква для аватара
- `formatMembersCount()` - количество участников
- `formatDuration()` - длительность звонка
- `isToday()`, `isYesterday()` - проверки дат

---

## 🚀 Как использовать

### Запуск линтера

```bash
# Проверка кода
npm run lint

# Автоматическое исправление
npm run lint:fix
```

### Запуск форматирования

```bash
# Форматирование кода
npm run format

# Проверка форматирования
npm run format:check
```

### Использование констант

```javascript
// Импорт констант
import {
    MAX_GROUP_NAME_LENGTH,
    MESSAGE_PREVIEW_LENGTH,
    GROUP_CALL_ROOM_PREFIX,
    generateGroupCallRoomName,
    isValidGroupCallRoomName,
    parseGroupCallRoomName,
    WS_MESSAGE_TYPES
} from './constants/group-chat.constants.js';

// Использование
const roomName = generateGroupCallRoomName(groupChatId);
if (isValidGroupCallRoomName(roomName)) {
    const parsed = parseGroupCallRoomName(roomName);
    console.log('Group ID:', parsed.groupChatId);
}

// Использование типов сообщений
sendSignalPayload(WS_MESSAGE_TYPES.CREATE_GROUP_CHAT, { name, description }, null);
```

### Использование валидации

```javascript
// Импорт функций валидации
import {
    validateGroupData,
    validateMessageData,
    validateGroupChatId,
    validateIncomingMessage
} from './utils/validation.js';

// Валидация при создании группы
const createGroupChat = (name, description = '') => {
    const validation = validateGroupData({ name, description });
    
    if (!validation.valid) {
        logger.error('group-chat', 'validation-failed', { errors: validation.errors });
        return false;
    }
    
    return sendSignalPayload('create_group_chat', { name, description }, null);
};

// Валидация входящего сообщения
const handleGroupChatMessage = (message) => {
    const validation = validateIncomingMessage(message);
    
    if (!validation.valid) {
        logger.error('group-chat', 'invalid-message', { errors: validation.errors });
        return;
    }
    
    const { id, sender, groupChatId, text, createdAt, file } = validation.data;
    // ... обработка валидных данных
};
```

### Использование форматирования

```javascript
// Импорт функций форматирования
import {
    formatTime,
    escapeHtml,
    truncateText,
    parseMarkdown,
    getFirstLetter,
    formatMembersCount
} from './utils/formatting.js';

// Форматирование времени
const timeStr = formatTime(message.createdAt); // "18:45"

// Экранирование HTML
const safeText = escapeHtml(userInput); // "&lt;script&gt;..."

// Урезание текста
const preview = truncateText(message.text, MESSAGE_PREVIEW_LENGTH);

// Парсинг Markdown
const html = parseMarkdown('**жирный** и *курсив*');

// Аватар группы
const avatar = getFirstLetter(group.name); // "М"

// Количество участников
const membersStr = formatMembersCount(group.members.length); // "5 участников"
```

---

## 📊 Следующие шаги

### Фаза 1: Разделение group-chat.js (в процессе)

1. **Создать store для групповых чатов**
   ```javascript
   // src/features/group-chat/stores/group-chat.store.js
   export class GroupChatStore {
       constructor() {
           this.groups = new Map();
           this.messages = new Map();
           this.activeGroupId = null;
           this.isLoading = false;
       }
       
       // Методы управления состоянием...
   }
   ```

2. **Создать service для бизнес-логики**
   ```javascript
   // src/features/group-chat/services/group-chat.service.js
   export class GroupChatService {
       constructor(store) {
           this.store = store;
       }
       
       async createGroup(name, description) {
           // Бизнес-логика создания группы
       }
       
       async sendMessage(groupChatId, text, fileId = null) {
           // Бизнес-логика отправки сообщения
       }
   }
   ```

3. **Создать UI компоненты**
   ```javascript
   // src/features/group-chat/ui/group-list.ui.js
   export class GroupListUI {
       constructor(container, store) {
           this.container = container;
           this.store = store;
           this.setupListeners();
       }
       
       render() {
           // Рендеринг списка групп
       }
   }
   ```

4. **Создать WebSocket обработчики**
   ```javascript
   // src/features/group-chat/handlers/group-chat.handler.js
   export const groupChatHandlers = {
       'group_created': (data) => groupChatStore.addGroup(data),
       'group_chats': (data) => groupChatStore.setGroups(data),
       'group_chat_message': (data) => groupChatStore.addMessage(data),
       // ... остальные обработчики
   };
   ```

### Фаза 2: Система логирования

Создать `src/utils/logger.js`:

```javascript
class Logger {
    constructor(level = 'INFO') {
        this.level = level;
        this.scopes = new Map();
    }
    
    debug(scope, action, data) {
        if (this.level === 'DEBUG') {
            console.debug(`[${scope}] ${action}`, data);
        }
    }
    
    info(scope, action, data) {
        if (['DEBUG', 'INFO'].includes(this.level)) {
            console.log(`[${scope}] ${action}`, data);
        }
    }
    
    warn(scope, action, data) {
        if (['DEBUG', 'INFO', 'WARN'].includes(this.level)) {
            console.warn(`[${scope}] ${action}`, data);
        }
    }
    
    error(scope, action, error) {
        console.error(`[${scope}] ${action}`, error);
        this.sendToMonitoring(scope, action, error);
    }
}

export const logger = new Logger(process.env.NODE_ENV === 'production' ? 'WARN' : 'DEBUG');
```

### Фаза 3: Тесты

1. **Unit тесты для утилит**
   ```bash
   npm install --save-dev jest @types/jest
   ```

2. **Пример теста:**
   ```javascript
   // tests/utils/formatting.test.js
   import { formatTime, escapeHtml, truncateText } from '../../src/features/group-chat/utils/formatting.js';
   
   describe('formatTime', () => {
       test('should format timestamp to HH:mm', () => {
           const date = new Date('2024-01-01T18:45:00');
           expect(formatTime(date)).toBe('18:45');
       });
   });
   ```

---

## 🎯 Цели рефакторинга

1. **Читаемость:** < 300 строк на файл, < 50 строк на функцию
2. **Документация:** JSDoc для всех публичных функций
3. **Тестируемость:** > 80% покрытие тестами
4. **Производительность:** < 100ms для рендеринга 1000 сообщений
5. **Поддерживаемость:** Четкое разделение ответственности

---

## ⚠️ Важные моменты

### Не ломайте существующий код

1. **Постепенный рефакторинг:**
   - Не меняйте всё сразу
   - Начните с новых модулей
   - Потом переносите существующий код

2. **Тестирование:**
   - Проверяйте работу после каждого изменения
   - Запускайте приложение
   - Тестируйте групповые чаты и звонки

3. **Backward compatibility:**
   - Оставляйте старые экспорты для совместимости
   - Используйте `export * from './new-module.js'`

### Пример постепенного рефакторинга

```javascript
// Старый код (group-chat.js)
const groupChats = new Map();

export function createGroupChat(name, description) {
    console.log('createGroupChat called:', { name, description });
    return sendSignalPayload('create_group_chat', { name, description }, null);
}

// Новый код (services/group-chat.service.js)
import { validateGroupData } from '../utils/validation.js';
import { logger } from '../../../utils/logger.js';

export class GroupChatService {
    constructor(store) {
        this.store = store;
    }
    
    createGroup(name, description = '') {
        const validation = validateGroupData({ name, description });
        
        if (!validation.valid) {
            logger.error('group-chat', 'validation-failed', validation.errors);
            return false;
        }
        
        logger.debug('group-chat', 'create-group', { name });
        return this.sendSignal('create_group_chat', { name, description });
    }
}

// Обратная совместимость (group-chat.js)
import { GroupChatService } from './services/group-chat.service.js';
import { GroupChatStore } from './stores/group-chat.store.js';

const store = new GroupChatStore();
const service = new GroupChatService(store);

// Старые экспорты для совместимости
export const createGroupChat = (name, description) => service.createGroup(name, description);
export const getGroupChats = () => service.getAll();
// ... остальные экспорты
```

---

## 📚 Дополнительные ресурсы

- [REFACTORING_PLAN.md](./REFACTORING_PLAN.md) - полный план рефакторинга
- [ESLint документация](https://eslint.org/docs/latest/)
- [Prettier документация](https://prettier.io/docs/en/index.html)
- [JSDoc документация](https://jsdoc.app/)

---

**Создано:** 2024-03-17  
**Автор:** Codex CLI
