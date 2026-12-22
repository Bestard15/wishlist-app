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

// Mandar mi lista o un grupo: WhatsApp abre su lista de contactos con el mensaje ya escrito
export function ShareButtons({ code, message, ask }) {
  const url = shareUrl(code, ask);
  const button = "flex-auto whitespace-nowrap text-sm font-extrabold rounded-bubble min-h-[48px] flex items-center justify-center px-3";
  return (
    <>
      <div className="flex gap-2">
        <a href={`https://wa.me/?text=${encodeURIComponent(`${message} ${url}`)}`} target="_blank" rel="noreferrer"
          className={`${button} bg-primary text-white`}>Mandar por WhatsApp</a>
        <button type="button" onClick={() => copy(url, "Enlace copiado: pégalo donde quieras 🔗")}
          className={`${button} bg-white ring-1 ring-ink/15 text-ink/70`}>Copiar enlace</button>
      </div>
      {navigator.share && (
        <button type="button" className="w-full mt-1 text-sm font-bold text-ink/60 min-h-[44px]"
          onClick={() => navigator.share({ text: message, url }).catch(() => {})}>Con otra app</button>
      )}
    </>
  );
}

export const askMessage = "¿Me enseñas tu lista de deseos de Wishy? Abre el enlace y pulsa «Sí, que la vea»:";
export const listMessage = "Esta es mi lista de deseos en Wishy. Abre el enlace, crea tu usuario y te saldrá sola:";

// ID grande con sus botones; sirve para personas y para grupos
export default function MyId({ code, label, help, message }) {
  return (
    <div className="bg-banana/40 rounded-bubble p-4 text-center">
      <p className="text-xs font-bold text-ink/60">{label}</p>
      <p className="text-2xl font-extrabold tracking-widest mt-1 mb-3 select-all" data-testid="code">{fmtCode(code)}</p>
      <ShareButtons code={code} message={message} />
      {help && <p className="text-xs font-semibold text-ink/60 mt-3">{help}</p>}
    </div>
  );
}
