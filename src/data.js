// Todo lo que escribe en la base de datos pasa por aquí.
import {
  addDoc, collection, deleteDoc, deleteField, doc, getDoc, getDocs, query,
  serverTimestamp, setDoc, updateDoc, where, writeBatch
} from "firebase/firestore";
import { db } from "./firebase";
import { hashPin, normalizeUrl, toast } from "./ui";

export const mine = (uid, col, id) => (id ? doc(db, "users", uid, col, id) : collection(db, "users", uid, col));
const linkRef = (owner, viewer) => doc(db, "links", `${owner}_${viewer}`);
const linkData = (owner, viewer, extra) => ({
  owner, viewer, via: "", code: "", createdAt: serverTimestamp(), ...extra
});

// Ejecuta un guardado y avisa si falla, en vez de quedarse en «Guardando…».
// Sin conexión, Firestore lo deja en cola y lo envía al volver: se da por hecho para no duplicarlo.
export async function run(work, okMessage) {
  let timer;
  try {
    await Promise.race([
      work(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), 8000);
      })
    ]);
    if (okMessage) toast(okMessage);
    return true;
  } catch (e) {
    if (e.message === "timeout") {
      toast("Sin conexión: se guardará al volver si no cierras la app 📡");
      return true;
    }
    console.error(e);
    toast(e.friendly || "No se ha podido guardar. Prueba otra vez 😕");
    return false;
  } finally {
    clearTimeout(timer);
  }
}
const friendly = (msg) => Object.assign(new Error(msg), { friendly: msg });

// ---------- IDs ----------
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // sin I, O, 0 ni 1: se confunden al dictarlos
export function newCode() {
  return [...crypto.getRandomValues(new Uint8Array(8))].map((b) => ALPHABET[b % 32]).join("");
}
export const fmtCode = (c) => (c ? `${c.slice(0, 4)}-${c.slice(4)}` : "");
export function parseCode(raw) {
  const fromLink = raw.match(/[?&]id=([\w-]+)/)?.[1];
  const c = (fromLink || raw).toUpperCase().replace(/[^A-Z0-9]/g, "");
  return /^[A-HJ-NP-Z2-9]{8}$/.test(c) ? c : null;
}
// Con «ask», además de enseñar mi lista pide ver la de quien lo abre
export const shareUrl = (c, ask) => `${location.origin}/?id=${c}${ask ? "&ver=1" : ""}`;
export async function lookupCode(code) {
  const snap = await getDoc(doc(db, "codes", code));
  return snap.exists() ? { code, ...snap.data() } : null;
}

// ---------- Perfil ----------
export async function createProfile(uid, name) {
  const code = newCode();
  const b = writeBatch(db);
  b.set(doc(db, "codes", code), { type: "user", uid, name });
  b.set(doc(db, "profiles", uid), { name, avatar: "", code, updatedAt: serverTimestamp() });
  await b.commit();
}
export async function saveProfile(uid, profile, { name, avatar, sizes }, groups) {
  const b = writeBatch(db);
  b.set(doc(db, "profiles", uid), { name, avatar, code: profile.code, updatedAt: serverTimestamp() });
  b.set(doc(db, "codes", profile.code), { type: "user", uid, name });
  b.set(doc(db, "sizes", uid), sizes);
  groups.forEach((g) => b.update(doc(db, "groups", g.id, "members", uid), { name, avatar }));
  await b.commit();
}
function rotateInto(b, uid, profile) {
  const code = newCode();
  b.delete(doc(db, "codes", profile.code));
  b.set(doc(db, "codes", code), { type: "user", uid, name: profile.name });
  b.update(doc(db, "profiles", uid), { code });
}
export async function rotateCode(uid, profile) {
  const b = writeBatch(db);
  rotateInto(b, uid, profile);
  await b.commit();
}

