import { useState } from "react";
import { createPortal } from "react-dom";
import { audienceLabel, seenBy } from "../audience";
import { run, saveWish, setFulfilled, setRemoved } from "../data";
import { fmtPrice } from "../ui";
import ListControls, { matchesPrice, sortItems } from "./ListControls";
import VisibilityModal from "./VisibilityModal";
import WishCard from "./WishCard";
import WishModal from "./WishModal";
import Icon from "./Icon";
import Select from "./Select";

export function SkeletonCard() {
  return (
    <div className="rounded-blob shadow-card p-5 bg-white">
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-2xl shimmer" />
        <div className="flex-1 pt-1">
          <div className="h-4 w-2/3 rounded-full shimmer mb-2.5" />
          <div className="h-3 w-1/3 rounded-full shimmer" />
        </div>
      </div>
    </div>
  );
}

export function AddButton({ label, onClick }) {
  return createPortal(
    <button onClick={onClick} aria-label={label}
      className="fixed bottom-24 right-5 sm:bottom-10 sm:right-10 z-40 w-14 h-14 rounded-full bg-primary text-white shadow-[0_16px_40px_rgba(255,107,107,0.4)] hover:scale-110 active:scale-90 transition-transform flex items-center justify-center animate-popIn">
      <Icon name="plus" size={26} />
    </button>,
    document.body
  );
}

export default function MyWishlist({ uid, items, occasions, contacts, groups, onImport, recipients, onSaveIdea, onShare }) {
  const [modal, setModal] = useState(null); // null | { item? }
  const [reviewing, setReviewing] = useState(false);
  const [filter, setFilter] = useState("all");
  const [price, setPrice] = useState("any");
  const [sort, setSort] = useState("recent");
  const [as, setAs] = useState("");

  async function save(form, isIdea) {
    if (isIdea) {
      const saved = await onSaveIdea(null, form);
      if (saved) setModal(null);
      return saved;
    }
    const ok = await run(
      () => saveWish(uid, modal.item?.id, form),
      modal.item ? "Deseo actualizado 💫" : "¡Deseo apuntado! ✨"
    );
    if (ok) setModal(null);
    return ok;
  }

  if (items === null)
    return (
      <div className="max-w-2xl mx-auto flex flex-col gap-3">
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );

  const active = items.filter((i) => !i.fulfilledAt && !i.removedAt);
  const people = Object.values(contacts).filter((c) => c.seesMe);
  const lens = contacts[as];
  const visible = sortItems(
    active.filter(
      (i) => (filter === "all" || i.category === filter) && matchesPrice(i, price) && (!lens || seenBy(i, lens))
    ),
    sort
  );
  const total = visible.reduce((sum, i) => sum + (i.price || 0), 0);

  return (
    <div className="max-w-2xl mx-auto">
      {active.length === 0 ? (
        <div className="text-center py-14 animate-popIn">
          <div className="text-6xl mb-4" aria-hidden>🎈</div>
          <p className="font-extrabold text-xl mb-1">Tu lista está vacía</p>
          <p className="text-ink/60 mb-6 max-w-xs mx-auto">Apunta esa cosa que llevas tiempo mirando.</p>
          <button onClick={() => setModal({})}
            className="bg-primary text-white font-extrabold rounded-bubble px-6 py-3 shadow-soft active:translate-y-1 active:shadow-none transition-all">
            Añadir un deseo
          </button>
          {onImport && (
            <button onClick={onImport} className="block mx-auto mt-4 min-h-[44px] text-sm font-extrabold text-ink/60 underline underline-offset-4">
              Traer mi lista de la app anterior
            </button>
          )}
        </div>
      ) : (
        <>
          <ListControls filter={filter} onFilter={setFilter} price={price} onPrice={setPrice} sort={sort} onSort={setSort} />
          <div className="flex flex-wrap items-center justify-center gap-2 mb-4">
            <button onClick={() => setReviewing(true)}
              className="bg-white/80 text-ink/70 text-[13px] font-extrabold rounded-full px-4 min-h-[40px]">
              🔒 Quién ve qué
            </button>
            {people.length > 0 && (
              <Select wrap="max-w-[12rem]" aria-label="Ver mi lista como otra persona" value={as} onChange={(e) => setAs(e.target.value)}
                className="bg-white/80 text-ink/70 text-[13px] font-extrabold rounded-full pl-4 pr-10 min-h-[40px]">
                <option value="">👀 Verla como...</option>
                {people.map((c) => <option key={c.uid} value={c.uid}>{c.name}</option>)}
              </Select>
            )}
          </div>
          {people.length === 0 && (
            <div className="bg-banana/40 rounded-bubble p-4 mb-4 flex flex-wrap items-center gap-3">
              <p className="flex-1 min-w-[10rem] text-sm font-extrabold">Todavía no ve tu lista nadie.</p>
              <button onClick={onShare} className="bg-white text-ink/70 text-sm font-extrabold rounded-bubble px-4 min-h-[44px]">Enviarla</button>
            </div>
          )}
          <p className="text-center text-xs font-bold text-ink/55 mb-4" data-testid="count">
            {lens && `${lens.name} ve `}
            {visible.length} {visible.length === 1 ? "deseo" : "deseos"}
            {total > 0 && <> · ~{fmtPrice(total)} €</>}
          </p>
          {visible.length === 0 && (
            <p className="text-center text-ink/55 font-semibold py-10">Nada por aquí con este filtro.</p>
          )}
          <div className="flex flex-col gap-3">
            {visible.map((item, i) => (
              <WishCard key={item.id} item={item} mode="mine"
                audience={audienceLabel(item, contacts, groups)}
                style={{ animationDelay: `${Math.min(i, 8) * 45}ms` }}
                onEdit={() => setModal({ item })}
                onDelete={() => run(() => setRemoved(uid, item.id, true), "Deseo eliminado 🗑️")}
                onFulfill={() => run(() => setFulfilled(uid, item.id, true), "¡Al salón de la fama! 🏆")}
              />
            ))}
          </div>
          <AddButton label="Añadir deseo" onClick={() => setModal({})} />
        </>
      )}
      {modal && (
        <WishModal uid={uid} recipients={recipients} initial={modal.item} occasions={occasions} contacts={contacts} groups={groups}
          onSave={save} onClose={() => setModal(null)} />
      )}
      {reviewing && (
        <VisibilityModal uid={uid} wishes={active} contacts={contacts} groups={groups} onClose={() => setReviewing(false)} />
      )}
    </div>
  );
}
