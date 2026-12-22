import { useEffect, useState } from "react";
import { run, setBought, showIdeaTo, takeIdea } from "../data";
import { fmtPrice, hostnameOf } from "../ui";
import { list } from "./IdeaShare";

// «Lo compro yo»: lo ven todos los que ven la idea, nunca quien la recibe
export function Takers({ uid, myName, idea }) {
  const taken = idea.taken || {};
  const mine = uid in taken;
  const names = Object.entries(taken).map(([id, n]) => (id === uid ? "tú" : n));
  return (
    <div className="flex items-center gap-2 mt-3">
      <p className="flex-1 text-sm font-bold text-ink/70">{names.length ? `Lo ${names.length > 1 ? "compráis" : "compra"}${mine && names.length === 1 ? "s" : ""}: ${list(names)}` : ""}</p>
      <button onClick={() => run(() => takeIdea(uid, myName, idea, !mine), mine ? "Vale, ya no lo compras" : "Apuntado: lo compras tú 🤫")}
        className={`text-sm font-extrabold rounded-bubble px-4 min-h-[44px] ${mine || names.length ? "bg-appbg text-ink/70" : "bg-secondary text-white"}`}>
        {mine ? "Ya no" : names.length ? "Me apunto" : "Lo compro yo"}
      </button>
    </div>
  );
}

// Se marca al tocarla, sin esperar al servidor; si falla, vuelve a como estaba
export function BoughtBox({ checked, onChange }) {
  const [on, setOn] = useState(checked);
  useEffect(() => setOn(checked), [checked]);
  return (
    <label className="flex items-center gap-2 text-sm font-extrabold min-h-[44px]">
      <input type="checkbox" checked={on} className="w-5 h-5 accent-[#FF6B6B]"
        onChange={async (e) => {
          const yes = e.target.checked;
          setOn(yes);
          if (!(await run(() => onChange(yes)))) setOn(!yes);
        }} />
      Comprado
    </label>
  );
}
export const Bought = ({ uid, id, bought, onBuy }) => (
  <BoughtBox checked={!!bought[id]} onChange={async (yes) => {
    await setBought(uid, id, yes);
    if (yes) await onBuy?.();
  }} />
);

// Idea que ha apuntado otra persona del grupo
export function GroupIdea({ uid, myName, idea, group, bought }) {
  const [broken, setBroken] = useState(false);
  return (
    <article className="bg-white/90 rounded-blob shadow-card p-4 sm:p-5" data-testid="groupidea">
      <div className="flex items-center gap-3.5">
        {idea.image && !broken
          ? <img src={idea.image} alt="" onError={() => setBroken(true)} className="w-14 h-14 shrink-0 rounded-2xl object-cover" />
          : <span className="w-12 h-12 shrink-0 rounded-2xl bg-appbg flex items-center justify-center text-2xl" aria-hidden>{idea.emoji}</span>}
        <div className="min-w-0">
          <p className="font-bold leading-snug break-words">{idea.title}</p>
          <p className="text-xs font-semibold text-ink/55">Idea de {idea.byName} · {group?.emoji} {group?.name}</p>
        </div>
      </div>
      {idea.note && <p className="text-sm text-ink/65 mt-2.5 break-words">{idea.note}</p>}
      {(idea.price != null || idea.url) && (
        <div className="flex flex-wrap gap-2 mt-3 text-xs font-extrabold">
          {idea.price != null && <span className="bg-banana/60 rounded-full px-3 py-1">{fmtPrice(idea.price)} €</span>}
          {idea.url && <a href={idea.url} target="_blank" rel="noreferrer" className="bg-white ring-1 ring-ink/10 text-ink/70 rounded-full px-3 py-1">🔗 {hostnameOf(idea.url)}</a>}
        </div>
      )}
      <Takers uid={uid} myName={myName} idea={idea} />
      {uid in (idea.taken || {}) && <Bought uid={uid} id={idea.id} bought={bought} />}
    </article>
  );
}

// Debajo de una idea mía ya compartida: quién la ve, quién la compra y quién ha entrado después
export function MyShare({ uid, myName, shared, group, onIsRecipient }) {
  const names = group.members.filter((m) => m.uid !== uid && shared.visibleTo.includes(m.uid)).map((m) => m.name);
  const late = group.members.filter((m) => !shared.visibleTo.includes(m.uid) && m.uid !== shared.forUid);
  return (
    <div className="bg-white/70 rounded-bubble px-4 py-3 -mt-1" data-testid="myshare">
      <p className="text-xs font-extrabold text-ink/60">
        {group.emoji} {names.length ? `La ${names.length > 1 ? "ven" : "ve"} también ${list(names)}` : `Compartida en ${group.name}; aún no hay nadie más que la vea`}
      </p>
      {late.map((m) => (
        <div key={m.uid} className="mt-2">
          <p className="text-sm font-bold">{m.name} ha entrado después y no la ve.{!shared.forUid && ` ¿Es para ${m.name}?`}</p>
          <div className="flex gap-2 mt-1.5">
            {!shared.forUid && (
              <button className="flex-1 bg-white text-ink/70 text-sm font-extrabold rounded-bubble min-h-[44px]" onClick={() => onIsRecipient(m.uid)}>Sí, que no la vea</button>
            )}
            <button className="flex-1 bg-white text-ink/70 text-sm font-extrabold rounded-bubble min-h-[44px]"
              onClick={() => run(() => showIdeaTo(shared, m.uid), `${m.name} ya la ve`)}>{shared.forUid ? "Enseñársela" : "No, enseñársela"}</button>
          </div>
        </div>
      ))}
      <Takers uid={uid} myName={myName} idea={shared} />
    </div>
  );
}
