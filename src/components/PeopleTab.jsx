import { useEffect, useRef, useState } from "react";
import {
  askList, cancelAsk, createGroup, deleteGroup, follow, joinGroup, lookupCode, parseCode,
  removeMember, removeViewer, rotateCode, run, shareBack, unfollow
} from "../data";
import { toast } from "../ui";
import Avatar from "./Avatar";
import MyId, { askMessage, listMessage, ShareButtons } from "./MyId";
import PersonList from "./PersonList";
import Sheet, { INPUT, LABEL, PRIMARY, SOFT } from "./Sheet";
import Icon from "./Icon";

const GROUP_EMOJIS = ["👨‍👩‍👧‍👦", "🏡", "🎄", "🎾", "🎓", "💼", "🍻", "💛"];

export function CodeModal({ uid, profile, contacts, groups, initialCode = "", ask, onDone }) {
  const [raw, setRaw] = useState(initialCode);
  const [found, setFound] = useState(null);
  const [back, setBack] = useState(true);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState(false);
  const started = useRef(false);

  // Con el enlace de una persona su lista se añade sola. En un grupo se pregunta: enseña mi lista a todos.
  useEffect(() => {
    if (!initialCode || started.current) return;
    started.current = true;
    search();
  }, []);
  async function search(e) {
    e?.preventDefault();
    const code = parseCode(raw);
    if (!code) return toast("Un ID son 8 letras y números, como K7P4-X2QM");
    setBusy(true);
    const ok = await run(async () => {
      const f = await lookupCode(code);
      if (!f) toast("No encuentro ese ID. Puede que lo hayan cambiado 🔍");
      else if (f.uid === uid) { toast("Ese ID es el tuyo 😄"); if (initialCode) onDone(); }
      else if (f.type === "group" && groups.some((g) => g.id === f.gid)) { toast("Ya estás en ese grupo"); if (initialCode) onDone(); }
      else {
        setFound(f);
        if (initialCode && f.type !== "group") {
          await follow(uid, f, false);
          setAdded(true);
        }
      }
    });
    setBusy(false);
    return ok;
  }
  async function accept(e) {
    e.preventDefault();
    setBusy(true);
    const isGroup = found.type === "group";
    const ok = await run(
      () => (isGroup ? joinGroup(uid, profile, found) : follow(uid, found, back)),
      isGroup ? `Ya estás en ${found.name}` : `Ya ves la lista de ${found.name}`
    );
    setBusy(false);
    if (ok) onDone(found.uid);
  }
  async function showMine(e) {
    e.preventDefault();
    setBusy(true);
    const ok = alreadySeesMe || (await run(() => shareBack(uid, found.uid), `${found.name} ya ve tu lista`));
    setBusy(false);
    if (ok) onDone(found.uid);
  }
  const alreadySeesMe = found?.uid && contacts[found.uid]?.seesMe && !contacts[found.uid]?.viaMe;

  if (added)
    return (
      <Sheet title={!ask ? `Ya tienes la lista de ${found.name}` : alreadySeesMe ? `${found.name} ya ve tu lista` : `${found.name} quiere ver tu lista`} onClose={() => onDone(found.uid)} onSubmit={showMine}>
        <p className="text-[15px] leading-relaxed text-ink/75 mb-5">
          {ask && !alreadySeesMe
            ? "Verá los deseos que enseñas a todos. Los que tengas solo para algunas personas, no."
            : <>La encontrarás siempre en Personas. {!alreadySeesMe && `¿Quieres que ${found.name} vea también la tuya?`}</>}
        </p>
        <button className={PRIMARY} disabled={busy}>{alreadySeesMe ? "Ver su lista" : busy ? "Un momento..." : "Sí, que la vea"}</button>
        {!alreadySeesMe && (
          <button type="button" className="mt-2 w-full text-sm font-bold text-ink/60 min-h-[44px]" onClick={() => onDone(found.uid)}>Ahora no</button>
        )}
      </Sheet>
    );
  return (
    <Sheet title={found ? "¿Es quien buscas?" : "Añadir con un ID"} onClose={() => onDone()} onSubmit={found ? accept : search}>
      {!found ? (
        <>
          <label className={LABEL} htmlFor="codigo">ID de una persona o de un grupo</label>
          <input id="codigo" autoFocus autoCapitalize="characters" autoComplete="off"
            className={`${INPUT} mb-5 text-center tracking-widest text-xl uppercase`}
            placeholder="K7P4-X2QM" value={raw} onChange={(e) => setRaw(e.target.value)} />
          <button className={PRIMARY} disabled={busy || !raw.trim()}>{busy ? "Buscando..." : "Buscar"}</button>
        </>
      ) : (
        <>
          <p className="text-center text-2xl font-extrabold mb-3">{found.emoji} {found.name}</p>
          {found.type === "group" ? (
            <p className="text-sm font-semibold text-ink/65 mb-5">
              Al entrar, los miembros del grupo veréis unos la lista general de los otros. Lo que tengas
              solo para algunas personas seguirá siendo solo para ellas.
            </p>
          ) : alreadySeesMe ? null : (
            <label className="flex items-center gap-3 bg-appbg rounded-bubble p-4 mb-5 text-sm font-bold">
              <input type="checkbox" checked={back} onChange={(e) => setBack(e.target.checked)} className="w-5 h-5 accent-[#FF6B6B]" />
              Que {found.name} también vea la mía
            </label>
          )}
          <button className={PRIMARY} disabled={busy}>
            {busy ? "Un momento..." : found.type === "group" ? "Entrar en el grupo" : "Añadir"}
          </button>
        </>
      )}
    </Sheet>
  );
}

