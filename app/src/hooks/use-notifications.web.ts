import { useEffect } from "react";
import { initializeApp } from "firebase/app";
import { getMessaging, getToken, onMessage, MessagePayload } from "firebase/messaging";
import { router } from "expo-router";
import http from "@/libs/http";
import { useAuth } from "@/ctx/auth";

const firebaseConfig = {
  apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? "",
  authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? "",
  projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? "",
  storageBucket: process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? "",
  messagingSenderId: process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? "",
  appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? "",
};

const VAPID_KEY = process.env.EXPO_PUBLIC_VAPID_KEY ?? "";

const app = firebaseConfig.apiKey ? initializeApp(firebaseConfig) : null;
const messaging = app ? getMessaging(app) : null;

export function useNotifications() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user || user.Verified === false || !messaging) return;

    // getToken() requests permission and mints an FCM registration token — the same
    // identity type the native app and backend already send to.
    registerWebPush().then((token) => {
      if (token) updatePushTokenOnBackend(token);
    });

    // Focused-tab messages aren't shown by FCM; render them ourselves.
    const unsubscribe = onMessage(messaging, (payload) => showNotification(payload));

    return () => unsubscribe();
  }, [user]);
}

async function registerWebPush(): Promise<string | null> {
  if (!messaging || !VAPID_KEY) return null;
  try {
    return (await getToken(messaging, { vapidKey: VAPID_KEY })) ?? null;
  } catch (e) {
    console.error("Web push registration failed", e);
    return null;
  }
}

function showNotification(payload: MessagePayload) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;

  const notif = payload.notification;
  const notifInstance = new Notification(notif?.title ?? "tokio", {
    body: notif?.body,
    icon: "/favicon/android-chrome-192x192.png",
    data: payload.data,
  });
  notifInstance.onclick = () => {
    notifInstance.close();
    window.focus();
    handleNotificationClick(payload.data);
  };
}

function handleNotificationClick(data: MessagePayload["data"]) {
  if (data?.type === "price_alert" && typeof data.pid === "string") {
    router.push({ pathname: "/product/[id]", params: { id: data.pid } });
  }
}

async function updatePushTokenOnBackend(token: string) {
  try {
    await http.put("/auth/push-token", { pushToken: token });
  } catch (error) {
    console.error("Failed to update push token on backend", error);
  }
}
