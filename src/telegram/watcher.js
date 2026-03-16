/**
 * Telegram Watcher — listens for channel posts via Telegraf.
 * Emits structured event objects for each new post.
 */

const { Telegraf } = require('telegraf');

class TelegramWatcher {
  /**
   * @param {string} token — Telegram Bot API token
   * @param {Function} onPost — callback(postEvent)
   */
  constructor(token, onPost) {
    this.bot = new Telegraf(token);
    this.onPost = onPost;

    this.bot.on('channel_post', (ctx) => {
      const post = ctx.channelPost;
      if (!post) return;

      const event = this._parsePost(post);
      if (event) {
        this.onPost(event);
      }
    });

    // Handle edited channel posts too
    this.bot.on('edited_channel_post', (ctx) => {
      const post = ctx.editedChannelPost;
      if (!post) return;

      const event = this._parsePost(post);
      if (event) {
        event.edited = true;
        this.onPost(event);
      }
    });

    this.bot.catch((err) => {
      console.error('[TelegramWatcher] Bot error:', err.message);
    });
  }

  /**
   * Parse a Telegram message into a structured event.
   */
  _parsePost(post) {
    const base = {
      messageId: post.message_id,
      chatId: post.chat.id,
      chatTitle: post.chat.title || '',
      date: post.date,
      text: null,
      caption: post.caption || null,
      photo: null,
      video: null,
      edited: false,
    };

    // Text-only message
    if (post.text) {
      base.text = post.text;
      return base;
    }

    // Photo — take highest resolution (last in array)
    if (post.photo && post.photo.length > 0) {
      const best = post.photo[post.photo.length - 1];
      base.photo = {
        fileId: best.file_id,
        fileUniqueId: best.file_unique_id,
        width: best.width,
        height: best.height,
        fileSize: best.file_size,
      };
      return base;
    }

    // Video
    if (post.video) {
      base.video = {
        fileId: post.video.file_id,
        fileUniqueId: post.video.file_unique_id,
        duration: post.video.duration,
        width: post.video.width,
        height: post.video.height,
        fileSize: post.video.file_size,
        fileName: post.video.file_name || null,
        mimeType: post.video.mime_type || null,
      };
      return base;
    }

    // Document (generic files)
    if (post.document) {
      base.document = {
        fileId: post.document.file_id,
        fileUniqueId: post.document.file_unique_id,
        fileName: post.document.file_name || null,
        mimeType: post.document.mime_type || null,
        fileSize: post.document.file_size,
      };
      return base;
    }

    // Unsupported but still log it
    console.log(`[TelegramWatcher] Unsupported post type: ${JSON.stringify(Object.keys(post))}`);
    return null;
  }

  /**
   * Start polling for updates.
   */
  async start() {
    console.log('[TelegramWatcher] Starting polling...');
    await this.bot.launch();
    console.log('[TelegramWatcher] Bot launched successfully.');
  }

  /**
   * Graceful stop.
   */
  stop() {
    this.bot.stop();
    console.log('[TelegramWatcher] Bot stopped.');
  }
}

module.exports = { TelegramWatcher };