// ---------- Personas ----------
export async function follow(uid, found, shareBack) {
  const b = writeBatch(db);
  b.set(linkRef(found.uid, uid), linkData(found.uid, uid, { code: found.code }));
  if (shareBack) b.set(linkRef(uid, found.uid), linkData(uid, found.uid));
  await b.commit();
}
const requestRef = (owner, viewer) => doc(db, "requests", `${owner}_${viewer}`);
// Enseñar mi lista responde también a su petición, si la había
export async function shareBack(uid, other) {
  const b = writeBatch(db);
  b.set(linkRef(uid, other), linkData(uid, other));
  b.delete(requestRef(uid, other));
  await b.commit();
}
export const askList = (uid, other) => setDoc(requestRef(other, uid), { owner: other, viewer: uid, createdAt: serverTimestamp() });
export const cancelAsk = (uid, other) => deleteDoc(requestRef(other, uid));
export const declineAsk = (uid, other) => deleteDoc(requestRef(uid, other));
export const unfollow = (uid, other) => deleteDoc(linkRef(other, uid));
// Quitar a alguien cambia también el ID: si no, volvería a entrar con el que ya tiene.
export async function removeViewer(uid, profile, other, wishes) {
  const b = writeBatch(db);
  b.delete(linkRef(uid, other));
  rotateInto(b, uid, profile);
  wishes
    .filter((w) => w.visibleTo?.includes(other) || w.forUid === other)
    .forEach((w) =>
      b.update(mine(uid, "wishes", w.id), {
        visibleTo: (w.visibleTo || []).filter((v) => v !== other),
        ...(w.forUid === other ? { forUid: "", forName: "" } : {})
      })
    );
  await b.commit();
}

// ---------- Grupos ----------
const memberData = (profile, code) => ({
  name: profile.name, avatar: profile.avatar || "", code, joinedAt: serverTimestamp()
});
export async function createGroup(uid, profile, name, emoji) {
  const ref = doc(collection(db, "groups"));
  const code = newCode();
  const b = writeBatch(db);
  b.set(ref, { name, emoji, owner: uid, code, createdAt: serverTimestamp() });
  b.set(doc(db, "groups", ref.id, "members", uid), memberData(profile, code));
  b.set(doc(db, "codes", code), { type: "group", gid: ref.id, name, emoji });
  b.set(mine(uid, "groups", ref.id), { joinedAt: serverTimestamp() });
  await b.commit();
  return ref.id;
}
export const syncMyName = (uid, { name, avatar = "" }, groups) =>
  Promise.all(
    groups
      .filter((g) => g.members.some((m) => m.uid === uid && (m.name !== name || m.avatar !== avatar)))
      .map((g) => updateDoc(doc(db, "groups", g.id, "members", uid), { name, avatar }))
  );
export async function joinGroup(uid, profile, found) {
  const b = writeBatch(db);
  b.set(doc(db, "groups", found.gid, "members", uid), memberData(profile, found.code));
  b.set(mine(uid, "groups", found.gid), { joinedAt: serverTimestamp() });
  await b.commit();
}
export async function removeMember(group, uid, isMe, myIdeas = []) {
  const b = writeBatch(db);
  // Al salir me llevo mis ideas: vuelven a ser solo mías
  if (isMe)
    myIdeas.filter((i) => i.groupId === group.id).forEach((i) => {
      b.delete(sharedRef(group.id, i.id));
      b.update(mine(uid, "ideas", i.id), { groupId: "" });
    });
  b.delete(doc(db, "groups", group.id, "members", uid));
  if (isMe) b.delete(mine(uid, "groups", group.id));
  else {
    const code = newCode();
    b.delete(doc(db, "codes", group.code));
    b.set(doc(db, "codes", code), { type: "group", gid: group.id, name: group.name, emoji: group.emoji });
    b.update(doc(db, "groups", group.id), { code });
  }
  await b.commit();
}
export async function deleteGroup(uid, group) {
  // El código va primero: mientras exista el grupo se puede comprobar de quién es.
  await deleteDoc(doc(db, "codes", group.code));
  const b = writeBatch(db);
  group.members.forEach((m) => b.delete(doc(db, "groups", group.id, "members", m.uid)));
  b.delete(mine(uid, "groups", group.id));
  await b.commit();
  await deleteDoc(doc(db, "groups", group.id));
}
// Los miembros de un grupo se ven la lista general entre sí.
export async function linkGroupMembers(uid, pairs) {
  await Promise.all(
    pairs.map(([owner, viewer, via]) => setDoc(linkRef(owner, viewer), linkData(owner, viewer, { via })))
  );
}

