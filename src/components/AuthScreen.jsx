import { useState } from "react";
import { authError, pinProblem, signIn, signUp, userKey } from "../account";
import { Backdrop, INPUT, LABEL, PRIMARY } from "./Sheet";

export function PinInput({ id, value, onChange, isNew, className = "" }) {
  return (
    <input id={id} type="password" inputMode="numeric" maxLength={6} required
      autoComplete={isNew ? "new-password" : "current-password"} placeholder="••••••"
      className={`${INPUT} text-center text-2xl tracking-[0.5em] ${className}`}
      value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, ""))} />
  );
}

export default function AuthScreen({ invited, ask }) {
  const [isNew, setIsNew] = useState(!!invited && !ask);
  const [name, setName] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    const problem = userKey(name).length < 2
      ? "El usuario necesita al menos 2 letras o números."
      : isNew ? pinProblem(pin) : pin.length < 6 ? "El PIN son 6 cifras." : "";
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      await (isNew ? signUp : signIn)(name, pin);
    } catch (err) {
      setError(authError(err));
      setBusy(false);
    }
  }

  return (
    <div className="min-h-dvh flex items-center justify-center font-rounded text-ink px-4 py-10">
      <Backdrop />
      <form onSubmit={submit} className="w-full max-w-sm bg-white/90 backdrop-blur rounded-blob shadow-float p-8 animate-popIn">
        <div className="text-5xl mb-3" aria-hidden>🎁</div>
        <h1 className="text-2xl font-extrabold mb-1">{isNew ? "Crea tu usuario" : "Entra en Wishy"}</h1>
        <p className="text-sm text-ink/60 mb-6">
          {invited && isNew
            ? "Te han pasado una lista o un grupo en Wishy. Crea tu usuario y lo verás al entrar."
            : ask ? "Alguien de tu gente quiere ver tu lista. Entra con tu usuario para contestar."
              : "Tu lista, las de tu gente y tus ideas para regalar."}
        </p>
        <label className={LABEL} htmlFor="usuario">Usuario</label>
        <input id="usuario" required maxLength={30} autoComplete="username" autoCorrect="off" spellCheck={false}
          className={`${INPUT} mb-4`} placeholder={isNew ? "Tu nombre, por ejemplo" : ""}
          value={name} onChange={(e) => setName(e.target.value)} />
        <label className={LABEL} htmlFor="pin">PIN de 6 cifras</label>
        <PinInput id="pin" value={pin} onChange={setPin} isNew={isNew} className="mb-4" />
        <p className="text-xs font-semibold text-ink/55 mb-4">
          {isNew ? "Apúntalo y no lo compartas: no hay correo para recuperarlo." : "Este dispositivo te recordará hasta que cierres sesión."}
        </p>
        {error && <p role="alert" className="text-sm font-bold text-primary mb-4">{error}</p>}
        <button className={PRIMARY} disabled={busy}>{busy ? "Un momento..." : isNew ? "Crear usuario" : "Entrar"}</button>
        <button type="button" className="mt-4 w-full text-sm font-bold text-ink/60 min-h-[44px]"
          onClick={() => { setIsNew(!isNew); setError(""); }}>
          {isNew ? "Ya tengo usuario" : "Es mi primera vez"}
        </button>
        {!isNew && (
          <p className="text-center text-xs font-semibold text-ink/50 mt-1">
            ¿Has olvidado el PIN? Díselo a quien te pasó la app.
          </p>
        )}
      </form>
    </div>
  );
}
