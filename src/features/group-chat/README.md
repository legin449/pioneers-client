# Модуль групповых чатов

Модуль предоставляет полный функционал для работы с групповыми чатами и звонками.

## 📁 Структура

```
src/features/group-chat/
├── constants/
│   └── group-chat.constants.js     # Константы и helper функции
├── utils/
│   ├── validation.js                # Валидация данных
│   └── formatting.js                # Форматирование данных
├── stores/
│   ├── index.js                     # Экспорт stores
│   ├── group-chat.store.js          # Store для групп
│   └── group-call.store.js          # Store для звонков
├── services/
│   ├── index.js                     # Экспорт services
│   ├── group-chat.service.js        # Сервис для групп
│   └── group-call.service.js        # Сервис для звонков
├── handlers/
│   └── group-chat.handler.js       # WebSocket обработчики
├── ui/
│   ├── index.js                     # Экспорт UI компонентов
│   ├── group-list.ui.js             # UI списка групп
│   └── group-chat.ui.js             # UI чата группы
├── index.js                         # Главный экспорт
└── USAGE_EXAMPLE.js                 # Примеры использования
```

## 🚀 Быстрый старт

### Импорт

```javascript
import {
    // Stores
    groupChatStore,
    groupCallStore,

    // Services
    groupChatService,
    groupCallService,

    // UI Components
    GroupListUI,
    GroupChatUI,

    // Convenience functions
    createGroup,
    sendMessage,
    setActiveGroup,
    startGroupCall,

    // Handlers
    handleGroupChatMessage
} from './features/group-chat/index.js';
```

### Инициализация

```javascript
// Создать UI компоненты
const groupListUI = new GroupListUI(document.getElementById('group-list'));

const groupChatUI = new GroupChatUI(
    document.getElementById('chat-messages'),
    document.getElementById('chat-input'),
    document.getElementById('chat-send')
);

// Установить обработчики
groupListUI.setOnGroupClick((groupId) => {
    setActiveGroup(groupId);
    const messages = groupChatStore.getMessages(groupId);
    groupChatUI.setActiveGroup(groupId);
    groupChatUI.renderMessages(messages);
});

groupChatUI.setOnSendMessage((text) => {
    const activeGroup = groupChatStore.getActiveGroup();
    sendMessage(activeGroup.id, text);
});

// Подписаться на изменения
groupChatStore.subscribe((state) => {
    console.log('Groups updated:', state.groups);
});
```

## 📖 API

### Stores

#### GroupChatStore

```javascript
// Получить состояние
const state = groupChatStore.getState();

// Получить группу
const group = groupChatStore.getGroup(1);

// Получить все группы
const groups = groupChatStore.getAllGroups();

// Получить активную группу
const activeGroup = groupChatStore.getActiveGroup();

// Получить сообщения группы
const messages = groupChatStore.getMessages(1);

// Подписаться на изменения
const unsubscribe = groupChatStore.subscribe((state) => {
    console.log('State changed:', state);
});
```

#### GroupCallStore

```javascript
// Начать звонок
groupCallStore.startCall(1, 'group-1-1234567890', 'user123');

// Добавить участника
groupCallStore.addParticipant(1, 'user456');

// Получить участников
const participants = groupCallStore.getParticipants(1);

// Проверить, есть ли активный звонок
const hasCall = groupCallStore.hasActiveCall(1);

// Завершить звонок
groupCallStore.endCall(1);
```

### Services

#### GroupChatService

```javascript
// Создать группу
groupChatService.createGroup('Моя группа', 'Описание');

// Отправить сообщение
groupChatService.sendMessage(1, 'Привет!');

// Запросить историю сообщений
groupChatService.getMessageHistory(1, 100, 0);

// Добавить участника
groupChatService.addMember(1, 'user123');

// Обработать WebSocket событие
groupChatService.handleGroupCreated(data);
groupChatService.handleGroupChatMessage(message);
```

#### GroupCallService

```javascript
// Начать звонок
await groupCallService.startCall(1);

// Присоединиться к звонку
await groupCallService.joinCall(1);

// Покинуть звонок
await groupCallService.leaveCall(1);

// Завершить звонок для всех
await groupCallService.endCallForAll(1);
```

### UI Components

#### GroupListUI

```javascript
const groupListUI = new GroupListUI(container);

// Установить обработчик клика
groupListUI.setOnGroupClick((groupId) => {
    console.log('Group clicked:', groupId);
});

// Принудительно рендерить
groupListUI.render();

// Уничтожить компонент
groupListUI.destroy();
```

#### GroupChatUI

```javascript
const groupChatUI = new GroupChatUI(
    messagesContainer,
    inputElement,
    sendButton
);

// Установить активную группу
groupChatUI.setActiveGroup(1);

// Установить текущего пользователя
groupChatUI.setCurrentUsername('john');

// Рендерить сообщения
groupChatUI.renderMessages(messages);

// Установить обработчик отправки
groupChatUI.setOnSendMessage((text) => {
    console.log('Send:', text);
});

// Очистить чат
groupChatUI.clear();
```

### WebSocket Integration

```javascript
// В websocket.js
import { handleGroupChatMessage } from '../features/group-chat/index.js';

// В функции обработки сообщений
switch (message.type) {
    case 'group_created':
    case 'group_chats':
    case 'group_chat_message':
    case 'group_call_started':
        handleGroupChatMessage(message.type, message.data);
        break;
}
```

## 🏗 Архитектура

### Реактивность

```javascript
// Store автоматически уведомляет подписчиков
groupChatStore.subscribe((state) => {
    // Обновить UI
    groupListUI.render();
});

// При изменении Store
groupChatStore.addGroup(group); // Автоматически вызовет все подписки
```

### Разделение ответственности

- **Store**: Управление состоянием
- **Service**: Бизнес-логика
- **Handler**: WebSocket обработчики
- **UI**: Рендеринг

## 📊 Примеры

См. `USAGE_EXAMPLE.js` для полных примеров использования.

## 🔗 Связанные файлы

- `constants/group-chat.constants.js` - Константы и helper функции
- `utils/validation.js` - Валидация данных
- `utils/formatting.js` - Форматирование данных
- `stores/group-chat.store.js` - Store для групп
- `stores/group-call.store.js` - Store для звонков
- `services/group-chat.service.js` - Сервис для групп
- `services/group-call.service.js` - Сервис для звонков
- `handlers/group-chat.handler.js` - WebSocket обработчики
- `ui/group-list.ui.js` - UI списка групп
- `ui/group-chat.ui.js` - UI чата группы
- `index.js` - Главный экспорт

## 🧪 Тестирование

```javascript
// Тестирование Store
const store = new GroupChatStore();
store.addGroup({ id: 1, name: 'Test' });
assert(store.getGroup(1).name === 'Test');

// Тестирование Service
const service = new GroupChatService(store);
service.sendMessage(1, 'Hello');
assert(store.getMessages(1).length === 1);

// Тестирование UI
const container = document.createElement('div');
const ui = new GroupListUI(container);
ui.render();
assert(container.children.length > 0);
```

## 📝 TODO

- [ ] Добавить тесты для Store
- [ ] Добавить тесты для Service
- [ ] Добавить тесты для UI
- [ ] Добавить документацию для WebSocket интеграции
- [ ] Оптимизировать рендеринг для больших списков

---

**Версия:** 1.0.0  
**Автор:** Codex CLI  
**Дата:** 2024-03-17
