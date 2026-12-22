import { Chip, LABEL } from "./Sheet";
import { seenBy } from "../audience";

export default function AudiencePicker({ form, set, contacts, groups }) {
  const viewers = Object.values(contacts).filter((c) => c.seesMe);
  const toggle = (uid) =>
    set({
      visibleTo: form.visibleTo.includes(uid)
        ? form.visibleTo.filter((v) => v !== uid)
        : [...form.visibleTo, uid]
    });
  const nobody = !form.everyone && !form.visibleTo.length && !form.groupId;
  const canGive = viewers.filter((c) => seenBy(form, c));

  return (
    <>
      <p className={LABEL}>¿Quién lo ve?</p>
      <div className="flex flex-wrap gap-2 mb-2">
        <Chip active={form.everyone} onClick={() => set({ everyone: true, visibleTo: [], groupId: "" })}>
          🌍 Todos los que ven mi lista
        </Chip>
        <Chip active={!form.everyone} onClick={() => set({ everyone: false })}>
          🔒 Solo quien yo elija
        </Chip>
      </div>
      {!form.everyone && (
        <div className="flex flex-wrap gap-2 mb-2" data-testid="audience">
          {viewers.map((c) => (
            <Chip key={c.uid} active={form.visibleTo.includes(c.uid)} onClick={() => toggle(c.uid)}>
              {c.name}
            </Chip>
          ))}
          {groups.map((g) => (
            <Chip key={g.id} active={form.groupId === g.id}
              onClick={() => set({ groupId: form.groupId === g.id ? "" : g.id })}>
              {g.emoji} {g.name}
            </Chip>
          ))}
        </div>
      )}
      <p className="text-xs font-semibold text-ink/55 mb-4">
        {form.everyone
          ? "También lo verá quien añadas más adelante."
          : nobody
            ? viewers.length || groups.length
              ? "Sin elegir a nadie, solo lo ves tú."
              : "Todavía no hay nadie en tu lista: de momento solo lo ves tú."
            : "Los demás ni saben que existe."}
      </p>

      {canGive.length > 0 && (
        <>
          <p className={LABEL}>¿De quién te haría más ilusión?</p>
          <div className="flex flex-wrap gap-2 mb-4" data-testid="foruid">
            <Chip active={!form.forUid} onClick={() => set({ forUid: "", forName: "" })}>Me da igual</Chip>
            {canGive.map((c) => (
              <Chip key={c.uid} active={form.forUid === c.uid}
                onClick={() => set({ forUid: c.uid, forName: c.name })}>
                💘 {c.name}
              </Chip>
            ))}
          </div>
        </>
      )}
    </>
  );
}
