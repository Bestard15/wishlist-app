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

const plain = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
export const samePerson = (a, b) => !!plain(a) && plain(a) === plain(b);

// Para quién puedo apuntar ideas: mis fichas y la gente conectada que aún no tiene ficha
export function recipientsOf(people, contacts) {
  const linked = new Set(people.map((p) => p.linkedUid).filter(Boolean));
  const cards = new Set(people.map((p) => p.id));
  return [
    ...people.map((p) => ({ ...p, card: p, avatar: contacts[p.linkedUid]?.avatar || p.emoji })),
    ...Object.values(contacts)
      .filter((c) => !linked.has(c.uid) && !cards.has(c.uid))
      .map((c) => ({ id: c.uid, name: c.name, avatar: c.avatar, linkedUid: c.uid }))
  ].sort((a, b) => a.name.localeCompare(b.name, "es"));
}

// A quién se enseña una idea en un grupo. forUid: quien la recibe ("" si no está; undefined si falta aclararlo).
// Una ficha sin cuenta puede ser alguien del grupo con otro nombre: hay que preguntarlo, no suponerlo.
export function shareTargets(uid, group, recipient, chosen) {
  if (!group || !recipient) return { asked: false, forUid: undefined, viewers: [] };
  const isMember = (id) => group.members.some((m) => m.uid === id);
  const others = group.members.filter((m) => m.uid !== uid);
  const known = recipient.linkedUid;
  const asked = !known && others.length > 0;
  const forUid = known ? known : !others.length ? "" : chosen === "" || isMember(chosen) ? chosen : undefined;
  return { asked, forUid, viewers: forUid === undefined ? [] : group.members.filter((m) => m.uid !== forUid) };
}
