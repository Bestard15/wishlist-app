import { useEffect, useMemo, useRef, useState } from "react";
import { collection, doc, onSnapshot, query, where } from "firebase/firestore";
import { db } from "./firebase";
import { mine } from "./data";

const failed = (what, set, empty) => (e) => {
  console.error(`No se pudo leer ${what}: ${e.code}`);
  set(empty);
};
const rows = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

// null mientras carga; [] si no hay nada o no hay permiso
export function useList(make, deps) {
  const [list, setList] = useState(null);
  useEffect(() => {
    setList(null);
    return onSnapshot(make(), (s) => setList(rows(s)), failed("una lista", setList, []));
  }, deps);
  return list;
}
// Igual, pero sin contar lo que el servidor aún no ha confirmado. Para permisos y grupos:
// si se usan antes de tiempo, lo que depende de ellos se rechaza.
export function useConfirmedList(make, deps) {
  const [list, setList] = useState(null);
  useEffect(() => {
    setList(null);
    return onSnapshot(
      make(),
      { includeMetadataChanges: true },
      (s) => setList(s.docs.filter((d) => !d.metadata.hasPendingWrites).map((d) => ({ id: d.id, ...d.data() }))),
      failed("los permisos", setList, [])
    );
  }, deps);
  return list;
}
export function useDocData(make, deps) {
  const [data, setData] = useState(undefined);
  useEffect(() => {
    setData(undefined);
    return onSnapshot(make(), (s) => setData(s.exists() ? s.data() : null), failed("una ficha", setData, null));
  }, deps);
  return data;
}

// Mantiene una suscripción por clave y tira las que sobran
function useMany(keys, subscribe) {
  const [data, setData] = useState({});
  const subs = useRef({});
  const signature = keys.join("|");
  useEffect(() => {
    const wanted = new Set(keys);
    for (const k of Object.keys(subs.current)) {
      if (wanted.has(k)) continue;
      subs.current[k]();
      delete subs.current[k];
      setData(({ [k]: _, ...rest }) => rest);
    }
    for (const k of wanted) {
      if (!subs.current[k]) subs.current[k] = subscribe(k, (v) => setData((d) => ({ ...d, [k]: v })));
    }
  }, [signature]);
  useEffect(
    () => () => {
      Object.values(subs.current).forEach((off) => off());
      subs.current = {};
    },
    []
  );
  return data;
}

export function useGroups(uid) {
  const pointers = useConfirmedList(() => mine(uid, "groups"), [uid]);
  const ids = (pointers || []).map((p) => p.id);
  const docs = useMany(ids, (id, set) =>
    onSnapshot(doc(db, "groups", id), (s) => set(s.exists() ? { id, ...s.data() } : false), failed("un grupo", set, false))
  );
  const members = useMany(ids, (id, set) =>
    onSnapshot(
      collection(db, "groups", id, "members"),
      (s) => set(s.docs.map((d) => ({ uid: d.id, ...d.data() }))),
      failed("los miembros", set, [])
    )
  );
  return useMemo(() => {
    const ready = pointers !== null && ids.every((id) => docs[id] !== undefined && members[id]);
    const list = ids
      .filter((id) => docs[id] && members[id]?.some((m) => m.uid === uid))
      .map((id) => ({ ...docs[id], members: members[id] }));
    return { list, ready };
  }, [pointers, docs, members]);
}

// Ideas compartidas en mis grupos, por id. Las que son para mí no llegan: el servidor no las da.
export function useGroupIdeas(uid, groups) {
  const byGroup = useMany(groups.map((g) => g.id), (g, set) =>
    onSnapshot(
      query(collection(db, "groups", g, "ideas"), where("visibleTo", "array-contains", uid)),
      (s) => set(rows(s).map((i) => ({ ...i, groupId: g }))),
      failed("las ideas del grupo", set, [])
    )
  );
  return useMemo(() => Object.fromEntries(Object.values(byGroup).flat().map((i) => [i.id, i])), [byGroup]);
}

export function useProfiles(uids) {
  return useMany([...new Set(uids)].sort(), (id, set) =>
    onSnapshot(doc(db, "profiles", id), (s) => set(s.exists() ? s.data() : null), () => set(null))
  );
}

// Deseos de quienes sigo. Cada consulta pide solo lo que las reglas permiten:
// lo general, lo que es para mí y lo de los grupos que compartimos.
export function useFriendWishes(me, friends) {
  const keys = friends
    .flatMap((f) => [`${f.uid}/todos/`, `${f.uid}/yo/`, ...f.groupIds.map((g) => `${f.uid}/grupo/${g}`)])
    .sort();
  const parts = useMany(keys, (key, set) => {
    const [owner, kind, gid] = key.split("/");
    const by =
      kind === "todos"
        ? where("everyone", "==", true)
        : kind === "yo"
          ? where("visibleTo", "array-contains", me)
          : where("groupId", "==", gid);
    return onSnapshot(query(mine(owner, "wishes"), by), (s) => set(rows(s)), failed(`deseos (${kind})`, set, []));
  });
  return useMemo(() => {
    const out = {};
    for (const f of friends) {
      const own = keys.filter((k) => k.startsWith(`${f.uid}/`));
      if (own.some((k) => !parts[k])) continue; // aún cargando
      out[f.uid] = [...new Map(own.flatMap((k) => parts[k]).map((w) => [w.id, w])).values()];
    }
    return out;
  }, [parts, keys.join("|")]);
}
