import { useState } from "react";
import { signOut } from "firebase/auth";
import { myUser } from "../account";
import { auth } from "../firebase";
import { run, saveProfile } from "../data";
import { toast } from "../ui";
import Avatar from "./Avatar";
import Sheet, { PRIMARY, SOFT } from "./Sheet";
import Icon from "./Icon";

const AVATAR_EMOJIS = ["🦊", "🐻", "🐰", "🐱", "🐶", "🦁", "🐼", "🐨", "🦄", "🐸", "🐯", "🐹"];

async function fileToAvatar(file) {
  if (!file.type.startsWith("image/")) throw new Error("formato");
  if (file.size > 10 * 1024 * 1024) throw new Error("tamaño");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const size = 128;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const crop = Math.min(img.width, img.height);
    ctx.drawImage(img, (img.width - crop) / 2, (img.height - crop) / 2, crop, crop, 0, 0, size, size);
    return canvas.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const INFO_FIELDS = [
  ["ropa", "👕 Talla de ropa", "M"],
  ["calzado", "👟 Calzado", "42"],
  ["anillo", "💍 Anillo", "12"],
  ["gustos", "🎨 Colores y estilos favoritos", "Azul marino, nada de logos gigantes"],
  ["vetado", "🚫 No me regaléis", "Calcetines de oficina"]
];

function ProfileEditor({ profile, onChange }) {
  const [showInfo, setShowInfo] = useState(false);
  async function handleFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await fileToAvatar(file);
      onChange({ ...profile, avatar: dataUrl });
    } catch {
      toast("No pude usar esa imagen 😅");
    }
  }

  return (
    <div className="rounded-bubble bg-appbg/70 p-4">
      <div className="flex items-center gap-4 mb-3">
        <Avatar name={profile.name} avatar={profile.avatar} size="lg" />
        <div className="flex-1 min-w-0">
          <label htmlFor="apodo" className="block text-xs font-bold uppercase tracking-wide text-ink/55 mb-1.5">
            Nombre o apodo
          </label>
          <input
            className="w-full rounded-bubble bg-white border-2 border-transparent px-4 py-2.5 font-semibold focus:outline-none focus:border-secondary transition-colors"
            id="apodo"
            value={profile.name}
            onChange={(e) => onChange({ ...profile, name: e.target.value })}
            placeholder="Nombre"
            maxLength={40}
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-3">
        {AVATAR_EMOJIS.map((em) => (
          <button
            key={em}
            type="button"
            onClick={() => onChange({ ...profile, avatar: em })}
            className={`w-11 h-11 rounded-full text-lg transition-all ${
              profile.avatar === em
                ? "bg-secondary/25 ring-2 ring-secondary scale-110"
                : "bg-white hover:bg-sky/40"
            }`}
          >
            {em}
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        <label className="flex-1 text-center cursor-pointer bg-white hover:bg-sky/30 text-ink/70 text-sm font-bold rounded-bubble py-2.5 transition-colors">
          📷 Subir foto
          <input type="file" accept="image/*" className="hidden" onChange={handleFile} />
        </label>
        {profile.avatar && (
          <button
            type="button"
            onClick={() => onChange({ ...profile, avatar: "" })}
            className="px-4 bg-white hover:bg-peach/40 text-ink/50 text-sm font-bold rounded-bubble transition-colors"
          >
            Quitar
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={() => setShowInfo(!showInfo)}
        className="mt-3 w-full bg-white hover:bg-sky/30 text-ink/70 text-sm font-bold rounded-bubble py-2.5 transition-colors flex justify-center items-center gap-1.5"
      >
        📏 Tallas y gustos
        <Icon name="down" size={16} className={`transition-transform ${showInfo ? "rotate-180" : ""}`} />
      </button>
      {showInfo && (
        <div className="mt-3 flex flex-col gap-2.5 animate-fadeIn">
          {INFO_FIELDS.map(([key, label, placeholder]) => (
            <div key={key}>
              <label htmlFor={`info-${key}`} className="block text-xs font-bold text-ink/55 mb-1">{label}</label>
              <input
                className="w-full rounded-bubble bg-white border-2 border-transparent px-4 py-2.5 text-base font-semibold focus:outline-none focus:border-secondary transition-colors"
                id={`info-${key}`}
                placeholder={placeholder}
                maxLength={300}
                value={profile.info[key] || ""}
                onChange={(e) =>
                  onChange({ ...profile, info: { ...profile.info, [key]: e.target.value } })
                }
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ProfileModal({ uid, profile, sizes, groups, onImport, onPin, onClose }) {
  const [form, setForm] = useState({ name: profile.name, avatar: profile.avatar || "", info: sizes || {} });
  const [saving, setSaving] = useState(false);
  async function save(e) {
    e.preventDefault();
    if (!form.name.trim() || saving) return;
    setSaving(true);
    const info = Object.fromEntries(INFO_FIELDS.map(([k]) => [k, (form.info[k] || "").trim()]));
    const ok = await run(
      () => saveProfile(uid, profile, { name: form.name.trim(), avatar: form.avatar, sizes: info }, groups),
      "Perfil guardado 💫"
    );
    if (ok) onClose();
    else setSaving(false);
  }
  return (
    <Sheet title="Tu perfil" onClose={onClose} onSubmit={save}>
      <ProfileEditor profile={form} onChange={setForm} />
      <button type="submit" disabled={saving || !form.name.trim()} className={`${PRIMARY} mt-5`}>
        {saving ? "Guardando..." : "Guardar perfil"}
      </button>
      <div className="flex flex-col gap-2 mt-4">
        {onImport && (
          <button type="button" className={SOFT} onClick={onImport}>Traer mi lista de la app anterior</button>
        )}
        <button type="button" className={SOFT} onClick={onPin}>Cambiar mi PIN</button>
        <button type="button" className={SOFT} onClick={() => signOut(auth)}>Cambiar de usuario o cerrar sesión</button>
        <p className="text-center text-xs font-semibold text-ink/50">Entras con el usuario «{myUser()}».</p>
      </div>
    </Sheet>
  );
}
