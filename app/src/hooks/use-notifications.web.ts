import { useEffect } from "react";
import { initializeApp } from "firebase/app";
import { getMessaging, getToken, onMessage, MessagePayload } from "firebase/messaging";
import { router } from "expo-router";
import http from "@/libs/http";
import { useAuth } from "@/ctx/auth";

const firebaseConfig = {
  apiKey: "AIzaSyBo_OGeSLmJEJUoNDxRUxLwK4Htu7gsy_E",
  authDomain: "tokio-48d0a.firebaseapp.com",
  projectId: "tokio-48d0a",
  storageBucket: "tokio-48d0a.firebasestorage.app",
  messagingSenderId: "911701950830",
  appId: "1:911701950830:android:0bc88e25910c4e14f7817f",
};

const VAPID_KEY =
  "BN6W6yXR9zuC2oTFKeF31VgrxEpzeK-mxfbT_57xgCjMXIVi4J2pOKCUVwz9BeRF_gBYdaI17nEk-FYkJeoHz0M";

const app = initializeApp(firebaseConfig);
const messaging = getMessaging(app);

export function useNotifications() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user || user.Verified === false) return;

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
  const notifInstance = new Notification(notif?.title ?? "Tokio", {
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
