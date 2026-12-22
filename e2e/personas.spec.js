import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";

const FS = "http://127.0.0.1:8081";
const DOCS = "projects/demo-wishlist/databases/(default)/documents";
const SHOTS = process.env.SHOTS;
const pinHash = (n, pin) => createHash("sha256").update(`wishlist:${n}:${pin}`).digest("hex");
const val = (v) =>
  v === null ? { nullValue: null } : typeof v === "boolean" ? { booleanValue: v } : typeof v === "number" ? { doubleValue: v }
    : v instanceof Date ? { timestampValue: v.toISOString() } : { stringValue: v };
const put = async (path, data) => {
  const r = await fetch(`${FS}/v1/${DOCS}/${path}`, {
    method: "PATCH", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
    body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, val(v)])) })
  });
  expect(r.ok).toBeTruthy();
};

// Cada prueba usa cuentas nuevas, así que pueden ir a la vez
let run;
test.beforeEach(() => { run = Math.random().toString(36).slice(2, 8).padEnd(6, "x"); });
const forget = (path) => fetch(`${FS}/v1/${DOCS}/${path}`, { method: "DELETE", headers: { Authorization: "Bearer owner" } });

const errors = [];
async function rename(p, name) {
  await p.getByRole("button", { name: `${name} ${run}` }).click();
  await p.getByLabel("Nombre o apodo").fill(name); // sin el sufijo de la prueba
  await p.getByRole("button", { name: "Guardar perfil" }).click();
  await expect(sheet(p)).toHaveCount(0);
}
async function person(browser, name, path = "/") {
  const ctx = await browser.newContext({ reducedMotion: "reduce", permissions: ["clipboard-read", "clipboard-write"] });
  const p = await ctx.newPage();
  if (process.env.VER) p.on("console", (m) => m.type() === "error" && console.log(name, "CONSOLA:", m.text().slice(0, 300)));
  p.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  await p.goto(path);
  const create = p.getByRole("button", { name: "Crear usuario", exact: true });
  if (path === "/") await p.getByRole("button", { name: "Es mi primera vez" }).click();
  await p.getByLabel("Usuario").fill(`${name} ${run}`);
  await p.getByLabel(/PIN/).fill("482913");
  await create.click();
  if (path === "/") {
    await sheet(p).getByRole("button", { name: "Saltar" }).click();
    await rename(p, name);
  }
  await expect(p.getByRole("button", { name: "Mi lista", exact: true })).toBeVisible();
  return p;
}
const tab = (p, name) => p.getByRole("navigation").getByRole("button", { name }).click();
const sheet = (p) => p.getByRole("dialog");
async function addWish(p, title, { price, only, forWho, shared } = {}) {
  await p.getByRole("button", { name: /Añadir (un )?deseo/ }).click();
  await p.getByLabel("¿Qué es?").fill(title);
  if (price) await p.getByLabel("Precio €").fill(String(price));
  if (shared) await sheet(p).getByRole("button", { name: /entre varios/ }).click();
  if (only) {
    await p.getByRole("button", { name: /Solo quien yo elija/ }).click();
    for (const o of only) await p.getByTestId("audience").getByRole("button", { name: o }).click();
  }
  if (forWho) await p.getByTestId("foruid").getByRole("button", { name: forWho }).click();
  await p.getByRole("button", { name: "Añadir a mi lista" }).click();
  await expect(sheet(p)).toHaveCount(0);
  await expect(p.getByText(title, { exact: true })).toBeVisible();
}
const card = (p, title) => p.locator("div.rounded-blob").filter({ has: p.getByText(title, { exact: true }) });
const shot = (p, n) => SHOTS && p.waitForTimeout(600).then(() => p.screenshot({ path: `${SHOTS}/${n}.png` }));

