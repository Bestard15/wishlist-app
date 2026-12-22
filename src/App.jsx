import { useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { collection, doc, query, setDoc, where } from "firebase/firestore";
import { clearNewName, takeNewName } from "./account";
import { auth, db } from "./firebase";
import {
  autoImport, createProfile, declineAsk, finishLegacy, legacyStatus, linkGroupMembers, linkPerson, mine, parseCode,
  purgeRemoved, run, saveIdea, shareBack, syncMyName
} from "./data";
import { recipientsOf, shareTargets } from "./audience";
import { useConfirmedList, useDocData, useFriendWishes, useGroupIdeas, useGroups, useList, useProfiles } from "./hooks";
import { isDark, toggleTheme } from "./theme";
import { nearestOccasion } from "./ui";
import AuthScreen from "./components/AuthScreen";
import Avatar from "./components/Avatar";
import GiftsTab from "./components/GiftsTab";
import Help, { Intro } from "./components/Help";
import HistoryModal from "./components/HistoryModal";
import MigrateModal from "./components/MigrateModal";
import MyWishlist from "./components/MyWishlist";
import OccasionsModal from "./components/OccasionsModal";
import PeopleTab, { CodeModal } from "./components/PeopleTab";
import PinModal from "./components/PinModal";
import ProfileModal from "./components/ProfileModal";
import { Backdrop, INPUT, LABEL, PRIMARY } from "./components/Sheet";
import Toasts from "./components/Toasts";

// Enlace compartido (?id=...): se guarda por si antes hay que crear la cuenta
const invited = parseCode(location.search);
if (invited) {
  sessionStorage.setItem("invite", invited);
  sessionStorage.setItem("ask", /[?&]ver=1/.test(location.search) ? "1" : "");
  history.replaceState(null, "", location.pathname);
}
const takeInvite = () => sessionStorage.getItem("invite");
const isAsk = () => !!takeInvite() && !!sessionStorage.getItem("ask");

export default function App() {
  const [user, setUser] = useState(undefined);
  // Firebase guarda la sesión en el dispositivo; se pide además al navegador que no la borre por falta de uso
  useEffect(() => onAuthStateChanged(auth, (u) => {
    setUser(u);
    if (u) navigator.storage?.persist?.().catch(() => {});
  }), []);
  return (
    <>
      <Toasts />
      {user === undefined ? <Splash /> : user ? <Session key={user.uid} uid={user.uid} /> : <AuthScreen invited={takeInvite()} ask={isAsk()} />}
    </>
  );
}

function Splash() {
  return (
    <div className="min-h-dvh flex items-center justify-center">
      <Backdrop />
      <div className="text-6xl animate-beat" role="img" aria-label="Cargando">🎁</div>
    </div>
  );
}

function Session({ uid }) {
  const profile = useDocData(() => doc(db, "profiles", uid), [uid]);
  // Recién registrado: el perfil se crea solo con el nombre de usuario que ha escrito
  const [auto, setAuto] = useState(!!takeNewName());
  useEffect(() => {
    if (profile !== null || !takeNewName()) return;
    const name = takeNewName();
    clearNewName();
    run(() => createProfile(uid, name)).then((ok) => ok || setAuto(false));
  }, [profile]);
  if (profile === undefined || (profile === null && auto)) return <Splash />;
  if (profile === null) return <NameScreen uid={uid} />;
  return <Home uid={uid} profile={profile} />;
}

function NameScreen({ uid }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="min-h-dvh flex items-center justify-center font-rounded text-ink px-4">
      <Backdrop />
      <form className="w-full max-w-sm bg-white/90 rounded-blob shadow-float p-8 animate-popIn"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          await run(() => createProfile(uid, name.trim()));
          setBusy(false);
        }}>
        <h1 className="text-2xl font-extrabold mb-1">¿Cómo te llamas?</h1>
        <p className="text-sm text-ink/60 mb-6">Así te verán los demás.</p>
        <label className={LABEL} htmlFor="nombre">Nombre</label>
        <input id="nombre" autoFocus maxLength={40} autoComplete="given-name" className={`${INPUT} mb-5`}
          value={name} onChange={(e) => setName(e.target.value)} />
        <button className={PRIMARY} disabled={busy || !name.trim()}>Empezar</button>
        <button type="button" onClick={() => signOut(auth)} className="mt-3 w-full min-h-[44px] text-sm font-bold text-ink/55">Salir</button>
      </form>
    </div>
  );
}

