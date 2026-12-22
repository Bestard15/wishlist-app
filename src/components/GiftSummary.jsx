import { summarize } from "../summary";
import { fmtPrice } from "../ui";
import { list } from "./IdeaShare";

const GROUPS = [
  ["buy", "🛒", "Falta comprar"], ["idea", "💡", "Solo hay ideas"], ["none", "🫥", "Sin nada todavía"],
  ["bought", "✅", "Ya comprado"], ["other", "🤝", "Se encarga otra persona"]
];

export default function GiftSummary({ rows }) {
  const s = summarize(rows);
  const notes = [
    s.unpriced > 0 && `${s.unpriced} sin precio, no ${s.unpriced === 1 ? "suma" : "suman"}`,
    s.shared && "lo que va entre varios cuenta entero"
  ].filter(Boolean).join("; ");
  return (
    <div data-testid="summary" className="bg-white/90 rounded-blob shadow-card p-5 mb-6">
      <div className="grid grid-cols-2 gap-3">
        {[["Comprado", s.spent], ["Por comprar", s.toBuy]].map(([label, n]) => (
          <div key={label}>
            <p className="text-xs font-extrabold text-ink/60">{label}</p>
            <p className="text-2xl font-extrabold leading-tight">{fmtPrice(n)} €</p>
          </div>
        ))}
      </div>
      {notes && <p className="text-xs font-semibold text-ink/60 mt-1">{notes[0].toUpperCase() + notes.slice(1)}.</p>}
      <dl className="mt-3 pt-3 border-t border-ink/10 flex flex-col gap-2 text-sm">
        {GROUPS.filter(([k]) => s.groups[k].length).map(([k, icon, label]) => (
          <div key={k} className="flex gap-2.5">
            <span aria-hidden>{icon}</span>
            <dt className="font-semibold text-ink/60 shrink-0">{label}</dt>
            <dd className="font-extrabold min-w-0 break-words">{list(s.groups[k])}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