// ---------- Deseos ----------
export function wishPayload(f) {
  return {
    title: f.title.trim(),
    url: normalizeUrl(f.url),
    note: f.note.trim(),
    price: f.price === "" || f.price == null ? null : Number(f.price),
    emoji: f.emoji,
    priority: f.priority,
    category: f.category,
    image: /^https?:\/\//.test(f.image || "") ? f.image : ""
  };
}
export function saveWish(uid, id, f) {
  const data = {
    ...wishPayload(f),
    occasion: f.occasion || null,
    everyone: f.everyone,
    visibleTo: f.everyone ? [] : f.visibleTo,
    groupId: f.everyone ? "" : f.groupId,
    forUid: f.forUid || "",
    forName: f.forName || "",
    shared: !!f.shared
  };
  return id
    ? updateDoc(mine(uid, "wishes", id), data)
    : addDoc(mine(uid, "wishes"), { ...data, createdAt: serverTimestamp(), fulfilledAt: null, removedAt: null });
}
export const setAudience = (uid, id, a) =>
  updateDoc(mine(uid, "wishes", id), { everyone: false, visibleTo: [], groupId: "", ...a });
export const setFulfilled = (uid, id, yes) =>
  updateDoc(mine(uid, "wishes", id), { fulfilledAt: yes ? serverTimestamp() : null });
// Se marca como quitado (no se borra) para poder avisar a quien ya lo hubiera pillado,
// sin que el dueño se entere de que alguien lo tenía. A los 30 días se borra del todo.
export const setRemoved = (uid, id, yes) =>
  updateDoc(mine(uid, "wishes", id), { removedAt: yes ? serverTimestamp() : null });
export function purgeRemoved(uid, wishes) {
  const limit = Date.now() - 30 * 86400000;
  return Promise.all(
    wishes
      .filter((w) => w.removedAt?.toMillis && w.removedAt.toMillis() < limit)
      .map((w) => deleteDoc(mine(uid, "wishes", w.id)))
  );
}

// ---------- Reservas ----------
const resRef = (owner, id) => mine(owner, "reservations", id);
const giftData = (owner, w, note = "") => ({
  owner, title: w.title, price: w.price ?? null, emoji: w.emoji || "🎁", image: w.image || "",
  url: w.url || "", note, bought: false, at: serverTimestamp()
});
export async function reserve(uid, name, owner, w, shared, note) {
  const b = writeBatch(db);
  b.set(resRef(owner, w.id), { people: { [uid]: name }, shared });
  b.set(mine(uid, "gifts", w.id), giftData(owner, w, note));
  try {
    await b.commit();
  } catch (e) {
    if (e.code === "permission-denied") throw friendly("Alguien se te ha adelantado con este 🙈");
    throw e;
  }
}
export async function joinReservation(uid, name, owner, w) {
  const b = writeBatch(db);
  b.update(resRef(owner, w.id), { [`people.${uid}`]: name });
  b.set(mine(uid, "gifts", w.id), giftData(owner, w));
  await b.commit();
}
export async function release(uid, owner, id) {
  const snap = await getDoc(resRef(owner, id)).catch(() => null);
  const people = snap?.exists() ? snap.data().people : {};
  const b = writeBatch(db);
  if (people[uid]) {
    if (Object.keys(people).length > 1) b.update(resRef(owner, id), { [`people.${uid}`]: deleteField() });
    else b.delete(resRef(owner, id));
  }
  b.delete(mine(uid, "gifts", id));
  await b.commit();
}
export const updateGift = (uid, id, data) => updateDoc(mine(uid, "gifts", id), data);

