importScripts("https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyBo_OGeSLmJEJUoNDxRUxLwK4Htu7gsy_E",
  authDomain: "tokio-48d0a.firebaseapp.com",
  projectId: "tokio-48d0a",
  storageBucket: "tokio-48d0a.firebasestorage.app",
  messagingSenderId: "911701950830",
  appId: "1:911701950830:android:0bc88e25910c4e14f7817f",
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log("[firebase-sw.js] Received background message ", payload);
  const notificationTitle = payload.notification.title;
  const notificationOptions = {
    body: payload.notification.body,
    icon: "/favicon/android-chrome-192x192.png",
    data: payload.data,
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  let url = self.location.origin;
  if (data.type === "price_alert" && data.pid) {
    url = `${url}/product/${data.pid}`;
  }

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ("focus" in client && "navigate" in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(url);
    }),
  );
});
