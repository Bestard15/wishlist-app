// Usuario + PIN sobre Firebase Auth. El usuario se convierte en una dirección interna
// (no recibe correo) y el PIN de 6 cifras es la contraseña: lo comprueba y limita el servidor.
import {
  createUserWithEmailAndPassword, EmailAuthProvider, reauthenticateWithCredential,
  signInWithEmailAndPassword, updatePassword
} from "firebase/auth";
import { auth } from "./firebase";

export const userKey = (name) =>
  name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const address = (name) => `${userKey(name)}@wishlist-duo.firebaseapp.com`;

export function pinProblem(pin) {
  if (!/^\d{6}$/.test(pin)) return "El PIN son 6 cifras.";
  if (/^(\d)\1+$/.test(pin) || "01234567890".includes(pin) || "09876543210".includes(pin))
    return "Ese PIN es demasiado fácil de adivinar. Elige otro.";
  return "";
}

const NO_MATCH = "El usuario o el PIN no coinciden. Si aún no tienes usuario, pulsa «Es mi primera vez».";
const ERRORS = {
  "auth/email-already-in-use": "Ese usuario ya existe. Si es el tuyo, entra con tu PIN; si no, elige otro.",
  "auth/invalid-credential": NO_MATCH,
  "auth/user-not-found": NO_MATCH,
  "auth/wrong-password": NO_MATCH,
  "auth/too-many-requests": "Demasiados intentos. Espera unos minutos.",
  "auth/network-request-failed": "No hay conexión."
};
export const authError = (e) =>
  ERRORS[e.code] || `No ha salido bien. Prueba otra vez y, si sigue igual, pasa este código: ${e.code || e.message}`;

// Nombre recién elegido: Session lo usa para crear el perfil sin volver a preguntarlo
let newName = null;
export const takeNewName = () => newName;
export const clearNewName = () => { newName = null; };

export async function signUp(name, pin) {
  newName = name.trim();
  try {
    await createUserWithEmailAndPassword(auth, address(name), pin);
  } catch (e) {
    newName = null;
    throw e;
  }
}
export const signIn = (name, pin) => signInWithEmailAndPassword(auth, address(name), pin);
export const myUser = () => auth.currentUser?.email?.split("@")[0] || "";
export async function changePin(oldPin, pin) {
  const u = auth.currentUser;
  await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, oldPin));
  await updatePassword(u, pin);
}
