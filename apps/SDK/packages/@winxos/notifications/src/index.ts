// SPDX-License-Identifier: MIT
// Stub SDK — replaced by native notification system in WinX OS JR runtime.

export interface NotificationOptions {
  title: string;
  body: string;
  icon?: string;
  silent?: boolean;
  urgency?: "low" | "normal" | "critical";
}

export function sendNotification(opts: NotificationOptions): void {
  // biome-ignore lint/suspicious/noExplicitAny: runtime injection
  const native = (window as any).__WINXOS_NOTIFY__;
  if (native) {
    (native as (o: NotificationOptions) => void)(opts);
    return;
  }

  // Web fallback: use the browser Notification API if permitted
  if (!("Notification" in window)) return;

  const send = () => {
    new Notification(opts.title, {
      body: opts.body,
      icon: opts.icon,
      silent: opts.silent ?? false,
    });
  };

  if (Notification.permission === "granted") {
    send();
  } else if (Notification.permission !== "denied") {
    Notification.requestPermission().then((perm) => {
      if (perm === "granted") send();
    });
  }
}
