/**
 * MAX Publisher — sends content to MAX messenger via Platform API.
 * Docs: https://platform-api.max.ru/
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');
const os = require('os');

const MAX_API_BASE = 'https://platform-api.max.ru';

class MaxPublisher {
  /**
   * @param {string} token — MAX Bot API token
   * @param {object} telegramBot — Telegraf bot instance (for file downloads)
   * @param {object} options — { rateLimitMs }
   */
  constructor(token, telegramBot, options = {}) {
    this.token = token;
    this.telegramBot = telegramBot;
    this.rateLimitMs = options.rateLimitMs || 35; // ~30 rps with margin

    this.client = axios.create({
      baseURL: MAX_API_BASE,
      headers: {
        'Authorization': this.token,
        'Content-Type': 'application/json',
      },
      timeout: 30000,
    });
  }

  /**
   * Verify bot credentials.
   */
  async getMe() {
    const res = await this.client.get('/me');
    return res.data;
  }

  /**
   * Send text message to MAX chat.
   */
  async sendText(chatId, text) {
    const res = await this.client.post('/messages', {
      chat_id: chatId,
      text: text,
    });
    return res.data;
  }

  /**
   * Download file from Telegram and upload to MAX.
   * Returns the MAX response.
   */
  async _downloadAndSendMedia(chatId, fileId, caption, mediaType) {
    // Get file link from Telegram
    const fileLink = await this.telegramBot.telegram.getFileLink(fileId);
    const tempDir = os.tmpdir();
    const ext = mediaType === 'video' ? '.mp4' : '.jpg';
    const tempPath = path.join(tempDir, `tg_${Date.now()}${ext}`);

    try {
      // Download from Telegram
      const response = await axios.get(fileLink.href, {
        responseType: 'arraybuffer',
        timeout: 60000,
      });
      fs.writeFileSync(tempPath, response.data);

      // Upload to MAX using multipart/form-data
      const FormData = require('axios').toFormData
        ? axios.toFormData
        : null;

      // Use axios with FormData for multipart upload
      const uploadRes = await axios.post(
        `${MAX_API_BASE}/messages`,
        {
          chat_id: chatId,
          text: caption || '',
          attachments: [
            {
              type: mediaType,
              payload: fs.createReadStream(tempPath),
            },
          ],
        },
        {
          headers: {
            'Authorization': this.token,
          },
          timeout: 120000,
          maxBodyLength: 50 * 1024 * 1024,
        }
      );

      return uploadRes.data;
    } finally {
      // Cleanup temp file
      try {
        fs.unlinkSync(tempPath);
      } catch {}
    }
  }

  /**
   * Publish a post event to MAX.
   * @param {object} event — structured post event from watcher
   * @param {string} maxChatId — target MAX chat ID
   * @param {object} channelConfig — optional per-channel config override
   */
  async publish(event, maxChatId, channelConfig = {}) {
    const targetChat = channelConfig.maxChatId || maxChatId;

    // Text-only message
    if (event.text && !event.photo && !event.video && !event.document) {
      return this.sendText(targetChat, event.text);
    }

    // Photo with optional caption
    if (event.photo) {
      const text = event.caption || '';
      if (text) {
        return this.sendText(targetChat, `📸 ${text}`);
      }
      // For actual photo upload, we'd need Telegram file download
      // Simplified: send caption as text (full media upload below)
      return this._downloadAndSendMedia(targetChat, event.photo.fileId, event.caption, 'photo');
    }

    // Video with optional caption
    if (event.video) {
      return this._downloadAndSendMedia(targetChat, event.video.fileId, event.caption, 'video');
    }

    // Document
    if (event.document) {
      return this._downloadAndSendMedia(targetChat, event.document.fileId, event.caption, 'file');
    }

    // Fallback: send whatever text/caption we have
    if (event.caption) {
      return this.sendText(targetChat, event.caption);
    }

    console.warn('[MaxPublisher] No content to publish for event:', event.messageId);
    return null;
  }

  /**
   * Rate-limited sleep.
   */
  async _throttle() {
    return new Promise((resolve) => setTimeout(resolve, this.rateLimitMs));
  }
}

module.exports = { MaxPublisher };
