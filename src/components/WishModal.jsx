import { useEffect, useRef, useState } from "react";
import { seenBy, shareTargets } from "../audience";
import { normalizeUrl, WISH_EMOJIS } from "../ui";
import AudiencePicker from "./AudiencePicker";
import IdeaShare from "./IdeaShare";
import Sheet, { Chip, INPUT, LABEL, PRIMARY } from "./Sheet";
import Select from "./Select";

export default function WishModal({
  initial, onSave, onClose, kind = "wish", occasions = [], contacts = {}, groups = [], recipients = [], personId, uid
}) {
  // En el grupo de quien la recibe se comparte de entrada; se ve escrito y se cambia con un toque
  const shareFor = (id) => {
    const r = recipients.find((x) => x.id === id);
    const g = r?.linkedUid && groups.find((x) => x.members.some((m) => m.uid === r.linkedUid));
    return { shareGroup: g?.id || "", shareMember: undefined };
  };
  const firstFor = initial?.personId || personId || (kind === "idea" ? recipients[0]?.id : "") || "";
  const [form, setForm] = useState({
    title: initial?.title || "",
    url: initial?.url || "",
    note: initial?.note || "",
    price: initial?.price ?? "",
    emoji: initial?.emoji || "🎁",
    priority: initial?.priority ?? 2,
    category: initial?.category || "whim",
    occasion: initial?.occasion || null,
    image: initial?.image || "",
    everyone: initial?.everyone ?? true,
    visibleTo: initial?.visibleTo || [],
    groupId: kind === "idea" ? "" : initial?.groupId || "",
    forUid: initial?.forUid || "",
    forName: initial?.forName || "",
    shared: initial?.shared || false,
    personId: firstFor,
    ...(initial ? { shareGroup: initial.groupId && kind === "idea" ? initial.groupId : "", shareMember: undefined } : shareFor(firstFor))
  });
  const isIdea = kind === "idea" || !!form.personId;
  const recipient = recipients.find((r) => r.id === form.personId);
  const shareGroup = isIdea ? groups.find((g) => g.id === form.shareGroup) : null;
  const unclear = !!shareGroup && shareTargets(uid, shareGroup, recipient, form.shareMember).forUid === undefined;
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const [saving, setSaving] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [pickEmoji, setPickEmoji] = useState(false);
  const titleRef = useRef(null);
  const latest = useRef(form);
  latest.current = form;
  const job = useRef(null); // búsqueda de foto en marcha
  const previewed = useRef(normalizeUrl(initial?.url || ""));
  const [shopPrice, setShopPrice] = useState(null); // el que ha puesto la tienda; si se escribe otro, manda ese

  useEffect(() => {
    if (!initial) titleRef.current?.focus();
  }, []);

  // Busca foto, título y precio cada vez que cambia el enlace, no solo la primera vez
  async function fetchPreview() {
    const url = normalizeUrl(form.url);
    if (url === previewed.current) return;
    previewed.current = url;
    set({ image: "", ...(shopPrice !== null && Number(form.price) === shopPrice ? { price: "" } : {}) });
    setShopPrice(null);
    if (!url) return setPreviewLoading(false);
    setPreviewLoading(true);
    let data = {};
    try {
      const r = await fetch(`/api/preview?url=${encodeURIComponent(url)}`);
      if (r.ok) data = await r.json();
    } catch {
      // En local no existe /api; en producción, si la tienda bloquea, se queda el emoji
    }
    if (previewed.current !== url) return; // ya hay otro enlace
    const price = data.price > 0 && latest.current.price === "" ? data.price : null;
    setForm((f) => ({
      ...f, image: data.image || "", title: f.title.trim() ? f.title : data.title || "",
      price: price && f.price === "" ? price : f.price
    }));
    setShopPrice(price);
    setPreviewLoading(false);
  }

  const fromShop = shopPrice !== null && Number(form.price) === shopPrice;

  async function handleSubmit(e) {
    e.preventDefault();
    if (!latest.current.title.trim() || saving || unclear) return;
    setSaving(true);
    // Si la foto está a punto de llegar, se espera un poco para no guardarlo sin ella
    await Promise.race([job.current, new Promise((ok) => setTimeout(ok, 4000))]);
    await new Promise((ok) => setTimeout(ok));
    const form = latest.current;
    if (isIdea) {
      if (!(await onSave(form, true))) setSaving(false);
      return;
    }
    // Si ha cambiado el público, no dejar como «ideal» a quien ya no lo ve
    const giver = contacts[form.forUid];
    const stale = form.forUid && !(giver && seenBy(form, giver));
    const ok = await onSave(stale ? { ...form, forUid: "", forName: "" } : form);
    if (!ok) setSaving(false);
  }

  return (
    <Sheet
      title={isIdea ? (initial ? "Editar idea" : "Idea para regalar") : initial ? "Editar deseo" : "Nuevo deseo"}
      onClose={onClose}
      onSubmit={handleSubmit}
    >
      {(kind === "idea" || (!initial && recipients.length > 0)) && (
        <>
          <label className={LABEL} htmlFor="para">¿Para quién es?</label>
          <Select id="para" wrap="mb-4" className={`${INPUT} pr-11`} value={form.personId}
            onChange={(e) => set({ personId: e.target.value, ...shareFor(e.target.value) })}>
            {kind !== "idea" && <option value="">Para mí (mi lista)</option>}
            {recipients.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
        </>
      )}

      <label className={LABEL} htmlFor="titulo">¿Qué es?</label>
      <div className="flex gap-2 mb-4">
        <button type="button" onClick={() => setPickEmoji(!pickEmoji)} aria-label="Cambiar emoji" aria-expanded={pickEmoji}
          className="w-[52px] shrink-0 rounded-bubble bg-appbg text-2xl">
          {form.emoji}
        </button>
        <input id="titulo" ref={titleRef} className={INPUT} maxLength={200}
          placeholder="Ej.: auriculares, ese libro, unas Vans..."
          value={form.title} onChange={(e) => set({ title: e.target.value })} />
      </div>
      {pickEmoji && (
        <div className="flex flex-wrap gap-2 mb-4 animate-fadeIn">
          {WISH_EMOJIS.map((em) => (
            <button key={em} type="button" onClick={() => { set({ emoji: em }); setPickEmoji(false); }}
              className={`w-11 h-11 rounded-full text-lg ${form.emoji === em ? "bg-secondary/25 ring-2 ring-secondary" : "bg-appbg hover:bg-sky/40"}`}>
              {em}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-[1fr_7rem] gap-3 mb-3">
        <div>
          <label className={LABEL} htmlFor="enlace">Enlace</label>
          <input id="enlace" className={INPUT} maxLength={1900} inputMode="url" autoCapitalize="none"
            placeholder="Opcional" value={form.url}
            onChange={(e) => set({ url: e.target.value })} onBlur={() => { job.current = fetchPreview(); }} />
        </div>
        <div>
          <label className={LABEL} htmlFor="precio">Precio €</label>
          <input id="precio" type="number" inputMode="decimal" min="0" step="0.01" className={INPUT} placeholder="~"
            value={form.price} onChange={(e) => set({ price: e.target.value })} />
        </div>
      </div>

      {/* Altura fija: antes aparecía de golpe y movía el botón de guardar justo al pulsarlo */}
      <div className="flex items-center gap-3 mb-4 h-14 text-sm font-bold text-ink/55">
        {previewLoading ? (
          <>
            <div className="w-12 h-12 rounded-xl shimmer shrink-0" />
            <span>Buscando la foto y el precio...</span>
          </>
        ) : form.image ? (
          <>
            <img src={form.image} alt="" className="w-12 h-12 rounded-xl object-cover shrink-0"
              onError={() => set({ image: "" })} />
            <span className="flex-1">{fromShop ? "Foto y precio de la tienda. Revísalo por si cambia con la talla." : "Foto del enlace"}</span>
            <button type="button" onClick={() => set({ image: "" })}
              className="text-xs font-extrabold bg-appbg rounded-full px-4 min-h-[40px]">
              Quitar
            </button>
          </>
        ) : (
          <span className="font-semibold">{fromShop ? "Precio de la tienda. Revísalo por si cambia con la talla." : "Con un enlace, la foto y el precio se ponen solos si la tienda deja."}</span>
        )}
      </div>

      <label className={LABEL} htmlFor="nota">Nota</label>
      <input id="nota" className={`${INPUT} mb-4`} maxLength={500} placeholder="Talla, color, dónde lo viste..."
        value={form.note} onChange={(e) => set({ note: e.target.value })} />

      <p className={LABEL}>{isIdea ? "¿Cuánto le gustará?" : "¿Cuánta ilusión te hace?"}</p>
      <div className="flex gap-2 mb-4">
        {[1, 2, 3].map((n) => (
          <Chip key={n} active={form.priority === n} onClick={() => set({ priority: n })}>
            {"❤️".repeat(n)}
          </Chip>
        ))}
      </div>

      {isIdea && <IdeaShare uid={uid} form={form} set={set} groups={groups} recipient={recipient} />}

      {!isIdea && (
        <>
          <p className={LABEL}>¿Qué tipo de regalo es?</p>
          <div className="flex flex-wrap gap-2 mb-4">
            <Chip active={form.category === "need"} onClick={() => set({ category: "need" })}>🧦 Necesidad</Chip>
            <Chip active={form.category === "whim"} onClick={() => set({ category: "whim" })}>🦄 Capricho</Chip>
            <Chip active={form.shared} onClick={() => set({ shared: !form.shared })}>👥 Mejor entre varios</Chip>
          </div>

          <AudiencePicker form={form} set={set} contacts={contacts} groups={groups} />

          {occasions.length > 0 && (
            <>
              <p className={LABEL}>¿Para qué ocasión?</p>
              <div className="flex flex-wrap gap-2 mb-4">
                <Chip active={!form.occasion} onClick={() => set({ occasion: null })}>Cualquiera</Chip>
                {occasions.map((o) => (
                  <Chip key={o.id} active={form.occasion?.id === o.id}
                    onClick={() => set({ occasion: { id: o.id, name: o.name, emoji: o.emoji, date: o.date, yearly: !!o.yearly } })}>
                    {o.emoji} {o.name}
                  </Chip>
                ))}
              </div>
            </>
          )}
        </>
      )}

      <button type="submit" disabled={saving || unclear || !form.title.trim()} className={`${PRIMARY} mt-2`}>
        {saving ? "Guardando..." : initial ? "Guardar cambios" : isIdea ? "Guardar idea" : "Añadir a mi lista"}
      </button>
    </Sheet>
  );
}
