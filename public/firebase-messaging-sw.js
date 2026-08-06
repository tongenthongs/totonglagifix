importScripts('https://www.gstatic.com/firebasejs/9.22.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/9.22.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyDmCGJvGPPh6SfpnW-S9xo-rkATNPpA1wY",
  authDomain: "gen-lang-client-0399652335.firebaseapp.com",
  projectId: "gen-lang-client-0399652335",
  messagingSenderId: "1090742753810",
  appId: "1:1090742753810:web:15f5933a6e6bb1d2a456cb",
  storageBucket: "gen-lang-client-0399652335.firebasestorage.app"
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);
  const notificationTitle = payload.notification?.title || payload.data?.title || "Entong Store";
  const notificationOptions = {
    body: payload.notification?.body || payload.data?.body || "Ada pesan baru untuk Anda!",
    icon: "/favicon.ico",
    badge: "/favicon.ico",
    data: payload.data
  };
  self.registration.showNotification(notificationTitle, notificationOptions);
});
