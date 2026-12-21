'use client';

import { useEffect } from 'react';
import { Capacitor } from '@capacitor/core';
import { clientDeviceLabel, getClientDevice } from '@/lib/device-client';

/**
 * Native push bridge for the Capacitor iOS/Android shell.
 * On the web this component does nothing: the service worker handles web push.
 * In the native shell it asks for permission, registers the APNs token with
 * Cashcade, and runs notification actions (Open, mark read, Approve, Deny).
 */
export function NativePushBridge() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let disposed = false;
    const cleanups: Array<() => void> = [];

    const openUrl = (raw: unknown) => {
      const url = typeof raw === 'string' && raw ? raw : '/dashboard';
      if (/^https?:\/\//i.test(url)) {
        try {
          const parsed = new URL(url);
          if (parsed.origin === window.location.origin) {
            window.location.href = `${parsed.pathname}${parsed.search}${parsed.hash}`;
          } else {
            window.location.href = url;
          }
          return;
        } catch {
          /* fall through */
        }
      }
      window.location.href = url.startsWith('/') ? url : '/dashboard';
    };

    const runAction = async (actionId: string, data: Record<string, any>) => {
      const url = typeof data?.url === 'string' ? data.url : '/dashboard';
      const notificationId = typeof data?.notificationId === 'string' ? data.notificationId : null;
      const approvalId = typeof data?.approvalId === 'string' ? data.approvalId : null;
      if (actionId === 'dismiss') return;
      if (actionId === 'mark_read' || actionId === 'read') {
        if (notificationId) {
          await fetch('/api/notifications', {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ ids: [notificationId] }),
          }).catch(() => undefined);
        }
        return;
      }
      if (actionId === 'approve' || actionId === 'deny') {
        if (!approvalId) {
          openUrl('/dashboard/security');
          return;
        }
        await fetch('/api/security/device-approval', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ id: approvalId, decision: actionId }),
        }).catch(() => undefined);
        openUrl('/dashboard/security');
        return;
      }
      if (actionId === 'open' || actionId === 'tap' || !actionId) {
        if (approvalId) {
          openUrl(`/dashboard/security?notifModal=security_approval&requestId=${encodeURIComponent(approvalId)}`);
          return;
        }
        openUrl(url);
        return;
      }
      openUrl(url);
    };

    const setup = async () => {
      try {
        const { PushNotifications } = await import('@capacitor/push-notifications');
        const { LocalNotifications } = await import('@capacitor/local-notifications');
        if (disposed) return;
        try {
          await LocalNotifications.registerActionTypes({
            types: [
              {
                id: 'CASH_OFFER',
                actions: [
                  { id: 'open', title: 'View credit' },
                  { id: 'mark_read', title: 'Got it' },
                ],
              },
              {
                id: 'CASH_CASHOUT',
                actions: [
                  { id: 'open', title: 'Track payout' },
                  { id: 'mark_read', title: 'Got it' },
                ],
              },
              {
                id: 'CASH_LOGIN',
                actions: [
                  { id: 'open', title: 'Review session' },
                  { id: 'mark_read', title: 'That was me' },
                ],
              },
              {
                id: 'CASH_APPROVAL',
                actions: [
                  { id: 'approve', title: 'Approve' },
                  { id: 'deny', title: 'Deny', destructive: true },
                ],
              },
              {
                id: 'CASH_BONUS',
                actions: [
                  { id: 'open', title: 'Open rewards' },
                  { id: 'mark_read', title: 'Got it' },
                ],
              },
              {
                id: 'CASH_SYSTEM',
                actions: [
                  { id: 'open', title: 'Open' },
                  { id: 'mark_read', title: 'Got it' },
                ],
              },
              {
                id: 'CASH_MARKETING',
                actions: [
                  { id: 'open', title: 'Open offer' },
                  { id: 'mark_read', title: 'Dismiss' },
                ],
              },
            ],
          });
        } catch {
          /* categories are also registered natively in AppDelegate */
        }

        let permission = await PushNotifications.checkPermissions();
        if (permission.receive !== 'granted') {
          permission = await PushNotifications.requestPermissions();
        }
        if (permission.receive !== 'granted') return;

        const regListener = await PushNotifications.addListener('registration', (token) => {
          const device = getClientDevice();
          void fetch('/api/push/native', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
              token: token.value,
              platform: Capacitor.getPlatform() === 'android' ? 'android' : 'ios',
              deviceId: device.id || undefined,
              deviceLabel: clientDeviceLabel(),
            }),
          }).catch(() => undefined);
        });
        cleanups.push(() => void regListener.remove());

        const errListener = await PushNotifications.addListener('registrationError', (error) => {
          console.warn('[native-push] registration failed', error);
        });
        cleanups.push(() => void errListener.remove());

        const actionListener = await PushNotifications.addListener(
          'pushNotificationActionPerformed',
          (event) => {
            void runAction(event.actionId || 'tap', (event.notification?.data ?? {}) as Record<string, any>);
          },
        );
        cleanups.push(() => void actionListener.remove());

        const receivedListener = await PushNotifications.addListener('pushNotificationReceived', (event) => {
          window.dispatchEvent(
            new CustomEvent('cashcade:native-push', {
              detail: { title: event.title, body: event.body, data: event.data ?? {} },
            }),
          );
        });
        cleanups.push(() => void receivedListener.remove());

        const localAction = await LocalNotifications.addListener(
          'localNotificationActionPerformed',
          (event) => {
            void runAction(event.actionId || 'tap', (event.notification?.extra ?? {}) as Record<string, any>);
          },
        );
        cleanups.push(() => void localAction.remove());

        await PushNotifications.register();
      } catch (error) {
        console.warn('[native-push] setup failed', error);
      }
    };

    void setup();
    return () => {
      disposed = true;
      for (const cleanup of cleanups) {
        try {
          cleanup();
        } catch {
          /* listener already gone */
        }
      }
    };
  }, []);

  return null;
}