// ---------- Ideas para otros ----------
export async function deletePerson(uid, id, ideas, shared) {
  const b = writeBatch(db);
  ideas.forEach((i) => {
    b.delete(mine(uid, "ideas", i.id));
    if (shared[i.id]) b.delete(sharedRef(i.groupId, i.id));
  });
  b.delete(mine(uid, "people", id));
  await b.commit();
}
// Vincular una ficha con su cuenta. Lo ya compartido se le oculta en el mismo guardado.
export async function linkPerson(uid, id, data, ideas, shared) {
  const b = writeBatch(db);
  const ref = id ? mine(uid, "people", id) : doc(mine(uid, "people"));
  b.set(ref, data, { merge: true });
  // Lo apuntado cuando esa cuenta aún no tenía ficha pasa a la ficha
  if (data.linkedUid && data.linkedUid !== ref.id)
    ideas.filter((i) => i.personId === data.linkedUid).forEach((i) => b.update(mine(uid, "ideas", i.id), { personId: ref.id }));
  if (data.linkedUid)
    ideas.filter((i) => i.personId === ref.id && shared[i.id]).forEach((i) =>
      b.update(sharedRef(i.groupId, i.id), {
        forUid: data.linkedUid, visibleTo: shared[i.id].visibleTo.filter((v) => v !== data.linkedUid)
      })
    );
  await b.commit();
}

// La idea es siempre mía; si la comparto, el grupo recibe una copia con quién puede verla.
const sharedRef = (g, id) => doc(db, "groups", g, "ideas", id);
export async function saveIdea(uid, old, f, share, shared) {
  const ref = old ? mine(uid, "ideas", old.id) : doc(mine(uid, "ideas"));
  const wish = wishPayload(f);
  const data = { ...wish, personId: f.personId, groupId: share?.groupId || "" };
  const b = writeBatch(db);
  if (old) b.update(ref, data);
  else b.set(ref, { ...data, done: false, createdAt: serverTimestamp() });
  const before = old && shared[old.id];
  if (before && old.groupId !== share?.groupId) b.delete(sharedRef(old.groupId, old.id));
  if (share) {
    const { groupId, ...who } = share;
    const { category, ...rest } = wish;
    const copy = { ...rest, by: uid, ...who };
    if (before && old.groupId === groupId) b.update(sharedRef(groupId, ref.id), copy);
    else b.set(sharedRef(groupId, ref.id), { ...copy, taken: {}, createdAt: serverTimestamp() });
  }
  await b.commit();
}
export async function deleteIdea(uid, idea, shared) {
  const b = writeBatch(db);
  b.delete(mine(uid, "ideas", idea.id));
  if (shared[idea.id]) b.delete(sharedRef(idea.groupId, idea.id));
  await b.commit();
}
// Comprado: apunte privado mío, también para ideas de otras personas del grupo
export const setBought = (uid, id, yes) => setDoc(mine(uid, "private", "bought"), { [id]: yes }, { merge: true });
export const showIdeaTo = (s, other) => updateDoc(sharedRef(s.groupId, s.id), { visibleTo: [...s.visibleTo, other] });
export const takeIdea = (uid, name, s, yes) =>
  updateDoc(sharedRef(s.groupId, s.id), { [`taken.${uid}`]: yes ? name : deleteField() });

