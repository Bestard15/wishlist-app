import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";

const local = import.meta.env.VITE_EMULATORS === "1";

// Configuración web de Firebase. Es pública por diseño (viaja en la página): lo que protege
// los datos son las reglas de firestore.rules.
const app = initializeApp(
  local
    ? { apiKey: "demo", projectId: "demo-wishlist", authDomain: "localhost" }
    : {
        apiKey: "AIzaSyCqv8_MGIJDn_O-QgYett7izATendE13R0",
        authDomain: "wishlist-duo.firebaseapp.com",
        projectId: "wishlist-duo",
        storageBucket: "wishlist-duo.firebasestorage.app",
        messagingSenderId: "75809287789",
        appId: "1:75809287789:web:121983cbc3438067a89964"
      }
);
export const db = getFirestore(app);
export const auth = getAuth(app);
auth.languageCode = "es";

if (local) {
  connectFirestoreEmulator(db, "127.0.0.1", 8081);
  connectAuthEmulator(auth, "http://127.0.0.1:9098", { disableWarnings: true });
}