function NewGroup({ uid, profile, onDone }) {
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState(GROUP_EMOJIS[0]);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet title="Nuevo grupo" onClose={() => onDone()} onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      let id;
      const ok = await run(async () => { id = await createGroup(uid, profile, name.trim(), emoji); }, "Grupo creado");
      setBusy(false);
      if (ok) onDone(id);
    }}>
      <p className="text-sm font-semibold text-ink/60 mb-4">
        En un grupo todos veis la lista general de todos. También podrás apuntar deseos solo para el grupo.
      </p>
      <label className={LABEL} htmlFor="grupo">Nombre</label>
      <input id="grupo" autoFocus maxLength={40} className={`${INPUT} mb-4`} placeholder="Ej.: Familia"
        value={name} onChange={(e) => setName(e.target.value)} />
      <div className="flex flex-wrap gap-2 mb-5">
        {GROUP_EMOJIS.map((em) => (
          <button key={em} type="button" onClick={() => setEmoji(em)} aria-pressed={emoji === em}
            className={`w-11 h-11 rounded-full text-lg ${emoji === em ? "bg-secondary/25 ring-2 ring-secondary" : "bg-appbg"}`}>{em}</button>
        ))}
      </div>
      <button className={PRIMARY} disabled={busy || !name.trim()}>Crear grupo</button>
    </Sheet>
  );
}

// Botón que pide confirmación en el propio sitio
export function Confirm({ children, sure, onConfirm, className = SOFT }) {
  const [asking, setAsking] = useState(false);
  return asking ? (
    <span className="flex gap-2 w-full">
      <button type="button" onClick={onConfirm} className="flex-1 bg-primary text-white text-sm font-extrabold rounded-bubble px-3 min-h-[44px]">{sure}</button>
      <button type="button" onClick={() => setAsking(false)} className={SOFT}>No</button>
    </span>
  ) : (
    <button type="button" onClick={() => setAsking(true)} className={className}>{children}</button>
  );
}

function GroupSheet({ uid, group, sharedIdeas, onOpen, onClose }) {
  const isOwner = group.owner === uid;
  return (
    <Sheet title={`${group.emoji} ${group.name}`} onClose={onClose}>
      <MyId code={group.code} label="ID del grupo" message={`Únete a «${group.name}» en Wishy. Abre el enlace y crea tu usuario:`}
        help="Quien tenga este enlace puede entrar. Pásalo solo a quien deba estar." />
      <p className="text-sm font-semibold text-ink/65 mt-4">
        Cada uno ve las listas de los demás, pero nadie sabe qué le van a regalar. Para apuntar una idea para alguien
        del grupo, pulsa + y elige a esa persona: no la verá.
      </p>
      <div className="flex flex-col gap-2 my-5">
        {group.members.map((m) => (
          <div key={m.uid} className="flex flex-wrap items-center gap-3 bg-appbg/70 rounded-bubble px-4 py-2.5">
            <Avatar name={m.name} avatar={m.avatar} size="sm" />
            <span className="flex-1 font-bold truncate">{m.name}{m.uid === uid && " (tú)"}</span>
            {m.uid !== uid && (
              <button onClick={() => onOpen(m.uid)} className="bg-white text-ink/70 text-sm font-extrabold rounded-full px-4 min-h-[44px]">Ver lista</button>
            )}
            {isOwner && m.uid !== uid && (
              <Confirm sure={`Sacar a ${m.name}`} className="w-11 h-11 rounded-full bg-white text-ink/50 flex items-center justify-center"
                onConfirm={() => run(() => removeMember(group, m.uid, false), "Fuera del grupo. He cambiado el ID.")}>
                <Icon name="close" size={16} /><span className="sr-only">Sacar a {m.name}</span>
              </Confirm>
            )}
          </div>
        ))}
      </div>
      {isOwner ? (
        <Confirm sure="Sí, borrar el grupo" onConfirm={async () => (await run(() => deleteGroup(uid, group), "Grupo borrado")) && onClose()}>
          Borrar grupo
        </Confirm>
      ) : (
        <Confirm sure="Sí, salir" onConfirm={async () => (await run(() => removeMember(group, uid, true, sharedIdeas), "Has salido del grupo")) && onClose()}>
          Salir del grupo
        </Confirm>
      )}
    </Sheet>
  );
}

