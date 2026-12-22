import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  assertFails as no,
  assertSucceeds as si,
  initializeTestEnvironment
} from "@firebase/rules-unit-testing";
import {
  collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, setDoc, updateDoc, where, writeBatch
} from "firebase/firestore";

let env;
const db = (uid) => env.authenticatedContext(uid).firestore();
const admin = (fn) => env.withSecurityRulesDisabled((c) => fn(c.firestore()));
const wish = (o = {}) => ({
  title: "X", url: "", image: "", everyone: true, visibleTo: [], groupId: "", ...o
});
const PIN = "a".repeat(64);
const CJ = "JUANJUAN";
const CG = "GRUPGRUP";

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-wishlist-reglas",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8081 }
  });
});
afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await admin(async (d) => {
    for (const u of ["juan", "reyes", "papa", "ana", "extra"])
      await setDoc(doc(d, "profiles", u), { name: u, avatar: "", code: "" });
    await setDoc(doc(d, "codes", CJ), { type: "user", uid: "juan", name: "Juan" });
    await setDoc(doc(d, "codes", CG), { type: "group", gid: "fam", name: "Familia" });
    await setDoc(doc(d, "groups/fam"), { name: "Familia", emoji: "x", owner: "juan", code: CG });
    for (const u of ["juan", "papa"])
      await setDoc(doc(d, `groups/fam/members/${u}`), { name: u, avatar: "", code: CG });
    const link = (o, v, via = "") =>
      setDoc(doc(d, "links", `${o}_${v}`), { owner: o, viewer: v, via, code: "" });
    await link("juan", "reyes");
    await link("juan", "ana");
    await link("juan", "papa", "fam");
    await setDoc(doc(d, "sizes/juan"), { calzado: "44" });
    await setDoc(doc(d, "users/juan/wishes/todos"), wish());
    await setDoc(doc(d, "users/juan/wishes/album"), wish({ everyone: false, visibleTo: ["reyes"] }));
    await setDoc(doc(d, "users/juan/wishes/familia"), wish({ everyone: false, groupId: "fam" }));
    await setDoc(doc(d, "users/juan/wishes/soloyo"), wish({ everyone: false }));
    await setDoc(doc(d, "users/juan/ideas/i"), { title: "sorpresa" });
  });
});

const wishes = (uid) => collection(db(uid), "users/juan/wishes");
const get = (uid, id) => getDoc(doc(db(uid), `users/juan/wishes/${id}`));

describe("quién ve cada deseo", () => {
  it("sin sesión no se ve nada", async () => {
    const d = env.unauthenticatedContext().firestore();
    await no(getDoc(doc(d, "users/juan/wishes/todos")));
    await no(getDoc(doc(d, "codes", CJ)));
    await no(getDoc(doc(d, "meta/couple")));
  });
  it("un desconocido con cuenta tampoco", async () => {
    await no(get("extra", "todos"));
    await no(getDocs(query(wishes("extra"), where("everyone", "==", true))));
    await no(getDoc(doc(db("extra"), "profiles/juan")));
    await no(getDoc(doc(db("extra"), "sizes/juan")));
  });
  it("Reyes ve la general y el álbum, no lo del grupo ni lo privado", async () => {
    await si(get("reyes", "todos"));
    await si(get("reyes", "album"));
    await no(get("reyes", "familia"));
    await no(get("reyes", "soloyo"));
    await si(getDocs(query(wishes("reyes"), where("everyone", "==", true))));
    await si(getDocs(query(wishes("reyes"), where("visibleTo", "array-contains", "reyes"))));
    await no(getDocs(wishes("reyes")));
  });
  it("Ana no ve el álbum ni puede pedir lo de Reyes", async () => {
    await no(get("ana", "album"));
    await no(getDocs(query(wishes("ana"), where("visibleTo", "array-contains", "reyes"))));
  });
  it("papá ve la general y lo de la familia", async () => {
    await si(get("papa", "todos"));
    await si(get("papa", "familia"));
    await no(get("papa", "album"));
    await si(getDocs(query(wishes("papa"), where("groupId", "==", "fam"))));
    await no(getDocs(query(wishes("reyes"), where("groupId", "==", "fam"))));
  });
  it("al salir del grupo se pierde el acceso en el acto", async () => {
    await si(deleteDoc(doc(db("juan"), "groups/fam/members/papa")));
    await no(get("papa", "todos"));
    await no(get("papa", "familia"));
    await no(getDoc(doc(db("papa"), "sizes/juan")));
  });
  it("al quitar a alguien pierde también lo que era solo para esa persona", async () => {
    await si(deleteDoc(doc(db("juan"), "links/juan_reyes")));
    await no(get("reyes", "todos"));
    await no(get("reyes", "album"));
  });
  it("nadie edita la lista de otro y no se cuelan enlaces peligrosos", async () => {
    await no(updateDoc(doc(db("reyes"), "users/juan/wishes/todos"), { title: "Z" }));
    await no(setDoc(doc(db("juan"), "users/juan/wishes/mal"), wish({ url: "javascript:alert(1)" })));
    await si(setDoc(doc(db("juan"), "users/juan/wishes/bien"), wish({ url: "https://a.es" })));
  });
  it("las ideas son solo de quien las apunta", async () => {
    await si(getDoc(doc(db("juan"), "users/juan/ideas/i")));
    await no(getDoc(doc(db("reyes"), "users/juan/ideas/i")));
  });
});

