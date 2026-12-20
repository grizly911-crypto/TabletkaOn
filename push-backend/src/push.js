import webpush from 'web-push';

export function createWebPushSender({ publicKey, privateKey, subject }) {
  if (!publicKey || !privateKey || !subject) {
    throw new Error('VAPID keys and subject are required');
  }
  webpush.setVapidDetails(subject, publicKey, privateKey);
  return {
    async send(subscription, payload) {
      try {
        await webpush.sendNotification(
          { endpoint: subscription.endpoint, keys: subscription.keys },
          JSON.stringify(payload),
          { TTL: 3600, urgency: 'high', timeout: 8000 },
        );
        return { ok: true, statusCode: 201 };
      } catch (err) {
        const statusCode = typeof err?.statusCode === 'number' ? err.statusCode : 0;
        const message = typeof err?.body === 'string' && err.body ? err.body.slice(0, 300) : (err?.message ?? 'send failed');
        return { ok: false, statusCode, message };
      }
    },
  };
}
