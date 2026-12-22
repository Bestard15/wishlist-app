import { useState } from "react";
import { fmtPrice, hostnameOf } from "../ui";
import Icon from "./Icon";

export default function WishCard({
  item,
  mode,
  onEdit,
  onDelete,
  onToggleDone,
  onFulfill,
  audience,
  me,
  reservation,
  onReserve,
  onJoin,
  onRelease,
  extra,
  style
}) {
  const [confirming, setConfirming] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const people = reservation?.people || {};
  const names = Object.entries(people).map(([id, name]) => (id === me ? "tú" : name));
  const reserved = mode === "partner" && names.length > 0;
  const iGive = !!people[me];
  const done = mode === "idea" && item.done;
  const muted = reserved || done;
  const occasion = item.occasion;
  const forMe = mode === "partner" && item.forUid && item.forUid === me;
  const badge = "text-xs font-extrabold rounded-full px-2.5 py-1";
  const showImage = item.image && !imgFailed;

  return (
    <div
      style={style}
      onClick={(e) => {
        if (e.target.closest("button, a, input")) return;
        setExpanded((v) => !v);
      }}
      className={`relative rounded-blob shadow-card p-4 sm:p-5 animate-popIn transition-all hover:-translate-y-0.5 hover:shadow-float cursor-pointer ${
        muted ? "bg-success/50 ring-2 ring-success" : "bg-white/90 backdrop-blur"
      }`}
    >
      {reserved && (
        <span className="absolute -top-2.5 right-4 bg-secondary text-white text-xs font-extrabold px-3 py-1 rounded-full shadow-soft -rotate-2">
          ✓ {reservation.shared ? "Entre varios" : "Pillado"}
        </span>
      )}
      {done && (
        <span className="absolute -top-2.5 right-4 bg-secondary text-white text-xs font-extrabold px-3 py-1 rounded-full shadow-soft -rotate-2">
          🥳 Regalada
        </span>
      )}

      {/* Cabecera: miniatura + título. El resto va a ancho completo debajo. */}
      <div className="flex items-center gap-3.5">
        {showImage && !expanded ? (
          <img
            src={item.image}
            alt=""
            onError={() => setImgFailed(true)}
            className={`w-14 h-14 shrink-0 rounded-2xl object-cover ${muted ? "opacity-60" : ""}`}
          />
        ) : (
          <div
            className={`w-12 h-12 shrink-0 rounded-2xl flex items-center justify-center text-2xl ${
              muted
                ? "bg-white/70"
                : item.category === "need"
                  ? "bg-sky/40"
                  : item.category === "whim"
                    ? "bg-peach/40"
                    : "bg-appbg"
            }`}
          >
            {item.emoji || "🎁"}
          </div>
        )}

        <div className="min-w-0 flex-1 flex items-baseline gap-2">
          <p
            className={`font-bold text-ink leading-snug ${expanded ? "break-words" : "truncate"} ${
              muted ? "line-through opacity-60" : ""
            }`}
          >
            {item.title}
          </p>
          {item.priority > 0 && (
            <span className="text-[11px] shrink-0 tracking-tighter">
              {"❤️".repeat(Math.min(item.priority, 3))}
            </span>
          )}
        </div>

        <button
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-label={expanded ? "Contraer detalles" : "Ver detalles"}
          className={`shrink-0 -mr-1 w-8 h-8 rounded-full bg-appbg text-ink/60 text-xs font-bold flex items-center justify-center transition-transform ${
            expanded ? "rotate-180" : ""
          }`}
        >
          <Icon name="down" size={16} />
        </button>
      </div>

      {expanded && showImage && (
        <img
          src={item.image}
          alt=""
          onError={() => setImgFailed(true)}
          className="w-full max-h-60 object-cover rounded-2xl mt-3.5 animate-fadeIn"
        />
      )}

      {item.note && (
        <p className={`text-sm text-ink/65 mt-2.5 ${expanded ? "" : "line-clamp-2"}`}>
          {item.note}
        </p>
      )}

      {expanded && item.createdAt?.toDate && (
        <p className="text-xs text-ink/45 font-semibold mt-2 animate-fadeIn">
          Apuntado el {item.createdAt.toDate().toLocaleDateString("es-ES")}
        </p>
      )}

      {(item.price != null || item.url || item.category || occasion || audience || item.forUid || item.shared) && (
        <div className="flex flex-wrap items-center gap-2 mt-3">
          {audience && <span className={`${badge} bg-appbg text-ink/70`}>{audience}</span>}
          {item.forUid && (
            <span className={`${badge} bg-primary/15 text-ink`}>
              {forMe ? "💘 Ideal para que se lo regales tú" : `💘 Ideal si es de ${item.forName}`}
            </span>
          )}
          {item.shared && <span className={`${badge} bg-secondary/25 text-ink`}>👥 Entre varios</span>}
          {occasion && (
            <span className="bg-banana/50 text-ink text-xs font-extrabold rounded-full px-2.5 py-1">
              {occasion.emoji} {occasion.name}
            </span>
          )}
          {item.category && (
            <span
              title={item.category === "need" ? "Necesidad" : "Capricho"}
              className={`text-xs font-extrabold rounded-full px-2.5 py-1 ${
                item.category === "need" ? "bg-sky/60" : "bg-peach/60"
              }`}
            >
              {item.category === "need" ? "🧦" : "🦄"}
            </span>
          )}
          {item.price != null && (
            <span className="bg-banana/60 text-ink text-xs font-extrabold rounded-full px-3 py-1">
              {fmtPrice(item.price)} €
            </span>
          )}
          {item.url && (
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="bg-white ring-1 ring-ink/10 text-ink/70 hover:ring-secondary hover:text-ink text-xs font-bold rounded-full px-3 py-1 transition-colors max-w-[12rem] truncate"
            >
              🔗 {hostnameOf(item.url)}
            </a>
          )}
        </div>
      )}

      {reserved && (
        <p className="mt-3 text-sm font-bold text-ink/70">{names.length === 1 && iGive ? "Se lo regalas tú" : `Se lo ${names.length === 1 ? "regala" : iGive ? "regaláis" : "regalan"}: ${names.join(", ")}`}</p>
      )}

      {/* Acciones en su propia fila: así el texto dispone de todo el ancho */}
      <div className="flex items-center gap-2 mt-3 pt-3 border-t border-ink/5">
        {(mode === "mine" || mode === "idea") && !confirming && (
          <>
            {mode === "mine" && (
              <button
                onClick={onFulfill}
                title="¡Me lo han regalado!"
                aria-label="Marcar como recibido"
                className="w-11 h-11 rounded-full bg-appbg hover:bg-success/60 transition-colors"
              >
                🎉
              </button>
            )}
            {mode === "idea" && (
              <button
                onClick={onToggleDone}
                title={item.done ? "Marcar pendiente" : "¡Ya se la regalé!"}
                aria-label={item.done ? "Marcar pendiente" : "Marcar regalada"}
                className={`w-11 h-11 rounded-full transition-colors ${
                  item.done ? "bg-secondary text-white" : "bg-appbg hover:bg-success/60"
                }`}
              >
                ✓
              </button>
            )}
            <button
              onClick={onEdit}
              className="w-11 h-11 rounded-full bg-appbg hover:bg-banana/50 transition-colors"
              aria-label="Editar"
            >
              ✏️
            </button>
            {extra}
            <button
              onClick={() => setConfirming(true)}
              className="w-11 h-11 rounded-full bg-appbg hover:bg-peach/60 transition-colors ml-auto"
              aria-label="Eliminar"
            >
              🗑️
            </button>
          </>
        )}

        {(mode === "mine" || mode === "idea") && confirming && (
          <div className="flex items-center gap-2 w-full animate-fadeIn">
            <button
              onClick={onDelete}
              className="flex-1 bg-primary text-white text-sm font-extrabold rounded-bubble px-4 min-h-[44px] shadow-soft active:translate-y-1 active:shadow-none transition-all"
            >
              ¿Borrar de verdad?
            </button>
            <button
              onClick={() => setConfirming(false)}
              aria-label="Cancelar"
              className="w-11 h-11 shrink-0 rounded-full bg-appbg text-ink/50 flex items-center justify-center"
            >
              <Icon name="close" />
            </button>
          </div>
        )}

        {mode === "partner" && !reserved && (
          <>
            <button onClick={(e) => onReserve(e, false)}
              className="flex-1 bg-secondary text-white rounded-bubble px-3 min-h-[44px] font-extrabold text-sm shadow-soft active:translate-y-1 active:shadow-none transition-all">
              ¡Lo pillo!
            </button>
            <button onClick={(e) => onReserve(e, true)}
              className="flex-1 bg-appbg hover:bg-sky/40 text-ink/70 rounded-bubble px-3 min-h-[44px] font-extrabold text-sm transition-colors">
              👥 Entre varios
            </button>
          </>
        )}
        {mode === "partner" && reserved && iGive && (
          <button onClick={onRelease}
            className="w-full bg-white/80 text-ink/60 rounded-bubble px-4 min-h-[44px] font-extrabold text-sm">
            {names.length > 1 ? "Ya no participo" : "Soltar reserva"}
          </button>
        )}
        {mode === "partner" && reserved && !iGive && reservation.shared && (
          <button onClick={onJoin}
            className="w-full bg-secondary text-white rounded-bubble px-4 min-h-[44px] font-extrabold text-sm shadow-soft">
            Me apunto
          </button>
        )}
        {mode === "partner" && reserved && !iGive && !reservation.shared && (
          <p className="text-sm font-semibold text-ink/60">Ya tiene quien se lo regale.</p>
        )}
      </div>
    </div>
  );
}
