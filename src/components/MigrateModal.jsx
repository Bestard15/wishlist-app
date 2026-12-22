import { useState } from "react";
import { claimLegacy, importLegacy, run } from "../data";
import { toast } from "../ui";
import Sheet, { INPUT, LABEL, PRIMARY } from "./Sheet";

export default function MigrateModal({ uid, profile, legacy, onDone, onClose }) {
  const [name, setName] = useState(profile.name);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  async function bring(withPin) {
    setBusy(true);
    let count;
    const ok = await run(async () => {
      const n = legacy.me || (await claimLegacy(uid, name || profile.name, withPin));
      count = await importLegacy(uid, n);
    });
    setBusy(false);
    if (!ok) return;
    toast(`${count} deseos traídos ✨`);
    onDone();
  }
  return (
    <Sheet title="Traer mi lista anterior" onClose={onClose} onSubmit={(e) => {
      e.preventDefault();
      bring(pin);
    }}>
      <p className="text-sm font-semibold text-ink/60 mb-4">
        Vienen tus deseos, el historial, tus ideas secretas, las ocasiones y las tallas. Cuando la otra persona haga lo
        mismo, quedaréis conectados y cada uno recuperará lo que tenía pillado.
      </p>
      {!legacy.me && (
        <>
          <label className={LABEL} htmlFor="mn">Tu nombre en la app anterior</label>
          <input id="mn" className={`${INPUT} mb-4`} value={name} onChange={(e) => setName(e.target.value)} />
          <label className={LABEL} htmlFor="mp">Tu PIN de antes</label>
          <input id="mp" type="password" inputMode="numeric" autoComplete="off" maxLength={6} className={`${INPUT} mb-5`}
            value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
        </>
      )}
      <button className={PRIMARY} disabled={busy || (!legacy.me && (pin.length < 4 || !name.trim()))}>
        {busy ? "Trayendo..." : "Traer mi lista"}
      </button>
      {!legacy.me && (
        <button type="button" disabled={busy} onClick={() => bring("")}
          className="mt-3 w-full min-h-[44px] text-sm font-bold text-ink/60">
          No me acuerdo del PIN
        </button>
      )}
    </Sheet>
  );
}
