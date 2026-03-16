/**
 * Entry point — loads config and starts the bridge.
 */

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { Bridge } = require('./bridge');

// Load config
const configPath = path.join(__dirname, '..', 'config', 'default.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));

// Validate env
const TG_BOT_TOKEN = process.env.TG_BOT_TOKEN;
const MAX_BOT_TOKEN = process.env.MAX_BOT_TOKEN;

if (!TG_BOT_TOKEN) {
  console.error('❌ TG_BOT_TOKEN is required. Set it in .env file.');
  process.exit(1);
}

if (!MAX_BOT_TOKEN) {
  console.error('❌ MAX_BOT_TOKEN is required. Set it in .env file.');
  process.exit(1);
}

// Override config channel with env vars if provided
if (process.env.TG_CHANNEL_ID && process.env.MAX_CHAT_ID) {
  const channelId = parseInt(process.env.TG_CHANNEL_ID, 10);
  const existing = config.channels.find((c) => c.telegramChannelId === channelId);
  if (existing) {
    existing.maxChatId = process.env.MAX_CHAT_ID;
  } else {
    config.channels.push({
      telegramChannelId: channelId,
      maxChatId: process.env.MAX_CHAT_ID,
      enabled: true,
    });
  }
}

// Start bridge
const bridge = new Bridge(config, TG_BOT_TOKEN, MAX_BOT_TOKEN);

bridge.start().catch((err) => {
  console.error('❌ Failed to start bridge:', err);
  process.exit(1);
});

// Graceful shutdown
process.once('SIGINT', () => bridge.stop());
process.once('SIGTERM', () => bridge.stop());