function PersonSheet({ uid, profile, contact, asked, wishes, onClose }) {
  const done = async (work, msg) => (await run(work, msg)) && onClose();
  return (
    <Sheet title={contact.name} onClose={onClose}>
      <div className="flex flex-col gap-3 text-sm font-semibold text-ink/70">
        <p>{contact.iSee ? "Ves su lista" : "No ves su lista"}{contact.viaThem && ` por el grupo ${contact.viaThem}`}.</p>
        <p>{contact.seesMe ? "Ve la tuya" : "No ve la tuya"}{contact.viaMe && ` por el grupo ${contact.viaMe}`}.</p>
        {contact.seesMe && !contact.iSee && (
          <div className="bg-banana/40 rounded-bubble p-4">
            <p className="mb-3">
              {asked ? "Se la has pedido: le saldrá al abrir Wishy. Si quieres, avísale también con un mensaje." : "Pídele que te enseñe la suya. Le saldrá al abrir Wishy, sin mandarle nada."}
            </p>
            {asked
              ? <ShareButtons code={profile.code} message={askMessage} ask />
              : <button className="w-full bg-primary text-white text-sm font-extrabold rounded-bubble min-h-[48px]"
                  onClick={() => run(() => askList(uid, contact.uid), `Petición enviada a ${contact.name}`)}>Pedir su lista</button>}
            {asked && (
              <button className="w-full mt-2 text-sm font-bold text-ink/60 min-h-[44px]"
                onClick={() => done(() => cancelAsk(uid, contact.uid), "Petición retirada")}>Retirar la petición</button>
            )}
          </div>
        )}
        {!contact.seesMe && contact.iSee && (
          <button className={SOFT} onClick={() => done(() => shareBack(uid, contact.uid), `${contact.name} ya ve tu lista`)}>
            Que también vea la mía
          </button>
        )}
        {contact.seesMe && !contact.viaMe && (
          <Confirm sure="Sí, quitar"
            onConfirm={() => done(() => removeViewer(uid, profile, contact.uid, wishes || []), "Ya no ve tu lista. Tu ID ha cambiado.")}>
            Que deje de ver mi lista
          </Confirm>
        )}
        {contact.iSee && !contact.viaThem && (
          <Confirm sure="Sí, dejar" onConfirm={() => done(() => unfollow(uid, contact.uid), "Hecho")}>Dejar de ver la suya</Confirm>
        )}
        {(contact.viaMe || contact.viaThem) && (
          <p className="text-xs">Lo que viene de un grupo se quita saliendo del grupo.</p>
        )}
      </div>
    </Sheet>
  );
}

