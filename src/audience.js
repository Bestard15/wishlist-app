// Quién ve un deseo, en palabras y como comprobación (la de verdad la hacen las reglas)
export function audienceLabel(w, contacts, groups) {
  if (w.everyone) return "🌍 Todos";
  const names = (w.visibleTo || []).map((id) => contacts[id]?.name).filter(Boolean);
  const g = w.groupId && groups.find((x) => x.id === w.groupId);
  if (g) names.push(`${g.emoji} ${g.name}`);
  return names.length ? `🔒 Solo ${names.join(", ")}` : "🙈 Solo tú";
}
export function seenBy(w, contact) {
  return (
    (contact.seesMe && (w.everyone || w.visibleTo?.includes(contact.uid))) ||
    (!!w.groupId && contact.groupIds.includes(w.groupId))
  );
}
