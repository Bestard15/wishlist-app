import { samePerson, shareTargets } from "../audience";
import { Chip, LABEL } from "./Sheet";

export const list = (names) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;

// Quién ve una idea para otra persona. Quien la recibe nunca está entre los que la ven.
export default function IdeaShare({ uid, form, set, groups, recipient }) {
  if (!recipient) return null;
  if (!groups.length)
    return (
      <p className="text-xs font-semibold text-ink/55 mb-4">
        🙈 Solo la ves tú. Si creas un grupo en Personas, podréis ver las ideas entre varios.
      </p>
    );
  const group = groups.find((g) => g.id === form.shareGroup);
  const others = group?.members.filter((m) => m.uid !== uid) || [];
  const { asked, forUid, viewers } = shareTargets(uid, group, recipient, form.shareMember);
  const names = viewers.filter((m) => m.uid !== uid).map((m) => m.name);
  const pick = (g) =>
    set({ shareGroup: g?.id || "", shareMember: g?.members.find((m) => m.uid !== uid && samePerson(m.name, recipient.name))?.uid });

  return (
    <div data-testid="ideashare">
      <p className={LABEL}>¿Quién ve esta idea?</p>
      <div className="flex flex-wrap gap-2 mb-2">
        <Chip active={!group} onClick={() => pick(null)}>🙈 Solo yo</Chip>
        {groups.map((g) => (
          <Chip key={g.id} active={group?.id === g.id} onClick={() => pick(g)}>{g.emoji} {g.name}</Chip>
        ))}
      </div>
      {asked && (
        <div className="bg-banana/40 rounded-bubble p-4 mb-2" data-testid="whois">
          <p className="text-sm font-extrabold mb-2">¿Quién es {recipient.name} en este grupo?</p>
          <div className="flex flex-wrap gap-2">
            {others.map((m) => (
              <Chip key={m.uid} active={form.shareMember === m.uid} onClick={() => set({ shareMember: m.uid })}>{m.name}</Chip>
            ))}
            <Chip active={form.shareMember === ""} onClick={() => set({ shareMember: "" })}>No está</Chip>
          </div>
        </div>
      )}
      <p className="text-xs font-semibold text-ink/60 mb-4" role="status">
        {!group
          ? "Nadie más la ve."
          : forUid === undefined
            ? `Dime quién es ${recipient.name}, para que no vea su propio regalo.`
            : !names.length
              ? "De momento no hay nadie más en el grupo que pueda verla."
              : `La ${names.length > 1 ? "verán" : "verá"} ${list(names)}.${forUid ? ` ${recipient.name} no, ni sabrá que existe.` : ""}`}
      </p>
    </div>
  );
}
