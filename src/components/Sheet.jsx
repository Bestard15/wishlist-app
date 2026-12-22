import { useEffect } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon";

export const LABEL = "block text-xs font-bold uppercase tracking-wide text-ink/55 mb-1.5";
export const INPUT =
  "w-full rounded-bubble bg-appbg border-2 border-transparent px-4 py-3 text-base font-semibold focus:outline-none focus:border-secondary focus:bg-white transition-colors";
export const PRIMARY =
  "w-full bg-primary text-white font-extrabold text-lg rounded-bubble py-3.5 shadow-soft active:translate-y-1 active:shadow-none transition-all disabled:opacity-40 disabled:cursor-not-allowed";
export const SOFT =
  "bg-appbg hover:bg-sky/40 text-ink/70 text-sm font-extrabold rounded-bubble px-4 min-h-[44px] transition-colors disabled:opacity-40";

export function Backdrop() {
  return (
    <div className="fixed inset-0 -z-10 overflow-hidden pointer-events-none">
      <div className="absolute -top-24 -left-24 w-96 h-96 rounded-full bg-peach/60 blur-3xl animate-floatSlow" />
      <div className="absolute top-1/3 -right-32 w-[28rem] h-[28rem] rounded-full bg-sky/60 blur-3xl animate-floatSlower" />
      <div className="absolute -bottom-32 left-1/4 w-96 h-96 rounded-full bg-banana/40 blur-3xl animate-floatSlow" />
    </div>
  );
}

export function Chip({ active, onClick, children, disabled }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={`rounded-full px-3.5 min-h-[40px] text-[13px] font-extrabold transition-all disabled:opacity-40 ${
        active ? "bg-secondary/25 ring-2 ring-secondary text-ink" : "bg-appbg text-ink/60 hover:bg-sky/40"
      }`}
    >
      {children}
    </button>
  );
}

// Hoja modal. Portal: un ancestro con transform rompería position:fixed.
export default function Sheet({ title, onClose, children, onSubmit }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const Box = onSubmit ? "form" : "div";
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-ink/40 backdrop-blur-sm animate-fadeIn font-rounded text-ink"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <Box
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onSubmit={onSubmit}
        className="w-full sm:max-w-md bg-white rounded-t-blob sm:rounded-blob shadow-float p-6 sm:p-8 animate-slideUp sm:animate-popIn max-h-[92dvh] overflow-y-auto"
      >
        <div aria-hidden className="sm:hidden mx-auto -mt-1 mb-4 h-1.5 w-12 rounded-full bg-ink/15" />
        <div className="flex items-center justify-between gap-3 mb-5">
          <h2 className="font-extrabold text-xl text-ink min-w-0 break-words">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-11 h-11 shrink-0 rounded-full bg-appbg text-ink/50 flex items-center justify-center hover:bg-ink/10 transition-colors"
          >
            <Icon name="close" />
          </button>
        </div>
        {children}
      </Box>
    </div>,
    document.body
  );
}
