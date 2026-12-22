import { useCallback, useState } from "react";
import { doc } from "firebase/firestore";
import { db } from "../firebase";
import { joinReservation, mine, release, reserve, run } from "../data";
import { useDocData } from "../hooks";
import { burstHearts, fmtPrice } from "../ui";
import Avatar from "./Avatar";
import ListControls, { matchesPrice, sortItems } from "./ListControls";
import { SkeletonCard } from "./MyWishlist";
import WishCard from "./WishCard";
import Icon from "./Icon";

function FriendWish({ uid, myName, owner, item, style }) {
  const res = useDocData(() => mine(owner, "reservations", item.id), [owner, item.id]);
  return (
    <WishCard item={item} mode="partner" me={uid} reservation={res} style={style}
      onReserve={async (e, shared) => {
        const { clientX, clientY } = e;
        const ok = await run(
          () => reserve(uid, myName, owner, item, shared),
          shared ? "Apuntado. Avisa a los demás para que se sumen 👥" : "¡Regalo pillado! 🤫"
        );
        if (ok) burstHearts(clientX, clientY);
      }}
      onJoin={() => run(() => joinReservation(uid, myName, owner, item), "Te has apuntado 👥")}
      onRelease={() => run(() => release(uid, owner, item.id), "Reserva soltada 👌")}
    />
  );
}

export default function PersonList({ uid, myName, contact, items, onBack }) {
  const [filter, setFilter] = useState("all");
  const [price, setPrice] = useState("any");
  const [sort, setSort] = useState("hearts");
  const [showInfo, setShowInfo] = useState(false);
  const sizes = useDocData(useCallback(() => doc(db, "sizes", contact.uid), [contact.uid]), [contact.uid]);

  const active = items?.filter((i) => !i.fulfilledAt && !i.removedAt);
  const sorted = active
    ? sortItems(
        active.filter((i) => (filter === "all" || i.category === filter) && matchesPrice(i, price)),
        sort
      )
    : [];
  // Lo que me ha recomendado a mí va siempre arriba
  const visible = [...sorted.filter((i) => i.forUid === uid), ...sorted.filter((i) => i.forUid !== uid)];
  const total = visible.reduce((s, i) => s + (i.price || 0), 0);
  const info = [
    ["👕 Ropa", sizes?.ropa], ["👟 Calzado", sizes?.calzado], ["💍 Anillo", sizes?.anillo],
    ["🎨 Le gusta", sizes?.gustos], ["🚫 No le regales", sizes?.vetado]
  ].filter(([, v]) => v?.trim());

  return (
    <div className="max-w-2xl mx-auto">
      <div className="flex items-center gap-3 mb-4">
        <button onClick={onBack} aria-label="Volver" className="w-11 h-11 rounded-full bg-white/80 flex items-center justify-center text-ink/60"><Icon name="back" /></button>
        <Avatar name={contact.name} avatar={contact.avatar} />
        <h2 className="font-extrabold text-xl truncate">La lista de {contact.name}</h2>
      </div>

      {!active && <SkeletonCard />}
      {active?.length === 0 && (
        <p className="text-center py-14 font-semibold text-ink/60">{contact.name} aún no ha apuntado nada que puedas ver.</p>
      )}

      {info.length > 0 && (
        <div className="mb-4">
          <button onClick={() => setShowInfo(!showInfo)} aria-expanded={showInfo}
            className="w-full bg-white/80 backdrop-blur rounded-bubble shadow-card px-5 min-h-[48px] font-extrabold text-sm text-ink/70 text-left flex justify-between items-center">
            <span>📏 Tallas y gustos</span>
            <Icon name="down" size={16} className={`transition-transform ${showInfo ? "rotate-180" : ""}`} />
          </button>
          {showInfo && (
            <div className="bg-white/80 rounded-bubble shadow-card px-5 py-4 mt-2 flex flex-col gap-2 text-sm">
              {info.map(([label, value]) => (
                <p key={label}><span className="font-extrabold text-ink/60">{label}:</span> <span className="font-semibold">{value}</span></p>
              ))}
            </div>
          )}
        </div>
      )}

      {active?.length > 0 && (
        <>
          <ListControls filter={filter} onFilter={setFilter} price={price} onPrice={setPrice} sort={sort} onSort={setSort} />
          <p className="text-center text-xs font-bold text-ink/55 mb-4" data-testid="count">
            {visible.length} {visible.length === 1 ? "deseo" : "deseos"}{total > 0 && <> · ~{fmtPrice(total)} €</>}
          </p>
          {visible.length === 0 && <p className="text-center text-ink/55 font-semibold py-10">Nada por aquí con este filtro.</p>}
          <div className="flex flex-col gap-4">
            {visible.map((item, i) => (
              <FriendWish key={item.id} uid={uid} myName={myName} owner={contact.uid} item={item}
                style={{ animationDelay: `${Math.min(i, 8) * 45}ms` }} />
            ))}
          </div>
          <p className="text-center text-xs text-ink/55 mt-6 px-6">
            {contact.name} no puede saber qué está pillado. El resto de quienes ven este deseo sí, para no repetir.
          </p>
        </>
      )}
    </div>
  );
}
