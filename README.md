# tg-max-bot

Telegram → MAX мессенджер мост. Бот мониторит Telegram-канал и зеркалит контент (текст, фото, видео) в MAX через Bot API.

## Как это работает

1. Вы указываете Telegram-канал для мониторинга
2. Бот получает новые посты через Telegram Bot API (webhook/polling)
3. Контент автоматически отправляется в указанный MAX-чат

## Установка

### 1. Клонировать репозиторий

```bash
git clone https://github.com/Ramilko37/tg-max-bot.git
cd tg-max-bot
npm install
```

### 2. Получить токен Telegram-бота

1. Откройте [@BotFather](https://t.me/BotFather) в Telegram
2. Отправьте `/newbot`, следуйте инструкциям
3. Скопируйте полученный токен (вида `123456:ABC-DEF...`)
4. **Важно:** добавьте бота в канал как администратора, чтобы он видел посты

### 3. Получить токен MAX-бота

1. Перейдите в [MAX Platform](https://platform-api.max.ru/)
2. Создайте нового бота через консоль разработчика
3. Скопируйте токен авторизации
4. Добавьте бота в нужный MAX-чат

### 4. Узнать ID Telegram-канала

- Добавьте бота [@userinfobot](https://t.me/userinfobot) в канал
- Или перешлите сообщение из канала этому боту — он покажет ID
- Каналы имеют ID вида `-100XXXXXXXXXX`

### 5. Настроить окружение

```bash
cp .env.example .env
```

Отредактируйте `.env`:

```env
TG_BOT_TOKEN=123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11
MAX_BOT_TOKEN=your_max_bot_token_here
TG_CHANNEL_ID=-1001234567890
MAX_CHAT_ID=your_max_chat_id
```

### 6. Настроить маппинг каналов (несколько каналов)

Отредактируйте `config/default.json`:

```json
{
  "channels": [
    {
      "telegramChannelId": -1001234567890,
      "maxChatId": "max_chat_1",
      "maxBotToken": "",
      "enabled": true
    },
    {
      "telegramChannelId": -1009876543210,
      "maxChatId": "max_chat_2",
      "maxBotToken": "",
      "enabled": true
    }
  ]
}
```

Если `maxBotToken` пуст — используется общий токен из `.env`.

## Запуск

### Локально

```bash
npm start
```

### С автоперезагрузкой (dev)

```bash
npm run dev
```

### Docker

```bash
docker build -t tg-max-bot .
docker run -d --name tg-max-bot --env-file .env tg-max-bot
```

### PM2 (продакшн)

```bash
npm install -g pm2
pm2 start src/index.js --name tg-max-bot
pm2 save
pm2 startup  # автозапуск при загрузке системы
```

## Структура проекта

```
tg-max-bot/
├── src/
│   ├── index.js          # Точка входа, запуск моста
│   ├── telegram/
│   │   └── watcher.js    # Подписка на TG-канал, парсинг постов
│   ├── max/
│   │   └── publisher.js  # Отправка контента в MAX API
│   └── bridge.js         # Оркестратор: TG события → MAX публикация
├── config/
│   └── default.json      # Маппинг каналов, настройки ретраев
├── .env.example          # Шаблон переменных окружения
├── package.json
├── Dockerfile
└── README.md
```

## Поддерживаемые типы контента

| Тип       | Поддержка |
|-----------|-----------|
| Текст     | ✅         |
| Фото      | ✅ (с caption) |
| Видео     | ✅ (с caption) |
| Документы | ✅         |
| Аудио     | ❌ (TODO) |
| Голосовые | ❌ (TODO) |

## Лимиты

- MAX API: 30 запросов в секунду
- Ретраи: 3 попытки с экспоненциальной задержкой

## Мониторинг

Бот логирует все операции в stdout:

```
[Bridge] Starting with 1 channel(s) mapped.
[TelegramWatcher] Bot launched successfully.
[Bridge] Ready. Listening for channel posts.
[Bridge] New post in "My Channel" (-1001234567890): msgId=42 text=true photo=false video=false
[Bridge] ✅ Post 42 → MAX chat max_chat_1
```

## Лицензия

MIT
