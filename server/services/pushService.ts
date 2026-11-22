import webpush from 'web-push';
import { storage } from '../storage';

const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || '';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';

if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(
    'mailto:support@itsource.com',
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY
  );
}

export interface PushPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  tag?: string;
  data?: {
    url?: string;
    [key: string]: any;
  };
}

export async function sendPushNotification(userId: string, payload: PushPayload): Promise<{ success: number; failed: number }> {
  const subscriptions = await storage.getPushSubscriptions(userId);
  
  let success = 0;
  let failed = 0;
  
  for (const subscription of subscriptions) {
    try {
      await webpush.sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: {
            p256dh: subscription.p256dh,
            auth: subscription.auth,
          },
        },
        JSON.stringify(payload)
      );
      success++;
    } catch (error: any) {
      console.error('Push notification failed:', error.message);
      
      if (error.statusCode === 404 || error.statusCode === 410) {
        await storage.deletePushSubscription(subscription.endpoint);
        console.log('Removed invalid push subscription');
      }
      failed++;
    }
  }
  
  return { success, failed };
}

export async function sendPushNotificationToMultipleUsers(userIds: string[], payload: PushPayload): Promise<{ success: number; failed: number }> {
  let totalSuccess = 0;
  let totalFailed = 0;
  
  for (const userId of userIds) {
    const result = await sendPushNotification(userId, payload);
    totalSuccess += result.success;
    totalFailed += result.failed;
  }
  
  return { success: totalSuccess, failed: totalFailed };
}

export function getVapidPublicKey(): string {
  return VAPID_PUBLIC_KEY;
}
