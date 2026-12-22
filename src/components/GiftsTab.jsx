import { Fragment, useEffect, useState } from "react";
import { serverTimestamp, updateDoc } from "firebase/firestore";
import { samePerson } from "../audience";
import { deleteIdea, deletePerson, linkPerson, mine, release, run, takeIdea, updateGift } from "../data";
import { useDocData } from "../hooks";
import { giftLine, ideaLine, totals } from "../summary";
import { fmtPrice, hostnameOf } from "../ui";
import Avatar from "./Avatar";
import { Bought, BoughtBox, GroupIdea, MyShare } from "./GroupIdeas";
import GiftSummary from "./GiftSummary";
import { AddButton, SkeletonCard } from "./MyWishlist";
import { Confirm } from "./PeopleTab";
import Sheet, { INPUT, LABEL, PRIMARY } from "./Sheet";
import WishCard from "./WishCard";
import WishModal from "./WishModal";
import Select from "./Select";

function PersonForm({ uid, person, allIdeas, shared, contacts, onClose }) {
  const [f, setF] = useState({ name: person?.name || "", notes: person?.notes || "", linkedUid: person?.linkedUid || "" });
  const [busy, setBusy] = useState(false);
  const linkable = Object.values(contacts);
  const ideas = person ? allIdeas.filter((i) => i.personId === person.id) : [];
  return (
    <Sheet title={person ? person.name : "¿Para quién?"} onClose={onClose} onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      const ok = await run(() => linkPerson(uid, person?.id, { ...f, name: f.name.trim() }, allIdeas, shared), "Guardado");
      setBusy(false);
      if (ok) onClose();
    }}>
      <p className="text-sm font-semibold text-ink/60 mb-4">No hace falta que tenga cuenta. Esto solo lo ves tú.</p>
      <label className={LABEL} htmlFor="pn">Nombre</label>
      <input id="pn" autoFocus={!person} maxLength={40} className={`${INPUT} mb-4`} placeholder="Papá, mamá, Marta..."
        value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <label className={LABEL} htmlFor="pnotas">Tallas, gustos, lo que ya tiene</label>
      <textarea id="pnotas" rows={3} maxLength={1000} className={`${INPUT} mb-4`} placeholder="Muy cafetero"
        value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
      {linkable.length > 0 && (
        <>
          <label className={LABEL} htmlFor="pcuenta">Su usuario en Wishy</label>
          <Select id="pcuenta" wrap="mb-5" className={`${INPUT} pr-11`} value={f.linkedUid} onChange={(e) => setF({ ...f, linkedUid: e.target.value })}>
            <option value="">Sin vincular</option>
            {linkable.map((c) => <option key={c.uid} value={c.uid}>{c.name}</option>)}
          </Select>
        </>
      )}
      <button className={PRIMARY} disabled={busy || !f.name.trim()}>Guardar</button>
      {person && (
        <div className="mt-3 flex">
          <Confirm sure={ideas.length ? `Borrar con sus ${ideas.length} ideas` : "Sí, borrar"}
            onConfirm={async () => (await run(() => deletePerson(uid, person.id, ideas, shared), "Borrado")) && onClose()}>
            Borrar esta ficha
          </Confirm>
        </div>
      )}
    </Sheet>
  );
}

function Gift({ uid, gift, state }) {
  const [note, setNote] = useState(gift.note || "");
  useEffect(() => setNote(gift.note || ""), [gift.note]);
  const warning = {
    removed: "Lo ha quitado de su lista. Pregunta con disimulo antes de comprarlo.",
    hidden: "Ya no ves este deseo en su lista.",
    fulfilled: "Ya consta como recibido 🎉"
  }[state];
  return (
    <div className="bg-success/40 rounded-bubble p-4" data-testid="gift">
      <div className="flex items-center gap-3">
        <span className="text-2xl" aria-hidden>{gift.emoji}</span>
        <div className="min-w-0 flex-1">
          <p className="font-extrabold truncate">{gift.title}</p>
          <p className="text-xs font-semibold text-ink/60 truncate">
            {gift.price != null && `${fmtPrice(gift.price)} € `}
            {gift.url && <a className="underline" href={gift.url} target="_blank" rel="noreferrer">{hostnameOf(gift.url)}</a>}
          </p>
        </div>
        <BoughtBox checked={!!gift.bought} onChange={(yes) => updateGift(uid, gift.id, { bought: yes })} />
      </div>
      {warning && <p className="text-sm font-bold mt-2">⚠️ {warning}</p>}
      <div className="flex gap-2 mt-3">
        <input aria-label="Nota privada" className="flex-1 min-w-0 rounded-bubble bg-white px-3 min-h-[44px] text-base font-semibold"
          placeholder="Nota: dónde lo he escondido..." maxLength={300} value={note} onChange={(e) => setNote(e.target.value)}
          onBlur={() => note !== (gift.note || "") && run(() => updateGift(uid, gift.id, { note }), "Nota guardada")} />
        <button onClick={() => run(() => release(uid, gift.owner, gift.id), "Fuera de tu lista de regalos")}
          className="bg-white/80 text-ink/60 text-sm font-extrabold rounded-bubble px-4 min-h-[44px]">Soltar</button>
      </div>
    </div>
  );
}

