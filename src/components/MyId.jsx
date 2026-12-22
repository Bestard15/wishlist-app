import { fmtCode, shareUrl } from "../data";
import { toast } from "../ui";

export async function copy(text, msg) {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg);
  } catch {
    toast(text);
  }
}

// ID grande con copiar y compartir; sirve para personas y para grupos
export default function MyId({ code, label, help, message }) {
  async function share() {
    const url = shareUrl(code);
    if (navigator.share) {
      try {
        await navigator.share({ text: message, url });
      } catch {
        // cerró el menú de compartir
      }
    } else copy(`${message} ${url}`, "Enlace copiado 🔗");
  }
  return (
    <div className="bg-banana/40 rounded-bubble p-4 text-center">
      <p className="text-xs font-bold text-ink/60">{label}</p>
      <p className="text-2xl font-extrabold tracking-widest my-1 select-all" data-testid="code">{fmtCode(code)}</p>
      <div className="flex gap-2 mt-3">
        <button type="button" onClick={() => copy(fmtCode(code), "ID copiado")}
          className="flex-1 bg-white text-ink/70 text-sm font-extrabold rounded-bubble min-h-[44px]">
          Copiar
        </button>
        <button type="button" onClick={share}
          className="flex-1 bg-primary text-white text-sm font-extrabold rounded-bubble min-h-[44px]">
          Compartir
        </button>
      </div>
      {help && <p className="text-xs font-semibold text-ink/60 mt-3">{help}</p>}
    </div>
  );
}
