/**
 * Bridge — orchestrator between Telegram watcher and MAX publisher.
 * Handles channel routing, retries, and error resilience.
 */

const { TelegramWatcher } = require('../telegram/watcher');
const { MaxPublisher } = require('../max/publisher');

class Bridge {
  /**
   * @param {object} config — full config object from config/default.json
   * @param {string} tgToken — Telegram bot token
   * @param {string} maxToken — MAX bot token (default)
   */
  constructor(config, tgToken, maxToken) {
    this.config = config;
    this.tgToken = tgToken;
    this.maxToken = maxToken;

    // Build channel map: telegramChannelId → channelConfig
    this.channelMap = new Map();
    for (const ch of config.channels || []) {
      if (ch.enabled !== false) {
        this.channelMap.set(ch.telegramChannelId, ch);
      }
    }

    this.watcher = null;
    this.publisher = null;
    this.retryConfig = config.retry || { maxAttempts: 3, delayMs: 2000 };
  }

  /**
   * Start the bridge.
   */
  async start() {
    console.log(`[Bridge] Starting with ${this.channelMap.size} channel(s) mapped.`);

    // Initialize publisher (needs TG bot for file downloads)
    // We'll set it up after watcher creates its bot instance
    this.watcher = new TelegramWatcher(this.tgToken, (event) => {
      this._handlePost(event);
    });

    // Publisher will use the watcher's bot for file downloads
    // We need to create it after watcher initializes
    this.publisher = new MaxPublisher(this.maxToken, null);

    // Patch: expose watcher's bot for file downloads
    const origStart = this.watcher.start.bind(this.watcher);
    this.watcher.start = async () => {
      await origStart();
      // Now the bot is launched, we can reference it
      this.publisher.telegramBot = this.watcher.bot;
    };

    await this.watcher.start();
    console.log('[Bridge] Ready. Listening for channel posts.');
  }

  /**
   * Handle an incoming Telegram post event.
   */
  async _handlePost(event) {
    const channelConfig = this.channelMap.get(event.chatId);

    if (!channelConfig) {
      // Not a mapped channel — skip silently
      return;
    }

    console.log(
      `[Bridge] New post in "${event.chatTitle}" (${event.chatId}): ` +
      `msgId=${event.messageId} text=${!!event.text} photo=${!!event.photo} video=${!!event.video}`
    );

    await this._publishWithRetry(event, channelConfig);
  }

  /**
   * Publish with retry logic.
   */
  async _publishWithRetry(event, channelConfig, attempt = 1) {
    try {
      const maxToken = channelConfig.maxBotToken || this.maxToken;

      // Use dedicated publisher per channel if custom token
      const publisher = channelConfig.maxBotToken
        ? new MaxPublisher(maxToken, this.watcher?.bot)
        : this.publisher;

      await publisher.publish(event, channelConfig.maxChatId, channelConfig);

      if (event.edited) {
        console.log(`[Bridge] ✏️ Edited post ${event.messageId} synced to MAX.`);
      } else {
        console.log(`[Bridge] ✅ Post ${event.messageId} → MAX chat ${channelConfig.maxChatId}`);
      }
    } catch (err) {
      console.error(
        `[Bridge] ❌ Publish failed (attempt ${attempt}/${this.retryConfig.maxAttempts}):`,
        err.response?.data || err.message
      );

      if (attempt < this.retryConfig.maxAttempts) {
        const delay = this.retryConfig.delayMs * attempt;
        console.log(`[Bridge] Retrying in ${delay}ms...`);
        await new Promise((r) => setTimeout(r, delay));
        return this._publishWithRetry(event, channelConfig, attempt + 1);
      }

      console.error(`[Bridge] Giving up on post ${event.messageId} after ${attempt} attempts.`);
    }
  }

  /**
   * Graceful shutdown.
   */
  stop() {
    if (this.watcher) {
      this.watcher.stop();
    }
    console.log('[Bridge] Stopped.');
  }
}

module.exports = { Bridge };
