/**
 * Native notifications: OS notifications in the desktop app, Web
 * Notifications in a browser. Respects Settings → Desktop notifications.
 */

import { isDesktop } from './local-ai';

const SETTINGS_KEY = 'kaal_app_settings'; // same key as SettingsContext

function enabled(): boolean {
  try {
    const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    return s.pushNotifications !== false;
  } catch {
    return true;
  }
}

/** Ask for permission. Returns true if notifications can be shown. */
export async function requestNotificationPermission(): Promise<boolean> {
  if (isDesktop()) {
    const n = await import('@tauri-apps/plugin-notification');
    if (await n.isPermissionGranted()) return true;
    return (await n.requestPermission()) === 'granted';
  }
  if (typeof Notification === 'undefined') return false;
  if (Notification.permission === 'granted') return true;
  return (await Notification.requestPermission()) === 'granted';
}

/** Show a notification if the user allows them. */
export async function notify(title: string, body: string): Promise<void> {
  if (!enabled()) return;
  try {
    if (isDesktop()) {
      const n = await import('@tauri-apps/plugin-notification');
      if (!(await n.isPermissionGranted())) return;
      n.sendNotification({ title, body });
      return;
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(title, { body, tag: 'kaal-nudge' });
    }
  } catch (e) {
    console.warn('[notify] failed', e);
  }
}

/** Notify only when KAAL isn't in front of the user (window hidden or unfocused). */
export async function notifyIfAway(title: string, body: string): Promise<void> {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible' && document.hasFocus()) return;
  await notify(title, body);
}
