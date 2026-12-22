import { useState } from "react";
import { authError, changePin, pinProblem } from "../account";
import { toast } from "../ui";
import { PinInput } from "./AuthScreen";
import Sheet, { LABEL, PRIMARY } from "./Sheet";

export default function PinModal({ onClose }) {
  const [old, setOld] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <Sheet title="Cambiar mi PIN" onClose={onClose} onSubmit={async (e) => {
      e.preventDefault();
      const problem = pinProblem(pin);
      setError(problem);
      if (problem) return;
      setBusy(true);
      try {
        await changePin(old, pin);
        toast("PIN cambiado 🔐");
        onClose();
      } catch (err) {
        setError(err.code === "auth/invalid-credential" || err.code === "auth/wrong-password" ? "El PIN actual no es ese." : authError(err));
        setBusy(false);
      }
    }}>
      <label className={LABEL} htmlFor="pinviejo">PIN actual</label>
      <PinInput id="pinviejo" value={old} onChange={setOld} className="mb-4" />
      <label className={LABEL} htmlFor="pinnuevo">PIN nuevo</label>
      <PinInput id="pinnuevo" value={pin} onChange={setPin} isNew className="mb-4" />
      {error && <p role="alert" className="text-sm font-bold text-primary mb-4">{error}</p>}
      <button className={PRIMARY} disabled={busy || old.length < 6 || pin.length < 6}>{busy ? "Un momento..." : "Cambiar PIN"}</button>
    </Sheet>
  );
}
