// Firebase web app settings for New Chess Order (project ncotestas).
// These values are meant to be public: what protects your data is firestore.rules, not this key.
export const firebaseConfig = {
  apiKey: "AIzaSyBORpndUFstmfNeOX9rpnrq53xHE1M5dJU",
  authDomain: "ncotestas.firebaseapp.com",
  projectId: "ncotestas",
  storageBucket: "ncotestas.firebasestorage.app",
  messagingSenderId: "127758865473",
  appId: "1:127758865473:web:e1046ae9021424d44c62c0",
  // Live presence. The Realtime Database must exist (Firebase console > Build > Realtime Database, europe-west1);
  // until then the game falls back to the Firestore heartbeat.
  databaseURL: "https://ncotestas-default-rtdb.europe-west1.firebasedatabase.app"
};