export default function GiftsTab({
  uid, myName, people, recipients: base, ideas, gifts, contacts, friendWishes, groups, shared, onSaveIdea
}) {
  const [modal, setModal] = useState(null); // {item?, personId?}
  const [form, setForm] = useState(null); // {person?}
  const bought = useDocData(() => mine(uid, "private", "bought"), [uid]) || {};
  if (!people || !ideas || !gifts) return <div className="max-w-2xl mx-auto"><SkeletonCard /></div>;

  const recipients = [...base];
  const known = new Set(recipients.map((r) => r.id));
  const knownUids = new Set(recipients.map((r) => r.linkedUid));
  const orphans = { ideas: ideas.filter((i) => !known.has(i.personId)), gifts: gifts.filter((g) => !knownUids.has(g.owner)) };
  if (orphans.ideas.length || orphans.gifts.length) recipients.push({ id: "", name: "Sin asignar", ...orphans });

  // Ideas de otras personas del grupo, debajo de quien las recibe
  const theirs = Object.values(shared).filter((s) => s.by !== uid);
  const belongs = (s, r) => (s.forUid ? r.linkedUid === s.forUid : !r.linkedUid && samePerson(r.name, s.forName));
  for (const s of theirs)
    if (!recipients.some((r) => belongs(s, r))) recipients.push({ id: "", key: `g-${s.id}`, name: s.forName, linkedUid: s.forUid, ideas: [], gifts: [] });
  const giftsOf = (r) => r.gifts || gifts.filter((g) => g.owner === r.linkedUid);
  const ideasOf = (r) => r.ideas || ideas.filter((i) => i.personId === r.id);
  const now = Date.now();
  const linesOf = (r) => [
    ...giftsOf(r).map((g) => giftLine(g, friendWishes[g.owner]?.find((w) => w.id === g.id), now)),
    ...ideasOf(r).map((i) => ideaLine(i, shared[i.id]?.taken, uid, bought, now)),
    ...theirs.filter((s) => belongs(s, r)).map((s) => ideaLine(s, s.taken, uid, bought, now))
  ].filter(Boolean);
  const twin = (r) => r.card && !r.linkedUid && base.find((x) => !x.card && samePerson(x.name, r.name));
  const linkCard = (r, other) =>
    run(() => linkPerson(uid, r.id, { linkedUid: other }, ideas, shared), "Hecho: no verá sus regalos 🤫");

  const giftState = (g) => {
    const list = friendWishes[g.owner];
    if (!list) return contacts[g.owner]?.iSee ? null : "hidden";
    const w = list.find((x) => x.id === g.id);
    return !w ? "hidden" : w.removedAt ? "removed" : w.fulfilledAt ? "fulfilled" : null;
  };
  const addIdea = (personId) => (recipients.some((r) => r.id) ? setModal({ personId }) : setForm({}));

  async function save(f) {
    const ok = await onSaveIdea(modal.item, f);
    if (ok) setModal(null);
    return ok;
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center justify-between gap-3 mb-4">
        <p className="text-sm font-semibold text-ink/60">Lo que vas a regalar. Quien lo recibe no lo ve.</p>
        <button onClick={() => setForm({})} className="shrink-0 text-sm font-extrabold text-ink/70 bg-white/80 rounded-full px-4 min-h-[44px]">Añadir persona</button>
      </div>
      {recipients.length === 0 && (
        <div className="text-center py-12">
          <div className="text-6xl mb-4" aria-hidden>💡</div>
          <p className="font-extrabold text-xl mb-1">Ideas para tu gente</p>
          <p className="text-ink/60 max-w-xs mx-auto">Añade a tu padre, a tu madre o a quien quieras y apunta lo que se te vaya ocurriendo.</p>
        </div>
      )}
      {recipients.length > 0 && <GiftSummary rows={recipients.map((r) => ({ name: r.name, lines: linesOf(r), loose: !r.id && !r.key }))} />}
      <div className="flex flex-col gap-6">
        {recipients.map((r) => {
          const myGifts = giftsOf(r);
          const myIdeas = [...ideasOf(r)]
            .sort((a, b) => !!a.done - !!b.done || (b.createdAt?.toMillis?.() ?? Infinity) - (a.createdAt?.toMillis?.() ?? Infinity));
          const { spent, toBuy } = totals(linesOf(r));
          const spend = spent + toBuy;
          return (
            <section key={r.id || r.key || "sin"} aria-label={r.name}>
              <div className="flex items-center gap-3 mb-2">
                <Avatar name={r.name} avatar={r.avatar} />
                <button className="flex-1 min-w-0 text-left min-h-[44px]" disabled={!r.id}
                  onClick={() => setForm({ person: r.card || { id: r.id, name: r.name, linkedUid: r.linkedUid } })}>
                  <span className="block font-extrabold text-lg leading-tight truncate">{r.name}</span>
                  {(r.notes || spend > 0) && (
                    <span className="block text-xs font-semibold text-ink/55 truncate">{[spend > 0 && `~${fmtPrice(spend)} €`, r.notes].filter(Boolean).join(" · ")}</span>
                  )}
                </button>
                {r.id && <button onClick={() => addIdea(r.id)} className="text-sm font-extrabold text-ink/70 bg-white/80 rounded-full px-4 min-h-[44px]">＋ Idea</button>}
              </div>
              {twin(r) && (
                <div className="bg-banana/40 rounded-bubble p-4 mb-3">
                  <p className="text-sm font-bold mb-2">Hay alguien en Wishy que también se llama {r.name}. ¿Es la misma persona?</p>
                  <button onClick={() => linkCard(r, twin(r).id)} className="bg-white text-ink/70 text-sm font-extrabold rounded-bubble px-4 min-h-[44px]">Sí, unir las dos</button>
                </div>
              )}
              <div className="flex flex-col gap-3">
                {myGifts.map((g) => <Gift key={g.id} uid={uid} gift={g} state={giftState(g)} />)}
                {myIdeas.map((idea) => {
                  const mirror = shared[idea.id];
                  const group = mirror && groups.find((g) => g.id === mirror.groupId);
                  return (<Fragment key={idea.id}>
                  <WishCard item={{ ...idea, category: null }} mode="idea"
                    extra={!idea.done && <Bought uid={uid} id={idea.id} bought={bought}
                      onBuy={() => mirror && !(uid in (mirror.taken || {})) && takeIdea(uid, myName, mirror, true)} />}
                    onEdit={() => setModal({ item: idea })}
                    onDelete={() => run(() => deleteIdea(uid, idea, shared), "Idea eliminada 🗑️")}
                    onToggleDone={() => run(() => updateDoc(mine(uid, "ideas", idea.id), { done: !idea.done, doneAt: idea.done ? null : serverTimestamp() }), idea.done ? "Recuperada 💡" : "¡Regalada! 🥳")} />
                  {group && !idea.done && (
                    <MyShare uid={uid} myName={myName} shared={mirror} group={group} onIsRecipient={(other) => linkCard(r, other)} />
                  )}
                  </Fragment>);
                })}
                {theirs.filter((s) => belongs(s, r)).map((s) => (
                  <GroupIdea key={s.id} uid={uid} myName={myName} idea={s} group={groups.find((g) => g.id === s.groupId)} bought={bought} />
                ))}
                {!myGifts.length && !myIdeas.length && !theirs.some((s) => belongs(s, r)) && <p className="text-sm font-semibold text-ink/50 px-1">Nada apuntado todavía.</p>}
              </div>
            </section>
          );
        })}
      </div>
      <AddButton label="Añadir idea" onClick={() => addIdea()} />
      {modal && (
        <WishModal kind="idea" uid={uid} groups={groups} initial={modal.item} personId={modal.personId} recipients={recipients.filter((r) => r.id)}
          onSave={save} onClose={() => setModal(null)} />
      )}
      {form && (
        <PersonForm uid={uid} shared={shared} person={form.person} contacts={contacts} onClose={() => setForm(null)} allIdeas={ideas} />
      )}
    </div>
  );
}
