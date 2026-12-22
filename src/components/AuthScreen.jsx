import { useState } from "react";
import {
  createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword
} from "firebase/auth";
import { auth } from "../firebase";
import { toast } from "../ui";
import { Backdrop, INPUT, LABEL, PRIMARY } from "./Sheet";

const ERRORS = {
  "auth/email-already-in-use": "Ya hay una cuenta con ese correo. Prueba a entrar.",
  "auth/invalid-email": "Ese correo no parece correcto.",
  "auth/weak-password": "La contraseña necesita al menos 6 caracteres.",
  "auth/password-does-not-meet-requirements": "Esa contraseña es demasiado floja.",
  "auth/invalid-credential": "El correo o la contraseña no coinciden.",
  "auth/too-many-requests": "Demasiados intentos. Espera unos minutos.",
  "auth/network-request-failed": "No hay conexión."
};

export default function AuthScreen({ invited }) {
  const [isNew, setIsNew] = useState(!!invited);
  const [email, setEmail] = useState("");
  const [pass, setPass] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function attempt(work) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(ERRORS[e.code] || "No ha salido bien. Prueba otra vez.");
    }
    setBusy(false);
  }

  return (
    <div className="min-h-dvh flex items-center justify-center font-rounded text-ink px-4 py-10">
      <Backdrop />
      <form
        className="w-full max-w-sm bg-white/90 backdrop-blur rounded-blob shadow-float p-8 animate-popIn"
        onSubmit={(e) => {
          e.preventDefault();
          attempt(() =>
            (isNew ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(auth, email.trim(), pass)
          );
        }}
      >
        <div className="text-5xl mb-3" aria-hidden>🎁</div>
        <h1 className="text-2xl font-extrabold mb-1">{isNew ? "Crea tu cuenta" : "Entra en tu wishlist"}</h1>
        <p className="text-sm text-ink/60 mb-6">
          {invited
            ? "Te han pasado una wishlist. Crea tu cuenta y la verás al entrar."
            : "Tu lista, las de tu gente y tus ideas para regalar."}
        </p>
        <label className={LABEL} htmlFor="email">Correo</label>
        <input id="email" type="email" autoComplete="email" required className={`${INPUT} mb-4`}
          value={email} onChange={(e) => setEmail(e.target.value)} />
        <label className={LABEL} htmlFor="pass">Contraseña</label>
        <input id="pass" type="password" minLength={6} required
          autoComplete={isNew ? "new-password" : "current-password"} className={`${INPUT} mb-4`}
          value={pass} onChange={(e) => setPass(e.target.value)} />
        {error && <p role="alert" className="text-sm font-bold text-primary mb-4">{error}</p>}
        <button className={PRIMARY} disabled={busy}>
          {busy ? "Un momento..." : isNew ? "Crear cuenta" : "Entrar"}
        </button>
        <button type="button" className="mt-4 w-full text-sm font-bold text-ink/60 min-h-[44px]"
          onClick={() => { setIsNew(!isNew); setError(""); }}>
          {isNew ? "Ya tengo cuenta" : "No tengo cuenta: crear una"}
        </button>
        {!isNew && (
          <button type="button" className="w-full text-sm font-bold text-ink/50 min-h-[44px]" disabled={busy}
            onClick={() =>
              email.trim()
                ? attempt(async () => {
                    await sendPasswordResetEmail(auth, email.trim());
                    toast("Te he mandado un correo para cambiarla 📬");
                  })
                : setError("Escribe tu correo arriba y vuelve a pulsar.")
            }>
            He olvidado la contraseña
          </button>
        )}
      </form>
    </div>
  );
}
