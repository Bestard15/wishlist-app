import { run, setAudience } from "../data";
import Sheet from "./Sheet";
import Select from "./Select";

// Repaso rápido: todos los deseos con su público en una sola pantalla
export default function VisibilityModal({ uid, wishes, contacts, groups, onClose }) {
  const viewers = Object.values(contacts).filter((c) => c.seesMe);
  const valueOf = (w) => {
    if (w.everyone) return "todos";
    const people = w.visibleTo || [];
    if (!people.length && !w.groupId) return "yo";
    if (people.length === 1 && !w.groupId) return `p:${people[0]}`;
    if (!people.length) return `g:${w.groupId}`;
    return "varios";
  };
  const change = (w, v) =>
    run(() =>
      setAudience(uid, w.id, {
        ...(v === "todos" && { everyone: true }),
        ...(v.startsWith("p:") && { visibleTo: [v.slice(2)] }),
        ...(v.startsWith("g:") && { groupId: v.slice(2) }),
        ...(v === "yo" && { forUid: "", forName: "" })
      })
    );
  return (
    <Sheet title="Quién ve qué" onClose={onClose}>
      <p className="text-sm font-semibold text-ink/60 mb-4">
        Repásalo antes de dar tu ID a alguien nuevo. Los cambios se guardan al momento.
      </p>
      <div className="flex flex-col gap-2">
        {wishes.map((w) => (
          <label key={w.id} className="flex items-center gap-3 bg-appbg/70 rounded-bubble pl-4 pr-2.5 py-2.5">
            <span className="w-7 shrink-0 text-xl text-center" aria-hidden>{w.emoji}</span>
            <span className="flex-1 min-w-0 font-bold leading-snug line-clamp-2">{w.title}</span>
            <Select
              wrap="w-[8.75rem] shrink-0"
              className="bg-white rounded-full pl-4 pr-10 min-h-[44px] text-sm font-extrabold text-ink"
              value={valueOf(w)}
              onChange={(e) => change(w, e.target.value)}
            >
              <option value="todos">🌍 Todos</option>
              {viewers.map((c) => <option key={c.uid} value={`p:${c.uid}`}>🔒 {c.name}</option>)}
              {groups.map((g) => <option key={g.id} value={`g:${g.id}`}>{g.emoji} {g.name}</option>)}
              <option value="yo">🙈 Solo yo</option>
              {valueOf(w) === "varios" && <option value="varios" disabled>🔒 Varios</option>}
            </Select>
          </label>
        ))}
      </div>
    </Sheet>
  );
}