// Comparten la lista antigua: van seguidas
test.describe.serial("lista antigua", () => {
  test("importar la lista de pareja, conectarse y conservar lo pillado", async ({ browser }) => {
    await Promise.all(["claims/p1", "claims/p2", "items/gorro"].map(forget));
    await put("meta/couple", { p1: "Juan", p2: "Reyes", p1Pin: pinHash("p1", "1234"), p2Pin: pinHash("p2", "1234"), p1Avatar: "🐼" });
    const when = new Date("2026-11-01");
    await put("items/manta", { owner: "p1", title: "Manta", price: 121, reserved: true, reservedNote: "en el armario", createdAt: when, occasionId: "nav" });
    await put("items/gafas", { owner: "p1", title: "Gafas", price: 90, reserved: false, createdAt: when });
    await put("items/bolso", { owner: "p2", title: "Bolso", price: 60, reserved: false, createdAt: when });
    await put("ideas/i1", { owner: "p1", title: "Pendientes", createdAt: when, done: false });
    await put("occasions/nav", { name: "Navidad", emoji: "🎄", date: "2026-12-25", yearly: true });

    const bring = async (p, pin) => {
      await p.getByRole("button", { name: /Traer mi lista de la/ }).click();
      await p.getByLabel(/Tu PIN/).fill(pin);
      await p.getByRole("button", { name: "Traer mi lista", exact: true }).click();
    };
    const juan = await person(browser, "Juan");
    await bring(juan, "9999");
    await expect(juan.getByText(/no coinciden/)).toBeVisible();
    await juan.getByRole("button", { name: "No me acuerdo del PIN" }).click();
    await expect(juan.getByText(/aún no está autorizado/)).toBeVisible();
    await juan.getByLabel(/Tu PIN/).fill("1234");
    await juan.getByRole("button", { name: "Traer mi lista", exact: true }).click();
    await expect(juan.getByTestId("count")).toContainText("2 deseos");
    await expect(juan.getByText(/armario|Pillado/)).toHaveCount(0);

    const reyes = await person(browser, "Reyes");
    await bring(reyes, "1234");
    await expect(reyes.getByTestId("count")).toContainText("1 deseo");
    await tab(reyes, "Regalar");
    await expect(reyes.getByTestId("gift")).toContainText("Manta");
    await expect(reyes.getByLabel("Nota privada")).toHaveValue("en el armario");
    await tab(reyes, "Personas");
    await reyes.getByRole("button", { name: /Juan.*deseos/ }).click();
    await expect(card(reyes, "Manta")).toContainText("Se lo regalas tú");

    await juan.reload();
    await tab(juan, "Regalar");
    // Mientras se une su ficha con su usuario puede verse un instante doble; al final, una sola y estable
    await expect(async () => {
      for (const wait of [0, 700]) {
        await juan.waitForTimeout(wait);
        expect(await juan.getByRole("region").count()).toBe(1);
        expect(await juan.getByRole("region", { name: "Reyes" }).innerText()).toContain("Pendientes");
      }
    }).toPass({ timeout: 10000 });
    expect(errors).toEqual([]);
  });

  test("a quien está autorizado le entra la lista antigua sola, sin repetir lo que ya puso", async ({ browser }) => {
    const uid = "VOTgur74U3T3CZmO8Y8lappptPA2"; // el autorizado en firestore.rules; aquí, una cuenta de prueba
    const api = (path, body) => fetch(`http://127.0.0.1:9098/identitytoolkit.googleapis.com/v1/projects/demo-wishlist/accounts${path}`, {
      method: "POST", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" }, body: JSON.stringify(body)
    });
    await api(":delete", { localId: uid });
    const listed = (col) => fetch(`${FS}/v1/${DOCS}/users/${uid}/${col}`, { headers: { Authorization: "Bearer owner" } }).then((r) => r.json());
    const old = (await Promise.all(["wishes", "reservations"].map(listed))).flatMap((r) => r.documents || []);
    await Promise.all([...["claims/p1", "items/manta", "items/gafas"].map(forget), forget(`profiles/${uid}`), forget(`sizes/${uid}`),
      ...["legacy", "ui"].map((d) => forget(`users/${uid}/private/${d}`)),
      ...old.map((d) => forget(d.name.split("/documents/")[1]))]);
    expect((await api("", { localId: uid, email: `reyes${run}@wishlist-duo.firebaseapp.com`, password: "482913" })).ok).toBeTruthy();
    await put("claims/p2", { uid: "nadie", name: "", pin: "" }); // aún sin autorizar
    await put("meta/couple", { p1: "Juan", p2: "Reyes", p1Pin: pinHash("p1", "1234"), p2Pin: pinHash("p2", "1234") });
    const when = new Date("2026-11-01");
    await put("items/bolso", { owner: "p2", title: "Bolso", price: 60, reserved: true, reservedNote: "en el trastero", createdAt: when });
    await put("items/gorro", { owner: "p2", title: "Gorro", price: 20, reserved: true, reservedNote: "en el coche", createdAt: when });

    const juan = await person(browser, "Juan");
    await juan.getByRole("button", { name: /Traer mi lista de la/ }).click();
    await juan.getByLabel(/Tu PIN/).fill("1234");
    await juan.getByRole("button", { name: "Traer mi lista", exact: true }).click();
    await expect(sheet(juan)).toHaveCount(0);

    const reyes = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
    reyes.on("pageerror", (e) => errors.push(`Reyes: ${e.message}`));
    if (process.env.VER) reyes.on("console", (m) => m.type() === "error" && console.log("Reyes CONSOLA:", m.text().slice(0, 300)));
    await reyes.goto("/");
    await reyes.getByLabel("Usuario").fill(`Reyes ${run}`);
    await reyes.getByLabel(/PIN/).fill("482913");
    await reyes.getByRole("button", { name: "Entrar", exact: true }).click();
    await reyes.getByLabel("Nombre").fill("Reyes");
    await reyes.getByRole("button", { name: "Empezar" }).click();
    await sheet(reyes).getByRole("button", { name: "Saltar" }).click();
    await addWish(reyes, "bólso", { price: 75 });

    // Se autoriza y vuelve a abrir la app: no tiene que tocar nada
    await forget("claims/p2");
    await reyes.reload();
    await expect(reyes.getByText(/Tu lista de antes ya está aquí: 1 deseo/)).toBeVisible();
    await expect(reyes.getByTestId("count")).toContainText("2 deseos");
    await expect(reyes.getByText("Gorro", { exact: true })).toBeVisible();
    await expect(card(reyes, "bólso")).toContainText("75");
    await expect(reyes.getByText(/trastero|coche|Pillado/)).toHaveCount(0);
    await shot(reyes, "lista-sola");
    await reyes.reload();
    await expect(reyes.getByTestId("count")).toContainText("2 deseos");

    // Juan recupera lo que tenía pillado, también lo que ella volvió a apuntar
    await juan.reload();
    await tab(juan, "Regalar");
    await expect(juan.getByTestId("gift")).toHaveCount(2);
    await expect(juan.getByTestId("gift").filter({ hasText: "bólso" }).getByLabel("Nota privada")).toHaveValue("en el trastero");
    expect(errors).toEqual([]);
  });
});

