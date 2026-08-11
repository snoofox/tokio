import { useEffect } from "react";
import { Platform } from "react-native";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import http from "@/libs/http";
import { useAuth } from "@/ctx/auth";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export function useNotifications() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user || user.Verified === false || Platform.OS === "web") return;

    registerForPushNotificationsAsync()
      .then((token) => {
        if (token) updatePushTokenOnBackend(token);
      })
      .catch((e) => console.error("Failed to register for push notifications", e));

    const notificationListener = Notifications.addNotificationReceivedListener(() => {});
    const responseListener = Notifications.addNotificationResponseReceivedListener(
      handleNotificationResponse,
    );

    const lastResponse = Notifications.getLastNotificationResponse();
    if (lastResponse) {
      handleNotificationResponse(lastResponse);
      Notifications.clearLastNotificationResponse();
    }

    return () => {
      notificationListener.remove();
      responseListener.remove();
    };
  }, [user]);
}

function handleNotificationResponse(response: Notifications.NotificationResponse) {
  const data = response.notification.request.content.data;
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

async function registerForPushNotificationsAsync() {
  let token;

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "default",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#FF231F7C",
    });
  }

  if (Device.isDevice) {
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== "granted") {
      return;
    }

    try {
      token = (await Notifications.getDevicePushTokenAsync()).data;
    } catch (e) {
      console.error("Failed to get push token", e);
    }
  } else {
    console.log("Must use physical device for Push Notifications");
  }

  return token;
}