function Home({ uid, profile }) {
  const [tab, setTab] = useState("mine");
  const [open, setOpen] = useState(null); // lista de otra persona abierta
  const [sheet, setSheet] = useState(null);
  const [invite, setInvite] = useState(takeInvite());
  const [dark, setDark] = useState(isDark());
  const [legacy, setLegacy] = useState(null);
  const [seen, setSeen] = useState(() => JSON.parse(localStorage.getItem(`seen_${uid}`) || "{}"));

  const links = collection(db, "links");
  const viewers = useConfirmedList(() => query(links, where("owner", "==", uid)), [uid]);
  const following = useConfirmedList(() => query(links, where("viewer", "==", uid)), [uid]);
  const requests = collection(db, "requests");
  const askedOfMe = useList(() => query(requests, where("owner", "==", uid)), [uid]);
  const askedByMe = useList(() => query(requests, where("viewer", "==", uid)), [uid]);
  const { list: groups, ready: groupsReady } = useGroups(uid);
  const wishes = useList(() => mine(uid, "wishes"), [uid]);
  const occasions = useList(() => mine(uid, "occasions"), [uid]) || [];
  const people = useList(() => mine(uid, "people"), [uid]);
  const ideas = useList(() => mine(uid, "ideas"), [uid]);
  const gifts = useList(() => mine(uid, "gifts"), [uid]);
  const shared = useGroupIdeas(uid, groups);
  const [introSeen, setIntroSeen] = useState(false);
  const ui = useDocData(() => mine(uid, "private", "ui"), [uid]);
  const sizes = useDocData(() => doc(db, "sizes", uid), [uid]);
  const profiles = useProfiles([...(viewers || []).map((l) => l.viewer), ...(following || []).map((l) => l.owner)]);

  // Un permiso de grupo solo cuenta si los dos seguimos dentro
  const contacts = useMemo(() => {
    const out = {};
    const groupOf = (l, other) => groups.find((g) => g.id === l.via && g.members.some((m) => m.uid === other));
    const add = (l, other, sees, via) => {
      const g = l.via && groupOf(l, other);
      if (l.via && !g) return;
      const pr = profiles[other];
      if (!pr) return;
      out[other] ||= {
        uid: other, name: pr.name, avatar: pr.avatar, iSee: false, seesMe: false,
        groupIds: groups.filter((x) => x.members.some((m) => m.uid === other)).map((x) => x.id)
      };
      out[other][sees] = true;
      if (g) out[other][via] = g.name;
    };
    (viewers || []).forEach((l) => add(l, l.viewer, "seesMe", "viaMe"));
    (following || []).forEach((l) => add(l, l.owner, "iSee", "viaThem"));
    return out;
  }, [viewers, following, groups, profiles]);

  const friends = useMemo(() => Object.values(contacts).filter((c) => c.iSee), [contacts]);
  const friendWishes = useFriendWishes(uid, friends);

  // Al entrar gente en un grupo, se abren los permisos que falten
  const linking = useRef(new Set());
  useEffect(() => {
    if (!viewers || !following || !groupsReady) return;
    const pairs = [];
    for (const g of groups)
      for (const { uid: other } of g.members) {
        if (other === uid) continue;
        for (const [owner, viewer, list, key] of [[uid, other, viewers, "viewer"], [other, uid, following, "owner"]]) {
          const l = list.find((x) => x[key] === other);
          const valid = l && (!l.via || groups.some((x) => x.id === l.via && x.members.some((m) => m.uid === other)));
          const id = `${owner}_${viewer}_${g.id}`;
          if (valid || linking.current.has(id) || pairs.some((p) => p[0] === owner && p[1] === viewer)) continue;
          linking.current.add(id);
          pairs.push([owner, viewer, g.id]);
        }
      }
    if (pairs.length)
      linkGroupMembers(uid, pairs)
        .catch(console.error)
        .finally(() => pairs.forEach(([o, v, g]) => linking.current.delete(`${o}_${v}_${g}`)));
  }, [groups, groupsReady, viewers, following]);

  // Si cambio de nombre mientras entro en un grupo, el grupo se quedaba con el antiguo
  useEffect(() => {
    syncMyName(uid, profile, groups).catch(console.error);
  }, [groups, profile.name, profile.avatar]);

  useEffect(() => {
    (async () => {
      await autoImport(uid, profile.name).catch(console.error);
      setLegacy(await legacyStatus(uid));
      await finishLegacy(uid, profile.name);
    })().catch(console.error);
  }, [uid]);
  useEffect(() => {
    if (wishes) purgeRemoved(uid, wishes).catch(console.error);
  }, [wishes === null]);
  useEffect(() => {
    const onTheme = (e) => setDark(e.detail.dark);
    window.addEventListener("themechange", onTheme);
    return () => window.removeEventListener("themechange", onTheme);
  }, []);

  // Novedades: lo añadido desde la última vez que abrí la lista de cada persona
  useEffect(() => {
    const fresh = friends.filter((f) => !seen[f.uid]);
    if (!fresh.length) return;
    setSeen((s) => ({ ...s, ...Object.fromEntries(fresh.map((f) => [f.uid, Date.now()])) }));
  }, [friends]);
  useEffect(() => localStorage.setItem(`seen_${uid}`, JSON.stringify(seen)), [seen]);
  const markSeen = (id) => setSeen((s) => ({ ...s, [id]: Date.now() }));
  const news = Object.fromEntries(
    friends.map((f) => [
      f.uid,
      open === f.uid || !seen[f.uid]
        ? 0
        : (friendWishes[f.uid] || []).filter((w) => !w.removedAt && !w.fulfilledAt && (w.createdAt?.toMillis?.() ?? 0) > seen[f.uid]).length
    ])
  );
  const newsTotal = Object.values(news).reduce((a, b) => a + b, 0);

  const recipients = useMemo(() => recipientsOf(people || [], contacts), [people, contacts]);
  const sharedIdeas = (ideas || []).filter((i) => shared[i.id]);
  // Guarda una idea para otra persona y, si se comparte, decide quién la ve
  function saveGiftIdea(item, f) {
    const r = recipients.find((x) => x.id === f.personId);
    const g = groups.find((x) => x.id === f.shareGroup);
    const { asked, forUid, viewers } = shareTargets(uid, g, r, f.shareMember);
    const share = g && forUid !== undefined
      ? { groupId: g.id, byName: profile.name, forUid, forName: r.name, visibleTo: viewers.map((m) => m.uid) }
      : null;
    return run(async () => {
      if (asked && forUid) await linkPerson(uid, r.id, { linkedUid: forUid }, ideas, shared);
      await saveIdea(uid, item, f, share, shared);
    }, `Idea para ${r.name} guardada en Regalar 🤫`);
  }
  const endIntro = () => {
    setSheet(null);
    setIntroSeen(true);
    if (!ui?.intro) run(() => setDoc(mine(uid, "private", "ui"), { intro: true }));
  };

  const next = occasions.length ? nearestOccasion(occasions) : null;
  const canImport = legacy?.available || (legacy?.me && legacy.imported === false);
  const pill =
    "inline-flex items-center bg-white/70 hover:bg-white text-ink/70 text-xs font-extrabold rounded-full px-4 min-h-[40px] shadow-sm border border-white transition-colors";
  const TABS = [["mine", "Mi lista"], ["people", "Personas"], ["gifts", "Regalar"]];
  const closeInvite = (person) => {
    sessionStorage.removeItem("invite");
    sessionStorage.removeItem("ask");
    setInvite(null);
    setTab("people");
    setOpen(person || null);
  };

  return (
    <div className="min-h-dvh font-rounded text-ink pb-44 sm:pb-28">
      <Backdrop />
      <header className="text-center pt-5 sm:pt-8 pb-4 px-4">
        <button onClick={() => setSheet("profile")}
          className="inline-flex items-center gap-2.5 bg-white/70 backdrop-blur border border-white rounded-full pl-2 pr-4 py-1.5 text-sm font-bold text-ink/70 shadow-sm">
          <Avatar name={profile.name} avatar={profile.avatar} size="sm" />
          {profile.name}
        </button>
        <h1 className="mt-2 text-[26px] sm:text-4xl font-extrabold leading-tight">Wishy</h1>
        <div className="flex justify-center gap-2 flex-wrap mt-2.5">
          <button onClick={() => setSheet("occasions")} className={pill}>Ocasiones</button>
          <button onClick={() => setSheet("history")} className={pill}>Historial</button>
          <button onClick={toggleTheme} aria-label={dark ? "Modo día" : "Modo noche"} className={pill}>{dark ? "☀️" : "🌙"}</button>
          <button onClick={() => setSheet("help")} className={pill}>Ayuda</button>
        </div>
        {next && (
          <p className="mt-2 text-xs font-extrabold text-ink/55">
            {next.emoji} {next.name} {next.days === 0 ? "es hoy 🎉" : `en ${next.days} ${next.days === 1 ? "día" : "días"}`}
          </p>
        )}
      </header>

      <nav className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] inset-x-4 z-40 sm:static sm:mx-auto sm:max-w-md sm:mb-8">
        <div className="relative grid grid-cols-3 bg-white/85 backdrop-blur border border-white rounded-bubble shadow-card p-1.5 mx-auto max-w-md">
          <span aria-hidden
            className="absolute top-1.5 bottom-1.5 left-1.5 w-[calc(33.333%-4px)] rounded-[1.15rem] bg-primary shadow-soft transition-transform duration-300"
            style={{ transform: `translateX(${TABS.findIndex(([k]) => k === tab) * 100}%)` }} />
          {TABS.map(([key, label]) => (
            <button key={key} aria-current={tab === key ? "page" : undefined}
              onClick={() => { setTab(key); setOpen(null); }}
              className={`relative z-10 py-3 font-extrabold text-sm ${tab === key ? "text-white" : "text-ink/60"}`}>
              {label}
              {key === "people" && newsTotal > 0 && (
                <span className="absolute -top-1 right-1 min-w-[20px] h-5 px-1 rounded-full bg-primary text-white text-[11px] flex items-center justify-center ring-2 ring-white">{newsTotal}</span>
              )}
            </button>
          ))}
        </div>
      </nav>

      {(askedOfMe || []).map((r) => contacts[r.viewer]).filter((c) => c && !c.seesMe).map((c) => (
        <section key={c.uid} aria-label={`Petición de ${c.name}`}
          className="mx-4 sm:mx-auto max-w-2xl mb-4 bg-white/90 rounded-blob shadow-card p-5 animate-popIn">
          <p className="font-extrabold">{c.name} quiere ver tu lista</p>
          <p className="text-sm font-semibold text-ink/60 mt-1 mb-4">Verá los deseos que enseñas a todos. Los que tengas solo para algunas personas, no.</p>
          <div className="flex gap-2">
            <button onClick={() => run(() => shareBack(uid, c.uid), `${c.name} ya ve tu lista`)}
              className="flex-1 bg-primary text-white text-sm font-extrabold rounded-bubble min-h-[48px]">Sí, que la vea</button>
            <button onClick={() => run(() => declineAsk(uid, c.uid))}
              className="flex-1 bg-appbg text-ink/70 text-sm font-extrabold rounded-bubble min-h-[48px]">Ahora no</button>
          </div>
        </section>
      ))}

      <main key={tab} className="px-4 animate-fadeSlide">
        {tab === "mine" && (
          <MyWishlist uid={uid} items={wishes} occasions={occasions} contacts={contacts} groups={groups}
            recipients={recipients} onSaveIdea={saveGiftIdea} onShare={() => setTab("people")}
            onImport={canImport ? () => setSheet("migrate") : null} />
        )}
        {tab === "people" && (
          <PeopleTab uid={uid} profile={profile} contacts={contacts} asked={(askedByMe || []).map((r) => r.owner)} groups={groups} friendWishes={friendWishes}
            news={news} onSeen={markSeen} myWishes={wishes} sharedIdeas={sharedIdeas} open={open} setOpen={(id) => { if (open) markSeen(open); setOpen(id); }} />
        )}
        {tab === "gifts" && (
          <GiftsTab uid={uid} myName={profile.name} recipients={recipients} groups={groups} shared={shared} onSaveIdea={saveGiftIdea} people={people} ideas={ideas} gifts={gifts} contacts={contacts} friendWishes={friendWishes} />
        )}
      </main>

      {sheet === "profile" && (
        <ProfileModal uid={uid} profile={profile} sizes={sizes} groups={groups}
          onImport={canImport ? () => setSheet("migrate") : null} onPin={() => setSheet("pin")} onClose={() => setSheet(null)} />
      )}
      {(sheet === "intro" || (ui === null && !introSeen && !invite && !sheet)) && <Intro code={profile.code} onDone={endIntro} />}
      {sheet === "help" && (
        <Help code={profile.code} onIntro={() => setSheet("intro")} onClose={() => setSheet(null)}
          go={(t) => { setSheet(null); setOpen(null); setTab(t); }} />
      )}
      {sheet === "pin" && <PinModal onClose={() => setSheet(null)} />}
      {sheet === "occasions" && <OccasionsModal uid={uid} occasions={occasions} onClose={() => setSheet(null)} />}
      {sheet === "history" && <HistoryModal uid={uid} items={wishes} onClose={() => setSheet(null)} />}
      {sheet === "migrate" && legacy && (
        <MigrateModal uid={uid} profile={profile} legacy={legacy} onClose={() => setSheet(null)}
          onDone={() => {
            setSheet(null);
            setTab("mine");
            legacyStatus(uid).then(setLegacy);
            finishLegacy(uid, profile.name).catch(console.error);
          }} />
      )}
      {invite && groupsReady && (
        <CodeModal uid={uid} profile={profile} contacts={contacts} groups={groups} initialCode={invite} ask={isAsk()} onDone={closeInvite} />
      )}
    </div>
  );
}