describe("reservas", () => {
  const res = (uid, id = "todos") => doc(db(uid), `users/juan/reservations/${id}`);
  const solo = (u, shared = false) => ({ people: { [u]: u }, shared });
  it("quien ve el deseo puede pillarlo; el dueño no puede ni leerlo", async () => {
    await si(getDoc(res("reyes")));
    await si(setDoc(res("reyes"), solo("reyes")));
    await si(getDoc(res("ana")));
    await no(getDoc(res("juan")));
    await no(getDocs(collection(db("juan"), "users/juan/reservations")));
    await no(deleteDoc(res("juan")));
  });
  it("no se puede pisar la reserva de otra persona", async () => {
    await si(setDoc(res("reyes"), solo("reyes")));
    await no(setDoc(res("ana"), solo("ana")));
    await no(updateDoc(res("ana"), { "people.ana": "ana" }));
    await no(deleteDoc(res("ana")));
    await si(deleteDoc(res("reyes")));
  });
  it("no se puede pillar lo que no se ve, ni mirar si está pillado", async () => {
    await no(setDoc(res("ana", "album"), solo("ana")));
    await no(getDoc(res("ana", "album")));
  });
  it("entre varios: apuntarse y salirse sin tocar a los demás", async () => {
    await si(setDoc(res("reyes"), solo("reyes", true)));
    await si(updateDoc(res("ana"), { "people.ana": "ana" }));
    await no(updateDoc(res("ana"), { "people.reyes": deleteField() }));
    await no(deleteDoc(res("ana")));
    await si(updateDoc(res("reyes"), { "people.reyes": deleteField() }));
    await si(deleteDoc(res("ana")));
  });
  it("si dejo de ver el deseo, sigo pudiendo soltar mi reserva", async () => {
    await si(setDoc(res("reyes"), solo("reyes")));
    await admin((d) => deleteDoc(doc(d, "users/juan/wishes/todos")));
    await si(getDoc(res("reyes")));
    await si(deleteDoc(res("reyes")));
  });
});

describe("IDs, permisos y grupos", () => {
  const link = (o, v, extra = {}) => ({ owner: o, viewer: v, via: "", code: "", ...extra });
  it("con el ID entras; sin él o con uno falso, no", async () => {
    const r = doc(db("extra"), "links/juan_extra");
    await no(setDoc(r, link("juan", "extra")));
    await no(setDoc(r, link("juan", "extra", { code: "FALSFALS" })));
    await no(setDoc(r, link("juan", "extra", { code: CG })));
    await si(setDoc(r, link("juan", "extra", { code: CJ })));
    await si(get("extra", "todos"));
    await no(get("extra", "album"));
  });
  it("los IDs no se pueden listar ni robar", async () => {
    await no(getDocs(collection(db("extra"), "codes")));
    await no(setDoc(doc(db("extra"), "codes", CJ), { type: "user", uid: "extra", name: "E" }));
    await no(setDoc(doc(db("extra"), "codes", "NUEVNUEV"), { type: "user", uid: "juan", name: "E" }));
    await no(setDoc(doc(db("extra"), "codes", "NUEVNUEV"), { type: "group", gid: "fam", name: "E" }));
  });
  it("con el ID cambiado, el antiguo deja de valer", async () => {
    const d = db("juan");
    const b = writeBatch(d);
    b.delete(doc(d, "codes", CJ));
    b.set(doc(d, "codes", "NUEVNUEV"), { type: "user", uid: "juan", name: "Juan" });
    await si(b.commit());
    await no(setDoc(doc(db("extra"), "links/juan_extra"), link("juan", "extra", { code: CJ })));
  });
  it("corresponder: abro mi lista a quien ya veo, no a cualquiera", async () => {
    await si(setDoc(doc(db("reyes"), "links/reyes_juan"), link("reyes", "juan")));
    await no(setDoc(doc(db("extra"), "links/extra_juan"), link("extra", "juan")));
  });
  it("crear un grupo, entrar con su código y verse las listas", async () => {
    const d = db("reyes");
    const b = writeBatch(d);
    b.set(doc(d, "groups/g2"), { name: "Amigos", emoji: "x", owner: "reyes", code: "AMAGAMAG" });
    b.set(doc(d, "groups/g2/members/reyes"), { name: "r", avatar: "", code: "AMAGAMAG" });
    b.set(doc(d, "codes/AMAGAMAG"), { type: "group", gid: "g2", name: "Amigos" });
    await si(b.commit());
    const m = { name: "e", avatar: "", code: "FALSFALS" };
    await no(setDoc(doc(db("extra"), "groups/g2/members/extra"), m));
    await no(getDoc(doc(db("extra"), "groups/g2")));
    await si(setDoc(doc(db("extra"), "groups/g2/members/extra"), { ...m, code: "AMAGAMAG" }));
    await si(setDoc(doc(db("extra"), "links/reyes_extra"), link("reyes", "extra", { via: "g2" })));
    await si(setDoc(doc(db("extra"), "links/extra_reyes"), link("extra", "reyes", { via: "g2" })));
    await no(setDoc(doc(db("extra"), "links/juan_extra"), link("juan", "extra", { via: "fam" })));
    await no(deleteDoc(doc(db("extra"), "groups/g2/members/reyes")));
  });
});