export default function PeopleTab({ uid, profile, contacts, asked, groups, friendWishes, news, onSeen, myWishes, sharedIdeas, open, setOpen }) {
  const [sheet, setSheet] = useState(null); // code | newGroup | {group} | {person}
  const people = Object.values(contacts).sort((a, b) => a.name.localeCompare(b.name, "es"));
  const contact = open && contacts[open];
  const goTo = (id) => { setSheet(null); setOpen(id); onSeen(id); window.scrollTo(0, 0); };

  if (contact?.iSee)
    return <PersonList uid={uid} myName={profile.name} contact={contact} items={friendWishes[contact.uid]} onBack={() => setOpen(null)} />;

  const group = sheet?.group && groups.find((g) => g.id === sheet.group);
  const person = sheet?.person && contacts[sheet.person];
  return (
    <div className="max-w-2xl mx-auto flex flex-col gap-6">
      <section className="bg-white/80 backdrop-blur rounded-blob shadow-card p-5">
        <MyId code={profile.code} label="Tu ID" message={listMessage}
          help="Quien abra tu enlace crea su usuario y tu lista le sale sola. También puede poner tu ID." />
        <div className="flex gap-2 mt-3">
          <button className={`${SOFT} flex-1`} onClick={() => setSheet({ code: true })}>Tengo un ID</button>
          <Confirm sure="Sí, cambiarlo" onConfirm={() => run(() => rotateCode(uid, profile), "ID nuevo. El anterior ya no sirve.")}>
            Cambiar el mío
          </Confirm>
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between mb-2 px-1">
          <h2 className="font-extrabold text-lg">Personas</h2>
        </div>
        {people.length === 0 && (
          <p className="bg-white/70 rounded-bubble p-5 text-sm font-semibold text-ink/60">
            Aquí verás a quien abra tu enlace y las listas que te pasen. Con los tres puntos quitas a quien quieras.
          </p>
        )}
        <div className="flex flex-col gap-2">
          {people.map((c) => {
            const count = friendWishes[c.uid]?.filter((w) => !w.fulfilledAt && !w.removedAt).length;
            return (
              <div key={c.uid} className="flex items-center gap-2 bg-white/90 rounded-bubble shadow-card p-3">
                <button disabled={!c.iSee} onClick={() => goTo(c.uid)} className="flex items-center gap-3 flex-1 min-w-0 text-left min-h-[48px]">
                  <Avatar name={c.name} avatar={c.avatar} />
                  <span className="min-w-0">
                    <span className="block font-extrabold truncate">{c.name}</span>
                    <span className="block text-xs font-semibold text-ink/55">
                      {!c.iSee ? "Ve tu lista" : `${count ?? "…"} ${count === 1 ? "deseo" : "deseos"} · ${c.seesMe ? "ve la tuya" : "no ve la tuya"}`}
                    </span>
                  </span>
                  {news[c.uid] > 0 && (
                    <span className="ml-auto bg-primary text-white text-xs font-extrabold rounded-full px-2.5 py-1">{news[c.uid]} {news[c.uid] === 1 ? "nuevo" : "nuevos"}</span>
                  )}
                </button>
                {!c.iSee && (
                  <button
                    onClick={() => asked.includes(c.uid) ? setSheet({ person: c.uid }) : run(() => askList(uid, c.uid), `Pedida: a ${c.name} le saldrá al abrir Wishy`)}
                    className={`shrink-0 text-ink text-[13px] font-extrabold rounded-full px-3.5 min-h-[44px] transition-colors ${asked.includes(c.uid) ? "bg-secondary/15" : "bg-banana/60 hover:bg-banana/80"}`}>
                    {asked.includes(c.uid) ? "Ya pedida" : "Pedir la suya"}
                  </button>
                )}
                <button aria-label={`Opciones de ${c.name}`} onClick={() => setSheet({ person: c.uid })}
                  className="w-11 h-11 shrink-0 rounded-full bg-appbg flex items-center justify-center text-ink/60"><Icon name="more" /></button>
              </div>
            );
          })}
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between mb-2 px-1">
          <h2 className="font-extrabold text-lg">Grupos</h2>
          <button onClick={() => setSheet({ newGroup: true })} className="text-sm font-extrabold text-ink/70 bg-white/80 rounded-full px-4 min-h-[44px]">Crear grupo</button>
        </div>
        {groups.length === 0 && (
          <p className="bg-white/70 rounded-bubble p-5 text-sm font-semibold text-ink/60">
            Para la familia o los amigos: un solo enlace y cada uno ve las listas de los demás.
          </p>
        )}
        <div className="flex flex-col gap-2">
          {groups.map((g) => (
            <button key={g.id} onClick={() => setSheet({ group: g.id })}
              className="flex items-center gap-3 bg-white/90 rounded-bubble shadow-card p-4 text-left">
              <span className="text-2xl" aria-hidden>{g.emoji}</span>
              <span className="min-w-0">
                <span className="block font-extrabold truncate">{g.name}</span>
                <span className="block text-xs font-semibold text-ink/55 truncate">{g.members.map((m) => (m.uid === uid ? "tú" : m.name)).join(", ")}</span>
              </span>
            </button>
          ))}
        </div>
      </section>

      {sheet?.code && <CodeModal uid={uid} profile={profile} contacts={contacts} groups={groups} onDone={() => setSheet(null)} />}
      {sheet?.newGroup && <NewGroup uid={uid} profile={profile} onDone={(id) => setSheet(id ? { group: id } : null)} />}
      {group && <GroupSheet uid={uid} group={group} sharedIdeas={sharedIdeas} onOpen={goTo} onClose={() => setSheet(null)} />}
      {person && <PersonSheet uid={uid} profile={profile} contact={person} asked={asked.includes(person.uid)} wishes={myWishes} onClose={() => setSheet(null)} />}
    </div>
  );
}
