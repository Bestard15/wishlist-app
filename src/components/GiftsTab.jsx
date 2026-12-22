import { useEffect, useState } from "react";
import { deleteDoc, updateDoc } from "firebase/firestore";
import { deletePerson, mine, release, run, saveIdea, savePerson, updateGift } from "../data";
import { fmtPrice, hostnameOf } from "../ui";
import Avatar from "./Avatar";
import { AddButton, SkeletonCard } from "./MyWishlist";
import { Confirm } from "./PeopleTab";
import Sheet, { INPUT, LABEL, PRIMARY } from "./Sheet";
import WishCard from "./WishCard";
import WishModal from "./WishModal";

function PersonForm({ uid, person, ideas, contacts, onClose }) {
  const [f, setF] = useState({ name: person?.name || "", notes: person?.notes || "", linkedUid: person?.linkedUid || "" });
  const [busy, setBusy] = useState(false);
  const linkable = Object.values(contacts);
  return (
    <Sheet title={person ? person.name : "¿Para quién?"} onClose={onClose} onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      const ok = await run(() => savePerson(uid, person?.id, { ...f, name: f.name.trim() }), "Guardado");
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
          <label className={LABEL} htmlFor="pcuenta">Su cuenta</label>
          <select id="pcuenta" className={`${INPUT} mb-5`} value={f.linkedUid} onChange={(e) => setF({ ...f, linkedUid: e.target.value })}>
            <option value="">Sin vincular</option>
            {linkable.map((c) => <option key={c.uid} value={c.uid}>{c.name}</option>)}
          </select>
        </>
      )}
      <button className={PRIMARY} disabled={busy || !f.name.trim()}>Guardar</button>
      {person && (
        <div className="mt-3 flex">
          <Confirm sure={ideas.length ? `Borrar con sus ${ideas.length} ideas` : "Sí, borrar"}
            onConfirm={async () => (await run(() => deletePerson(uid, person.id, ideas), "Borrado")) && onClose()}>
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
        <label className="flex items-center gap-2 text-sm font-extrabold min-h-[44px]">
          <input type="checkbox" checked={!!gift.bought} className="w-5 h-5 accent-[#FF6B6B]"
            onChange={(e) => run(() => updateGift(uid, gift.id, { bought: e.target.checked }))} />
          Comprado
        </label>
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

export default function GiftsTab({ uid, people, ideas, gifts, contacts, friendWishes }) {
  const [modal, setModal] = useState(null); // {item?, personId?}
  const [form, setForm] = useState(null); // {person?}
  if (!people || !ideas || !gifts) return <div className="max-w-2xl mx-auto"><SkeletonCard /></div>;

  // Fichas mías + gente conectada que todavía no tiene ficha
  const linked = new Set(people.map((p) => p.linkedUid).filter(Boolean));
  const recipients = [
    ...people.map((p) => ({ ...p, card: p, avatar: contacts[p.linkedUid]?.avatar || p.emoji })),
    ...Object.values(contacts).filter((c) => !linked.has(c.uid)).map((c) => ({ id: c.uid, name: c.name, avatar: c.avatar, linkedUid: c.uid }))
  ].sort((a, b) => a.name.localeCompare(b.name, "es"));
  const known = new Set(recipients.map((r) => r.id));
  const knownUids = new Set(recipients.map((r) => r.linkedUid));
  const orphans = { ideas: ideas.filter((i) => !known.has(i.personId)), gifts: gifts.filter((g) => !knownUids.has(g.owner)) };
  if (orphans.ideas.length || orphans.gifts.length) recipients.push({ id: "", name: "Sin asignar", ...orphans });

  const giftState = (g) => {
    const list = friendWishes[g.owner];
    if (!list) return contacts[g.owner]?.iSee ? null : "hidden";
    const w = list.find((x) => x.id === g.id);
    return !w ? "hidden" : w.removedAt ? "removed" : w.fulfilledAt ? "fulfilled" : null;
  };
  const addIdea = (personId) => (recipients.some((r) => r.id) ? setModal({ personId }) : setForm({}));

  async function save(f) {
    const ok = await run(() => saveIdea(uid, modal.item?.id, f), "Idea guardada");
    if (ok) setModal(null);
    return ok;
  }

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center justify-between gap-3 mb-4">
        <p className="text-sm font-semibold text-ink/60">Lo que has pillado y tus ideas. Solo lo ves tú.</p>
        <button onClick={() => setForm({})} className="shrink-0 text-sm font-extrabold text-ink/70 bg-white/80 rounded-full px-4 min-h-[44px]">Añadir persona</button>
      </div>
      {recipients.length === 0 && (
        <div className="text-center py-12">
          <div className="text-6xl mb-4" aria-hidden>💡</div>
          <p className="font-extrabold text-xl mb-1">Ideas para tu gente</p>
          <p className="text-ink/60 max-w-xs mx-auto">Añade a tu padre, a tu madre o a quien quieras y apunta lo que se te vaya ocurriendo.</p>
        </div>
      )}
      <div className="flex flex-col gap-6">
        {recipients.map((r) => {
          const myGifts = r.gifts || gifts.filter((g) => g.owner === r.linkedUid);
          const myIdeas = (r.ideas || ideas.filter((i) => i.personId === r.id))
            .sort((a, b) => !!a.done - !!b.done || (b.createdAt?.toMillis?.() ?? Infinity) - (a.createdAt?.toMillis?.() ?? Infinity));
          const spend = [...myGifts, ...myIdeas.filter((i) => i.done)].reduce((s, x) => s + (x.price || 0), 0);
          return (
            <section key={r.id || "sin"} aria-label={r.name}>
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
              <div className="flex flex-col gap-3">
                {myGifts.map((g) => <Gift key={g.id} uid={uid} gift={g} state={giftState(g)} />)}
                {myIdeas.map((idea) => (
                  <WishCard key={idea.id} item={{ ...idea, category: null }} mode="idea"
                    onEdit={() => setModal({ item: idea })}
                    onDelete={() => run(() => deleteDoc(mine(uid, "ideas", idea.id)), "Idea eliminada 🗑️")}
                    onToggleDone={() => run(() => updateDoc(mine(uid, "ideas", idea.id), { done: !idea.done }), idea.done ? "Recuperada 💡" : "¡Regalada! 🥳")} />
                ))}
                {!myGifts.length && !myIdeas.length && <p className="text-sm font-semibold text-ink/50 px-1">Nada apuntado todavía.</p>}
              </div>
            </section>
          );
        })}
      </div>
      <AddButton label="Añadir idea" onClick={() => addIdea()} />
      {modal && (
        <WishModal kind="idea" initial={modal.item} personId={modal.personId} recipients={recipients.filter((r) => r.id)}
          onSave={save} onClose={() => setModal(null)} />
      )}
      {form && (
        <PersonForm uid={uid} person={form.person} contacts={contacts} onClose={() => setForm(null)}
          ideas={form.person ? ideas.filter((i) => i.personId === form.person.id) : []} />
      )}
    </div>
  );
}