test("IDs, grupo familiar, público de cada deseo y reservas", async ({ browser }) => {
  const juan = await person(browser, "Juan");
  await tab(juan, "Personas");
  const id = await juan.getByTestId("code").innerText();

  // Reyes entra con el ID y corresponde
  const reyes = await person(browser, "Reyes");
  await tab(reyes, "Personas");
  await reyes.getByRole("button", { name: "Tengo un ID" }).click();
  await reyes.getByLabel(/ID de una persona/).fill("ZZZZ-ZZZZ");
  await reyes.getByRole("button", { name: "Buscar" }).click();
  await expect(reyes.getByText(/No encuentro ese ID/)).toBeVisible();
  await reyes.getByLabel(/ID de una persona/).fill(id.toLowerCase());
  await reyes.getByRole("button", { name: "Buscar" }).click();
  await reyes.getByRole("button", { name: "Añadir", exact: true }).click();
  await expect(juan.getByRole("button", { name: /Reyes.*deseos/ })).toBeVisible();

  // Grupo familiar: papá entra por el enlace, sin cuenta previa
  await juan.getByRole("button", { name: "Crear grupo" }).click();
  await juan.getByLabel("Nombre").fill("Familia Prueba");
  await sheet(juan).getByRole("button", { name: "Crear grupo" }).click();
  const gid = (await sheet(juan).getByTestId("code").innerText()).replace("-", "");
  await shot(juan, "grupo");
  const papa = await person(browser, "Papá", `/?id=${gid}`);
  await papa.getByRole("button", { name: "Entrar en el grupo" }).click();
  await sheet(papa).getByRole("button", { name: "Saltar" }).click();
  await expect(papa.getByRole("button", { name: /Juan.*deseos/ })).toBeVisible();
  await rename(papa, "Papá");
  await sheet(juan).getByRole("button", { name: "Cerrar" }).click();
  await expect(juan.getByRole("button", { name: /Papá.*deseos/ })).toBeVisible();
  await shot(juan, "personas");

  // Deseos con distinto público
  await tab(juan, "Mi lista");
  await addWish(juan, "Zapatillas", { price: 38.49 });
  await addWish(juan, "Álbum", { price: 30, only: ["Reyes"] });
  await addWish(juan, "Unlock", { price: 30, forWho: "Reyes" });
  await addWish(juan, "Disco", { price: 185, shared: true });
  await addWish(juan, "Cafetera", { only: ["Familia Prueba"] });
  await addWish(juan, "Secreto", { only: [] });
  await expect(card(juan, "Álbum")).toContainText("Solo Reyes");
  await expect(card(juan, "Secreto")).toContainText("Solo tú");
  await juan.getByRole("button", { name: "Hasta 50 €" }).click();
  await expect(juan.getByTestId("count")).toContainText("3 deseos");
  await juan.getByRole("button", { name: "€ Todos" }).click();
  await juan.getByLabel("Ver mi lista como otra persona").selectOption({ label: "Papá" });
  await expect(juan.getByTestId("count")).toContainText("Papá ve 4 deseos");
  await juan.getByLabel("Ver mi lista como otra persona").selectOption({ index: 0 });
  await shot(juan, "milista");
  await juan.getByRole("button", { name: "Quién ve qué" }).click();
  await shot(juan, "quienve");
  await sheet(juan).getByLabel(/Secreto/).selectOption({ label: "🔒 Reyes" });
  await sheet(juan).getByLabel(/Secreto/).selectOption({ label: "🙈 Solo yo" });
  await sheet(juan).getByRole("button", { name: "Cerrar" }).click();

  // Cada cual ve lo suyo
  await expect(reyes.getByRole("button", { name: /Juan.*4 deseos/ })).toContainText("4 nuevos");
  await reyes.getByRole("button", { name: /Juan.*4 deseos/ }).click();
  for (const t of ["Zapatillas", "Álbum", "Unlock", "Disco"]) await expect(card(reyes, t)).toBeVisible();
  for (const t of ["Cafetera", "Secreto"]) await expect(reyes.getByText(t, { exact: true })).toHaveCount(0);
  await expect(reyes.locator("main div.rounded-blob").first()).toContainText("Ideal para que se lo regales tú");
  await papa.getByRole("button", { name: /Juan.*4 deseos/ }).click();
  for (const t of ["Zapatillas", "Cafetera", "Unlock", "Disco"]) await expect(card(papa, t)).toBeVisible();
  for (const t of ["Álbum", "Secreto"]) await expect(papa.getByText(t, { exact: true })).toHaveCount(0);

  // Reservas: los demás lo saben, Juan no
  await card(reyes, "Zapatillas").getByRole("button", { name: "¡Lo pillo!" }).click();
  await expect(card(papa, "Zapatillas")).toContainText("Se lo regala: Reyes");
  await card(papa, "Disco").getByRole("button", { name: /Entre varios/ }).click();
  await card(reyes, "Disco").getByRole("button", { name: "Me apunto" }).click();
  await expect(card(papa, "Disco")).toContainText("Reyes");
  await shot(reyes, "listadejuan");
  await expect(juan.getByText(/pillad|Se lo regala/i)).toHaveCount(0);

  // Juan quita algo ya pillado: Reyes se entera, Juan no
  await card(juan, "Zapatillas").getByRole("button", { name: "Eliminar" }).click();
  await card(juan, "Zapatillas").getByRole("button", { name: "¿Borrar de verdad?" }).click();
  await expect(juan.getByText("Zapatillas", { exact: true })).toHaveCount(0);
  await tab(reyes, "Regalar");
  await expect(reyes.getByTestId("gift").filter({ hasText: "Zapatillas" })).toContainText("Lo ha quitado de su lista");
  await shot(reyes, "regalar");

  // Ideas para alguien sin cuenta y ficha vinculable
  await tab(juan, "Regalar");
  await juan.getByRole("button", { name: "Añadir persona" }).click();
  await juan.getByLabel("Nombre").fill("Mamá");
  await juan.getByRole("button", { name: "Guardar" }).click();
  await juan.getByRole("region", { name: "Papá" }).getByRole("button", { name: "＋ Idea" }).click();
  await juan.getByLabel("¿Qué es?").fill("Tazas Nespresso");
  await expect(juan.getByTestId("ideashare")).toContainText("De momento no hay nadie más");
  await juan.getByRole("button", { name: "Guardar idea" }).click();
  await expect(juan.getByRole("region", { name: "Papá" })).toContainText("Tazas Nespresso");
  await expect(juan.getByRole("region", { name: "Mamá" })).toBeVisible();
  await shot(juan, "ideas");

  // Papá sale del grupo y deja de ver la lista; a Reyes la quita Juan
  await tab(papa, "Personas");
  await papa.getByRole("button", { name: /Familia Prueba/ }).click();
  await papa.getByRole("button", { name: "Salir del grupo" }).click();
  await papa.getByRole("button", { name: "Sí, salir" }).click();
  await expect(papa.getByRole("button", { name: /Juan/ })).toHaveCount(0);
  await tab(juan, "Personas");
  await juan.getByRole("button", { name: "Opciones de Reyes" }).click();
  await juan.getByRole("button", { name: "Que deje de ver mi lista" }).click();
  await juan.getByRole("button", { name: "Sí, quitar" }).click();
  await expect(juan.getByTestId("code")).not.toHaveText(id);
  await tab(reyes, "Personas");
  await expect(reyes.getByRole("button", { name: /Juan.*deseos/ })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("una lista con mucho enlace: la foto no mueve el botón y se renueva; sin conexión, avisa", async ({ browser }) => {
  const p = await person(browser, "Ana");
  let n = 0;
  await p.route("**/api/preview*", async (r) => {
    n++;
    await new Promise((ok) => setTimeout(ok, 400));
    await r.fulfill({ json: { title: `Título ${n}`, image: `https://foto.test/${n}.png` } });
  });
  await p.route("https://foto.test/**", (r) => r.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>' }));
  await p.getByRole("button", { name: "Añadir un deseo" }).click();
  await p.getByLabel("¿Qué es?").fill("Batería");
  await p.getByLabel("Enlace").fill("tienda.test/a");
  await p.getByRole("button", { name: "Añadir a mi lista" }).click(); // sale del campo y guarda al primer toque
  await expect(sheet(p)).toHaveCount(0);
  await expect(p.locator('main img[src="https://foto.test/1.png"]')).toBeVisible();
  await p.getByRole("button", { name: "Editar" }).click();
  await p.getByLabel("Enlace").fill("tienda.test/b");
  await p.getByLabel("Nota").click();
  await expect(sheet(p).locator('img[src="https://foto.test/2.png"]')).toBeVisible();
  await p.getByLabel("Enlace").fill("tienda.test/c");
  await p.getByLabel("Nota").click();
  await expect(sheet(p).locator('img[src="https://foto.test/3.png"]')).toBeVisible();
  await p.getByRole("button", { name: "Guardar cambios" }).click();
  await expect(sheet(p)).toHaveCount(0);

  await p.context().setOffline(true);
  await p.getByRole("button", { name: "Añadir deseo" }).click();
  await p.getByLabel("¿Qué es?").fill("Sin red");
  await p.getByRole("button", { name: "Añadir a mi lista" }).click();
  await expect(p.getByText(/Sin conexión/)).toBeVisible({ timeout: 15000 });
  await expect(sheet(p)).toHaveCount(0);
  await p.context().setOffline(false);
  await p.waitForTimeout(3000);
  await p.reload();
  await expect(p.getByText("Sin red", { exact: true })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("usuario y PIN: entrar, PIN malo o flojo, usuario repetido y cambio de PIN", async ({ browser }) => {
  const p = await person(browser, "Lucía");
  const enter = async (user, pin) => {
    await p.getByLabel("Usuario").fill(user);
    await p.getByLabel(/PIN/).fill(pin);
    await p.getByRole("button", { name: "Entrar", exact: true }).click();
  };
  const openProfile = () => p.getByRole("button", { name: "Lucía", exact: true }).click();
  await openProfile();
  await expect(p.getByText(`«lucia${run}»`)).toBeVisible();
  await p.getByRole("button", { name: "Cambiar mi PIN" }).click();
  await p.getByLabel("PIN actual").fill("000001");
  await p.getByLabel("PIN nuevo").fill("730518");
  await p.getByRole("button", { name: "Cambiar PIN" }).click();
  await expect(p.getByRole("alert")).toContainText("no es ese");
  await p.getByLabel("PIN actual").fill("482913");
  await p.getByRole("button", { name: "Cambiar PIN" }).click();
  await expect(p.getByText("PIN cambiado")).toBeVisible();
  await openProfile();
  await p.getByRole("button", { name: "Cerrar sesión" }).click();

  await enter(`Lucía ${run}`, "482913");
  await expect(p.getByRole("alert")).toContainText("no coinciden");
  await enter(`LUCIA${run}`, "730518"); // da igual cómo lo escriba
  await expect(p.getByRole("button", { name: "Mi lista", exact: true })).toBeVisible();
  await openProfile();
  await p.getByRole("button", { name: "Cerrar sesión" }).click();

  await p.getByRole("button", { name: "Es mi primera vez" }).click();
  await p.getByLabel("Usuario").fill(`lucía ${run}`);
  await p.getByLabel(/PIN/).fill("123456");
  await p.getByRole("button", { name: "Crear usuario" }).click();
  await expect(p.getByRole("alert")).toContainText("demasiado fácil");
  await p.getByLabel(/PIN/).fill("482913");
  await p.getByRole("button", { name: "Crear usuario" }).click();
  await expect(p.getByRole("alert")).toContainText("ya existe");
  expect(errors).toEqual([]);
});

test("familia: las ideas las ve el grupo menos quien las recibe, y quien entra tarde tampoco", async ({ browser }) => {
  const juan = await person(browser, "Juan");
  // Ficha apuntada antes de que su madre tenga cuenta
  await tab(juan, "Regalar");
  await juan.getByRole("button", { name: "Añadir persona" }).click();
  await juan.getByLabel("Nombre").fill("Mamá");
  await juan.getByRole("button", { name: "Guardar" }).click();
  await tab(juan, "Personas");
  await juan.getByRole("button", { name: "Crear grupo" }).click();
  await juan.getByLabel("Nombre").fill("Familia");
  await sheet(juan).getByRole("button", { name: "Crear grupo" }).click();
  const gid = (await sheet(juan).getByTestId("code").innerText()).replace("-", "");
  await expect(sheet(juan).getByRole("link", { name: "Mandar por WhatsApp" })).toHaveAttribute("href", new RegExp(`wa\\.me/\\?text=.*${gid}`));
  await sheet(juan).getByRole("button", { name: "Cerrar" }).click();
  const join = async (name, as) => {
    const p = await person(browser, name, `/?id=${gid}`);
    await p.getByRole("button", { name: "Entrar en el grupo" }).click();
    await sheet(p).getByRole("button", { name: "Saltar" }).click();
    await rename(p, name);
    return p;
  };
  const [aina, papa] = await Promise.all([join("Aina"), join("Papá")]);
  await expect(juan.getByRole("button", { name: /Aina.*deseos/ })).toBeVisible();
  await expect(juan.getByRole("button", { name: /Papá.*deseos/ })).toBeVisible();

  // Desde «Mi lista»: para Aina, sin que ella la vea
  const idea = async (p, title, who) => {
    await tab(p, "Mi lista");
    await p.getByRole("button", { name: /Añadir (un )?deseo/ }).click();
    await p.getByLabel("¿Para quién es?").selectOption({ label: who });
    await p.getByLabel("¿Qué es?").fill(title);
  };
  await idea(juan, "Pendientes", "Aina");
  await expect(juan.getByTestId("ideashare")).toContainText("La verá Papá. Aina no, ni sabrá que existe.");
  await shot(juan, "ideagrupo");
  await juan.getByRole("button", { name: "Guardar idea" }).click();
  await expect(sheet(juan)).toHaveCount(0);

  // Para mamá, que aún no está: hay que decir quién es antes de compartirla
  await idea(juan, "Abrigo", "Mamá");
  await sheet(juan).getByTestId("ideashare").getByRole("button", { name: /Familia/ }).click();
  await expect(juan.getByRole("button", { name: "Guardar idea" })).toBeDisabled();
  await juan.getByTestId("whois").getByRole("button", { name: "No está" }).click();
  await expect(juan.getByTestId("ideashare")).toContainText("La verán");
  await juan.getByRole("button", { name: "Guardar idea" }).click();
  await expect(sheet(juan)).toHaveCount(0);

  await tab(papa, "Regalar");
  await expect(papa.getByRole("region", { name: "Aina" })).toContainText("Pendientes");
  await papa.getByRole("region", { name: "Aina" }).getByRole("button", { name: "Lo compro yo" }).click();
  await tab(juan, "Regalar");
  await expect(juan.getByRole("region", { name: "Aina" })).toContainText("Lo compra: Papá");
  await shot(juan, "regalargrupo");
  await tab(aina, "Regalar");
  await expect(aina.getByRole("region", { name: "Mamá" })).toContainText("Abrigo");
  await expect(aina.getByText(/Pendientes/)).toHaveCount(0);

  // Mamá entra después: no ve su abrigo, y Juan confirma quién es
  const mama = await join("Mamá");
  await tab(mama, "Regalar");
  await expect(mama.getByRole("region", { name: "Juan" })).toBeVisible();
  await expect(mama.getByText(/Abrigo|Pendientes/)).toHaveCount(0);
  await expect(juan.getByText(/Mamá ha entrado después/)).toHaveCount(2);
  await juan.getByRole("button", { name: "Sí, que no la vea" }).click();
  await expect(juan.getByRole("region", { name: "Mamá" })).toHaveCount(1);
  await juan.getByRole("region", { name: "Aina" }).getByRole("button", { name: "Enseñársela" }).click();
  await expect(mama.getByRole("region", { name: "Aina" })).toContainText("Pendientes");
  await expect(mama.getByText("Abrigo")).toHaveCount(0);
  await expect(aina.getByRole("region", { name: "Mamá" })).toContainText("Abrigo");

  // Al salir, Juan se lleva sus ideas
  await tab(juan, "Personas");
  const g = sheet(juan);
  await juan.getByRole("button", { name: /Familia/ }).click();
  await g.getByRole("button", { name: "Borrar grupo" }).click();
  await g.getByRole("button", { name: "Sí, borrar el grupo" }).click();
  await expect(aina.getByText("Abrigo")).toHaveCount(0);
  await tab(juan, "Regalar");
  await expect(juan.getByRole("region", { name: "Mamá" })).toContainText("Abrigo");
  expect(errors).toEqual([]);
});

test("introducción, ayuda y sesión que se queda en el dispositivo sin mezclar cuentas", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  let p = await ctx.newPage();
  const enter = async (name) => {
    await p.getByRole("button", { name: "Es mi primera vez" }).click();
    await p.getByLabel("Usuario").fill(`${name} ${run}`);
    await p.getByLabel(/PIN/).fill("482913");
    await p.getByRole("button", { name: "Crear usuario", exact: true }).click();
  };
  await p.goto("/");
  await enter("Marta");
  await expect(sheet(p)).toContainText("1 de 4");
  await sheet(p).getByRole("button", { name: "Siguiente" }).click();
  await expect(sheet(p).getByRole("link", { name: "Mandar por WhatsApp" })).toBeVisible();
  await shot(p, "intro");
  await sheet(p).getByRole("button", { name: "Siguiente" }).click();
  await sheet(p).getByRole("button", { name: "Siguiente" }).click();
  await sheet(p).getByRole("button", { name: "Empezar" }).click();
  await addWish(p, "Bici");
  await expect(p.getByText("Todavía no ve tu lista nadie.")).toBeVisible();
  await p.getByRole("button", { name: "Ayuda" }).click();
  await sheet(p).getByText("Que alguien deje de ver mi lista").click();
  await expect(sheet(p).getByText(/tres puntos junto a su nombre/)).toBeVisible();
  await shot(p, "ayuda");
  await sheet(p).getByRole("button", { name: "Ir a Personas" }).click();
  await expect(p.getByTestId("code")).toBeVisible();

  // Se cierra la pestaña y se vuelve a abrir: sigue dentro y no repite la introducción
  await p.close();
  p = await ctx.newPage();
  await p.goto("/");
  await expect(p.getByText("Bici", { exact: true })).toBeVisible();
  await expect(sheet(p)).toHaveCount(0);

  // Otra persona en el mismo móvil: nada de la anterior, ni recargando
  await p.getByRole("button", { name: `Marta ${run}` }).click();
  await p.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(p.getByText("Entra en Wishy")).toBeVisible();
  await p.reload();
  await expect(p.getByText("Entra en Wishy")).toBeVisible();
  await enter("Pablo");
  await sheet(p).getByRole("button", { name: "Saltar" }).click();
  await expect(p.getByText("Tu lista está vacía")).toBeVisible();
  await expect(p.getByText(/Bici|Marta/)).toHaveCount(0);
});

test("el enlace de una persona: se crea el usuario y su lista ya está puesta", async ({ browser }) => {
  const juan = await person(browser, "Juan");
  await addWish(juan, "Manta");
  await tab(juan, "Personas");
  const id = (await juan.getByTestId("code").innerText()).replace("-", "");
  await expect(juan.getByRole("link", { name: "Mandar por WhatsApp" })).toHaveAttribute("href", new RegExp(`wa\\.me.*${id}`));

  // Aina cierra la ventana sin tocar nada más: la lista de Juan se queda, y Juan no ve la suya
  const aina = await person(browser, "Aina", `/?id=${id}`);
  await expect(sheet(aina)).toContainText("Ya tienes la lista de Juan");
  await shot(aina, "enlace");
  await aina.reload();
  await sheet(aina).getByRole("button", { name: "Ahora no" }).click();
  await sheet(aina).getByRole("button", { name: "Siguiente" }).click();
  await shot(aina, "pasos");
  await sheet(aina).getByRole("button", { name: "Cerrar" }).click();
  await expect(aina.getByText("Manta", { exact: true })).toBeVisible();
  await expect(juan.getByText("Ve tu lista", { exact: true })).toBeVisible();
  await tab(aina, "Mi lista");
  await tab(aina, "Personas");
  await expect(aina.getByRole("button", { name: /Juan.*1 deseo/ })).toBeVisible();

  // Mamá sí la enseña: Juan ve la suya
  const mama = await person(browser, "Mamá", `/?id=${id}`);
  await sheet(mama).getByRole("button", { name: "Sí, que la vea" }).click();
  await sheet(mama).getByRole("button", { name: "Saltar" }).click();
  await expect(mama.getByText("Manta", { exact: true })).toBeVisible();
  await expect(juan.getByRole("button", { name: /Mamá.*0 deseos/ })).toBeVisible();

  // Su propio enlace no deja una ventana abierta
  await juan.goto(`/?id=${id}`);
  await expect(juan.getByText("Ese ID es el tuyo 😄")).toBeVisible();
  await expect(sheet(juan)).toHaveCount(0);
});

// Botones cortados por su fila, símbolos fuera del centro y selectores con la flecha del sistema
const flaws = (p) => p.evaluate(() => {
  const out = [];
  for (const b of document.querySelectorAll("button")) {
    const r = b.getBoundingClientRect();
    if (!r.width) continue;
    const svg = b.querySelector(":scope > svg");
    const text = [...b.childNodes].filter((n) => n !== svg && !n.classList?.contains("sr-only")).map((n) => n.textContent).join("").trim();
    if (svg && !text) {
      const s = svg.getBoundingClientRect();
      const off = Math.max(Math.abs(s.x + s.width / 2 - r.x - r.width / 2), Math.abs(s.y + s.height / 2 - r.y - r.height / 2));
      if (off > 0.6) out.push(`${b.getAttribute("aria-label") || b.textContent}: descentrado ${off}`);
    }
    // El desplazamiento de una ventana sí puede tapar botones; el de una fila, no
    for (let e = b.parentElement; e && e !== document.body && !e.closest('[role="dialog"]'); e = e.parentElement) {
      if (getComputedStyle(e).overflowY === "visible") continue;
      const c = e.getBoundingClientRect();
      if (r.top - c.top < 4 || c.bottom - r.bottom < 4) out.push(`${b.innerText}: cortado`);
    }
  }
  for (const s of document.querySelectorAll("select")) if (getComputedStyle(s).appearance !== "none") out.push("selector del sistema");
  return out;
});

test("los botones no salen cortados ni con el símbolo descentrado, en ninguna pantalla", async ({ browser }) => {
  const p = await person(browser, "Juan");
  await addWish(p, "Set de muestras de perfumes para probar varios antes de decidirme", { price: 30 });
  await addWish(p, "Manta");
  const check = async (where) => {
    for (const [width, height] of [[390, 844], [820, 1100], [1280, 800]]) {
      await p.setViewportSize({ width, height });
      await p.waitForTimeout(150);
      expect(await flaws(p), `${where} a ${width} px`).toEqual([]);
      if (width === 390) await shot(p, `b-${where}`);
    }
  };
  const inSheet = async (where, open) => {
    await open();
    await expect(sheet(p)).toBeVisible();
    await check(where);
    await sheet(p).getByRole("button", { name: "Cerrar" }).first().click();
    await expect(sheet(p)).toHaveCount(0);
  };
  const top = (name) => () => p.getByRole("banner").getByRole("button", { name }).click();
  await check("lista");
  await inSheet("quienve", () => p.getByRole("button", { name: /Quién ve qué/ }).click());
  await inSheet("editar", () => p.getByRole("button", { name: "Editar" }).first().click());
  await inSheet("perfil", top("Juan"));
  await inSheet("ocasiones", top("Ocasiones"));
  await inSheet("historial", top("Historial"));
  await inSheet("ayuda", top("Ayuda"));
  await p.getByRole("button", { name: "Eliminar" }).first().click();
  await check("eliminar");
  await tab(p, "Personas");
  await p.getByRole("button", { name: "Crear grupo" }).click();
  await p.getByLabel("Nombre").fill("Familia");
  await sheet(p).getByRole("button", { name: "Crear grupo" }).click();
  const gid = (await sheet(p).getByTestId("code").innerText()).replace("-", "");
  const aina = await person(browser, "Aina", `/?id=${gid}`);
  await aina.getByRole("button", { name: "Entrar en el grupo" }).click();
  await expect(p.getByRole("button", { name: /Sacar a Aina/ })).toBeVisible();
  await inSheet("grupo", async () => {});
  await check("personas");
  await tab(p, "Mi lista");
  await check("lista con selector");
  await p.getByRole("button", { name: "Añadir deseo" }).click();
  await inSheet("nuevo", async () => {});
  await tab(p, "Regalar");
  await inSheet("persona", () => p.getByRole("button", { name: "Añadir persona" }).click());
  await check("regalar");
  await tab(p, "Personas");
  await p.getByRole("button", { name: /Aina.*deseos/ }).click();
  await check("su lista");
});

test("pedir la lista a quien ya ve la mía: solo se abre si acepta, y con el usuario que ya tiene", async ({ browser }) => {
  const juan = await person(browser, "Juan");
  await tab(juan, "Personas");
  const id = (await juan.getByTestId("code").innerText()).replace("-", "");
  const aina = await person(browser, "Aina", `/?id=${id}`);
  await sheet(aina).getByRole("button", { name: "Ahora no" }).click();
  await sheet(aina).getByRole("button", { name: "Saltar" }).click();
  await tab(aina, "Mi lista");
  await aina.getByRole("button", { name: /Añadir (un )?deseo/ }).click();
  await aina.getByLabel("¿Qué es?").fill("Almohada");
  await aina.getByRole("button", { name: "Añadir a mi lista" }).click();
  await expect(sheet(aina)).toHaveCount(0);

  // Dentro de la app, sin mandar nada: le sale al momento y dice que no
  await juan.getByRole("button", { name: "Pedir la suya" }).click();
  const asked = aina.getByRole("region", { name: "Petición de Juan" });
  await expect(asked).toContainText("Juan quiere ver tu lista");
  expect(await flaws(aina)).toEqual([]);
  await shot(aina, "peticion");
  await asked.getByRole("button", { name: "Ahora no" }).click();
  await expect(asked).toHaveCount(0);

  // Otra vez, ahora avisando con el enlace. Retirarla la quita
  await juan.getByRole("button", { name: "Pedir la suya" }).click();
  await expect(asked).toBeVisible();
  await shot(juan, "pedida-fila");
  await juan.getByRole("button", { name: "Ya pedida" }).click();
  await sheet(juan).getByRole("button", { name: "Retirar la petición" }).click();
  await expect(asked).toHaveCount(0);
  await juan.getByRole("button", { name: "Pedir la suya" }).click();
  await juan.getByRole("button", { name: "Ya pedida" }).click();
  const wa = await sheet(juan).getByRole("link", { name: "Mandar por WhatsApp" }).getAttribute("href");
  const link = decodeURIComponent(wa).match(/\/\?id=\w+&ver=1$/)[0];
  expect(await flaws(juan)).toEqual([]);
  await shot(juan, "pedida");
  await sheet(juan).getByRole("button", { name: "Cerrar" }).click();

  // Sin sesión en ese navegador: ofrece entrar, no crear otro usuario. Y dice que sí
  const other = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  await other.goto(link);
  await expect(other.getByText("Entra en Wishy")).toBeVisible();
  await expect(other.getByText(/quiere ver tu lista/)).toBeVisible();
  await other.getByLabel("Usuario").fill(`Aina ${run}`);
  await other.getByLabel(/PIN/).fill("482913");
  await other.getByRole("button", { name: "Entrar", exact: true }).click();
  await sheet(other).getByRole("button", { name: "Sí, que la vea" }).click();
  await juan.getByRole("button", { name: /Aina.*1 deseo/ }).click();
  await expect(juan.getByText("Almohada", { exact: true })).toBeVisible();
  await expect(juan.getByRole("button", { name: "Pedir la suya" })).toHaveCount(0);
  await expect(asked).toHaveCount(0);

  // Un segundo enlace no vuelve a preguntar lo ya contestado
  await other.goto(link);
  await expect(sheet(other)).toContainText("Juan ya ve tu lista");
});

test("pedir la lista dentro de la app y aceptar", async ({ browser }) => {
  const juan = await person(browser, "Juan");
  await tab(juan, "Personas");
  const id = (await juan.getByTestId("code").innerText()).replace("-", "");
  const aina = await person(browser, "Aina", `/?id=${id}`);
  await sheet(aina).getByRole("button", { name: "Ahora no" }).click();
  await sheet(aina).getByRole("button", { name: "Saltar" }).click();
  await juan.getByRole("button", { name: "Pedir la suya" }).click();
  await aina.reload(); // la petición espera aunque no tenga la app abierta
  await aina.getByRole("region", { name: "Petición de Juan" }).getByRole("button", { name: "Sí, que la vea" }).click();
  await expect(juan.getByRole("button", { name: /Aina.*0 deseos/ })).toBeVisible();
  await expect(aina.getByRole("region", { name: "Petición de Juan" })).toHaveCount(0);
});

test("precio desde el enlace y resumen de regalos", async ({ browser }) => {
  const juan = await person(browser, "Juan");
  let price = 54;
  await juan.route("**/api/preview**", (r) => r.fulfill({ json: { title: "Almohada", image: "", price } }));
  await juan.getByRole("button", { name: /Añadir (un )?deseo/ }).click();
  const field = juan.getByLabel("Precio €");
  const link = async (url) => { await juan.getByLabel("Enlace").fill(url); await juan.getByLabel("Enlace").blur(); };
  await link("tienda.es/a");
  await expect(field).toHaveValue("54");
  await expect(sheet(juan).getByText(/Precio de la tienda/)).toBeVisible();
  await shot(juan, "precio");
  price = 60; // otro enlace: cambia el de la tienda
  await link("tienda.es/b");
  await expect(field).toHaveValue("60");
  await field.fill("20"); // el que escribo yo no se toca
  await link("tienda.es/c");
  await expect(sheet(juan).getByText(/Buscando/)).toHaveCount(0);
  await expect(field).toHaveValue("20");
  price = null; // si la tienda no lo da, se queda vacío
  await field.fill("");
  await link("tienda.es/d");
  await expect(sheet(juan).getByText(/Buscando/)).toHaveCount(0);
  await expect(field).toHaveValue("");
  await sheet(juan).getByRole("button", { name: "Cerrar" }).click();

  await tab(juan, "Regalar");
  for (const name of ["Mamá", "Papá"]) {
    await juan.getByRole("button", { name: "Añadir persona" }).click();
    await juan.getByLabel("Nombre").fill(name);
    await sheet(juan).getByRole("button", { name: "Guardar" }).click();
    await expect(sheet(juan)).toHaveCount(0);
  }
  const sum = juan.getByTestId("summary");
  await expect(sum).toContainText("Sin nada todavíaMamá y Papá");
  const dad = juan.getByRole("region", { name: "Papá" });
  await dad.getByRole("button", { name: "＋ Idea" }).click();
  await juan.getByLabel("¿Qué es?").fill("Whisky");
  await field.fill("43");
  await juan.getByRole("button", { name: "Guardar idea" }).click();
  await expect(sum).toContainText("Solo hay ideasPapá");
  await expect(sum).toContainText("Comprado0 €");
  await dad.getByLabel("Comprado").check();
  await expect(sum).toContainText("Comprado43 €");
  await expect(sum).toContainText("Ya compradoPapá");
  expect(await flaws(juan)).toEqual([]);
  await shot(juan, "resumen");
  await juan.reload();
  await tab(juan, "Regalar");
  await expect(sum).toContainText("Comprado43 €");
  await dad.getByRole("button", { name: "Marcar regalada" }).click(); // entregada: sigue contando estas fiestas
  await expect(dad.getByText(/Regalada/)).toBeVisible();
  await expect(sum).toContainText("Comprado43 €");

  // Lo pillado de la lista de otra persona
  await tab(juan, "Personas");
  const id = (await juan.getByTestId("code").innerText()).replace("-", "");
  const aina = await person(browser, "Aina", `/?id=${id}`);
  await sheet(aina).getByRole("button", { name: "Sí, que la vea" }).click();
  await sheet(aina).getByRole("button", { name: "Saltar" }).click();
  await tab(aina, "Mi lista");
  await addWish(aina, "Libro", { price: 20 });
  await juan.getByRole("button", { name: /Aina.*1 deseo/ }).click();
  await juan.getByRole("button", { name: "¡Lo pillo!" }).click();
  await tab(juan, "Regalar");
  await expect(sum).toContainText("Por comprar20 €");
  await juan.getByTestId("gift").getByLabel("Comprado").check();
  await expect(sum).toContainText("Comprado63 €");
  await expect(sum).toContainText("Por comprar0 €");
  await tab(aina, "Regalar");
  await expect(aina.getByTestId("summary")).not.toContainText("Libro");
  expect(errors).toEqual([]);
});