describe("importar la versión antigua", () => {
  beforeEach(() =>
    admin(async (d) => {
      await setDoc(doc(d, "meta/couple"), { p1: "Juan", p2: "Reyes", p1Pin: PIN, p2Pin: "b".repeat(64) });
      await setDoc(doc(d, "items/a"), { owner: "p1", title: "A", reserved: true });
      await setDoc(doc(d, "ideas/a"), { owner: "p1", title: "A" });
      await setDoc(doc(d, "ideas/b"), { owner: "p2", title: "B" });
    })
  );
  const claim = (uid, n, o) => setDoc(doc(db(uid), "claims", n), { uid, ...o });
  it("hace falta el PIN y el nombre, y solo una vez", async () => {
    await no(getDocs(collection(db("juan"), "items")));
    await si(getDoc(doc(db("juan"), "claims/p1")));
    await no(claim("juan", "p1", { name: "Juan", pin: "c".repeat(64) }));
    await no(claim("juan", "p1", { name: "Reyes", pin: PIN }));
    await si(claim("juan", "p1", { name: "juan", pin: PIN }));
    await no(claim("extra", "p1", { name: "juan", pin: PIN }));
    await no(claim("juan", "p2", { name: "Reyes", pin: "b".repeat(64) }));
    await si(getDocs(query(collection(db("juan"), "items"), where("owner", "==", "p1"))));
    await si(getDocs(query(collection(db("juan"), "ideas"), where("owner", "==", "p1"))));
    await no(getDocs(query(collection(db("juan"), "ideas"), where("owner", "==", "p2"))));
    await no(updateDoc(doc(db("juan"), "items/a"), { title: "Z" }));
    await no(getDocs(collection(db("extra"), "items")));
  });
  it("sin PIN solo entra el usuario autorizado, y solo a su lista", async () => {
    const ok = readFileSync("firestore.rules", "utf8").match(/n == 'p1' && me\(\) == '(\w+)'/)[1];
    await no(claim("extra", "p1", { name: "Juan", pin: "" }));
    await no(claim(ok, "p2", { name: "Reyes", pin: "" }));
    await si(claim(ok, "p1", { name: "jubestard", pin: "" }));
    await no(claim("juan", "p1", { name: "Juan", pin: PIN }));
    await no(getDocs(query(collection(db(ok), "ideas"), where("owner", "==", "p2"))));
  });
  it("la pareja queda conectada sin intercambiar IDs", async () => {
    await admin((d) => deleteDoc(doc(d, "links/juan_reyes")));
    await claim("juan", "p1", { name: "Juan", pin: PIN });
    const l = { owner: "juan", viewer: "reyes", via: "", code: "" };
    await no(setDoc(doc(db("reyes"), "links/juan_reyes"), l));
    await claim("reyes", "p2", { name: "Reyes", pin: "b".repeat(64) });
    await si(setDoc(doc(db("reyes"), "links/juan_reyes"), l));
  });
});
