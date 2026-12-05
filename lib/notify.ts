import { toast } from 'sonner';
import { alertKey, alertMessage, type PassAlert } from './alerts';
import { useApp } from './store';

/**
 * Tell the user a pass is coming: on the page always, and as a system
 * notification when they have allowed them. A notification goes through the
 * service worker where there is one (phones show no other kind) and is
 * tagged by pass, so two open tabs replace each other's rather than doubling.
 */
export async function announcePass(alert: PassAlert, now: number, zone?: string): Promise<void> {
  const { title, body } = alertMessage(alert, now, zone);
  flagTab(title);
  toast(title, {
    description: body,
    duration: 60_000,
    action: { label: 'Show', onClick: () => useApp.getState().selectByNorad(alert.noradId) },
  });
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const options: NotificationOptions = {
    body,
    tag: alertKey(alert),
    icon: '/icon-192.png',
    data: { noradId: alert.noradId },
  };
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    if (registration) await registration.showNotification(title, options);
    else {
      // Without a service worker there is no click handler there: bring this page forward here.
      const notification = new Notification(title, options);
      notification.onclick = () => {
        window.focus();
        useApp.getState().selectByNorad(alert.noradId);
        notification.close();
      };
    }
  } catch {
    // The page toast has already said it.
  }
}

/** Ask to show notifications, if not yet asked. Resolves to what is allowed. */
export async function askForNotifications(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

/**
 * In a tab out of sight, put the alert in its title, where it shows among the
 * other tabs, until the reader comes back to it. The page's own title returns
 * then, unless something else (a new selection) has replaced it meanwhile.
 */
function flagTab(title: string) {
  if (typeof document === 'undefined' || !document.hidden) return;
  const original = document.title;
  const flagged = `🔔 ${title}`;
  document.title = flagged;
  const restore = () => {
    if (document.hidden) return;
    if (document.title === flagged) document.title = original;
    document.removeEventListener('visibilitychange', restore);
  };
  document.addEventListener('visibilitychange', restore);
}