// ---------- Importar la versión de pareja ----------
export async function legacyStatus(uid) {
  const read = async (n) => {
    try {
      const s = await getDoc(doc(db, "claims", n));
      return s.exists() ? s.data().uid : null;
    } catch {
      return "otro";
    }
  };
  const [p1, p2] = await Promise.all([read("p1"), read("p2")]);
  const me = p1 === uid ? "p1" : p2 === uid ? "p2" : null;
  const partner = me === "p1" ? p2 : me === "p2" ? p1 : null;
  const done = me && (await getDoc(mine(uid, "private", "legacy"))).exists();
  return { me, partner, imported: !!done, available: !me && (p1 === null || p2 === null) };
}
export async function claimLegacy(uid, name, pin) {
  for (const n of ["p1", "p2"]) {
    try {
      await setDoc(doc(db, "claims", n), { uid, name: name.trim(), pin: pin ? await hashPin(n, pin) : "" });
      return n;
    } catch (e) {
      if (e.code !== "permission-denied") throw e;
    }
  }
  throw friendly(
    pin ? "Ese nombre y ese PIN no coinciden 🔐" : "Tu usuario aún no está autorizado. Pídeselo a quien te pasó la app."
  );
}
// A quien está autorizado sin PIN le entra la lista antigua sola, desde su propia sesión.
// Quien manda es pinWaived en firestore.rules; esto solo evita que los demás lo intenten.
const WAIVED = { VOTgur74U3T3CZmO8Y8lappptPA2: "p2" };
let importing = null;
export function autoImport(uid, name) {
  if (!WAIVED[uid]) return Promise.resolve();
  importing ||= (async () => {
    const s = await legacyStatus(uid);
    if (s.imported) return;
    const n = s.me || WAIVED[uid];
    if (!s.me) await setDoc(doc(db, "claims", n), { uid, name, pin: "" });
    const count = await importLegacy(uid, n);
    if (count) toast(`Tu lista de antes ya está aquí: ${count} ${count === 1 ? "deseo" : "deseos"} ✨`);
  })().finally(() => { importing = null; });
  return importing;
}
const wishKey = (t) => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const sameWish = (a, b) => (!!wishKey(a.title) && wishKey(a.title) === wishKey(b.title)) || (!!a.url && a.url === b.url);
export async function importLegacy(uid, n) {
  const other = n === "p1" ? "p2" : "p1";
  const byOwner = (col) => getDocs(query(collection(db, col), where("owner", "==", n)));
  // Lo primero: con la importación hecha, el servidor ya no deja leer la lista antigua propia.
  if ((await getDoc(mine(uid, "private", "legacy"))).exists()) return 0;
  const [couple, items, ideas, occ, myWishes, myOccasions, mySizes, myProfile] = await Promise.all([
    getDoc(doc(db, "meta", "couple")), byOwner("items"), byOwner("ideas"),
    getDocs(collection(db, "occasions")),
    getDocs(mine(uid, "wishes")), getDocs(mine(uid, "occasions")), getDoc(doc(db, "sizes", uid)), getDoc(doc(db, "profiles", uid))
  ]);
  // Lo que ya haya puesto aquí manda: no se repite ni se pisa
  const already = myWishes.docs.filter((d) => !d.data().removedAt && !d.data().fulfilledAt).map((d) => ({ id: d.id, ...d.data() }));
  const c = couple.data();
  const occasions = Object.fromEntries(
    occ.docs.map((d) => {
      const { name, emoji, date, yearly } = d.data();
      const same = myOccasions.docs.find((o) => o.id !== d.id && wishKey(o.data().name) === wishKey(name));
      if (same) return [d.id, { id: same.id, ...same.data(), kept: true }];
      return [d.id, { id: d.id, name, emoji, date, yearly: !!yearly }];
    })
  );
  const base = (d) =>
    wishPayload({ url: "", note: "", emoji: "🎁", priority: 2, category: "whim", ...d, title: (d.title || "Deseo").slice(0, 200) });
  const safe = (p) => ({ ...p, url: p.url.length > 2000 ? "" : p.url, image: p.image.length > 2000 ? "" : p.image });
  const writes = [];
  let count = 0;
  items.docs.forEach((s) => {
    const d = s.data();
    const wish = safe(base(d));
    if (!d.fulfilledAt && already.some((w) => w.id !== s.id && sameWish(w, wish))) return;
    count++;
    const { kept, ...occasion } = occasions[d.occasionId] || {};
    writes.push([mine(uid, "wishes", s.id), {
      ...wish, occasion: occasion.id ? occasion : null,
      everyone: true, visibleTo: [], groupId: "", forUid: "", forName: "", shared: false,
      createdAt: d.createdAt || null, fulfilledAt: d.fulfilledAt || null, removedAt: null
    }]);
  });
  if (ideas.size) writes.push([mine(uid, "people", "pareja"), { name: c[other], emoji: "💕", notes: "", linkedUid: "" }]);
  ideas.docs.forEach((s) => {
    const d = s.data();
    writes.push([mine(uid, "ideas", s.id), {
      ...safe(base(d)), personId: "pareja", done: !!d.done, createdAt: d.createdAt || null
    }]);
  });
  Object.values(occasions).filter((o) => !o.kept).forEach(({ id, ...o }) => writes.push([mine(uid, "occasions", id), o]));
  const info = c[`${n}Info`] || {};
  const pick = (k) => String(mySizes.data()?.[k] || info[k] || "").slice(0, 300);
  writes.push([doc(db, "sizes", uid), Object.fromEntries(["ropa", "calzado", "anillo", "gustos", "vetado"].map((k) => [k, pick(k)]))]);
  for (let i = 0; i < writes.length; i += 200) {
    const b = writeBatch(db);
    writes.slice(i, i + 200).forEach(([ref, data]) => b.set(ref, data));
    await b.commit();
  }
  const avatar = c[`${n}Avatar`];
  if (avatar && avatar.length < 60000 && !myProfile.data()?.avatar) await updateDoc(doc(db, "profiles", uid), { avatar });
  await setDoc(mine(uid, "private", "legacy"), { n, imported: true, reservations: false });
  return count;
}
// Cuando los dos habéis entrado: os conecta y recupera lo que cada uno tenía pillado del otro.
export async function finishLegacy(uid, name) {
  const state = await getDoc(mine(uid, "private", "legacy"));
  if (!state.exists() || state.data().reservations) return;
  const { me, partner } = await legacyStatus(uid);
  if (!me || !partner || partner === "otro") return;
  const person = await getDoc(mine(uid, "people", "pareja"));
  if (person.exists()) await updateDoc(person.ref, { linkedUid: partner });
  await setDoc(linkRef(uid, partner), linkData(uid, partner));
  await setDoc(linkRef(partner, uid), linkData(partner, uid));
  const other = me === "p1" ? "p2" : "p1";
  const items = await getDocs(query(collection(db, "items"), where("owner", "==", other)));
  let pending = false;
  let visible; // si ya lo había vuelto a apuntar, lo pillado pasa a ese deseo
  for (const s of items.docs.filter((d) => d.data().reserved && !d.data().fulfilledAt)) {
    let w = await getDoc(mine(partner, "wishes", s.id)).catch(() => null);
    if (!w?.exists()) {
      visible ||= (await getDocs(query(mine(partner, "wishes"), where("everyone", "==", true)))).docs;
      w = visible.find((v) => sameWish(v.data(), { title: s.data().title, url: normalizeUrl(s.data().url || "") }));
    }
    if (!w?.exists()) {
      pending = true; // la otra persona aún no ha terminado de importar
      continue;
    }
    const taken = await getDoc(mine(partner, "reservations", w.id));
    if (taken.exists()) continue;
    await reserve(uid, name, partner, { id: w.id, ...w.data() }, false, s.data().reservedNote || "");
  }
  if (!pending) await updateDoc(state.ref, { reservations: true });
}
