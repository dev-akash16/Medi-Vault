import Notification from '../models/Notification.js';

export const createNotification = async ({ recipient, title, message, type = 'system', link = '' }) => {
  try {
    if (!recipient) return null;
    return await Notification.create({
      recipient,
      title,
      message,
      type,
      link,
    });
  } catch (err) {
    console.error('[Notification Error]', err.message);
    return null;
  }
};
