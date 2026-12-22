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
const run = Math.random().toString(36).slice(2, 8);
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
  p.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  await p.goto(path);
  const create = p.getByRole("button", { name: "Crear usuario", exact: true });
  if (path === "/") await p.getByRole("button", { name: "Es mi primera vez" }).click();
  await p.getByLabel("Usuario").fill(`${name} ${run}`);
  await p.getByLabel(/PIN/).fill("482913");
  await create.click();
  if (path === "/") await rename(p, name);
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

test("importar la lista de pareja, conectarse y conservar lo pillado", async ({ browser }) => {
  await Promise.all([forget("claims/p1"), forget("claims/p2")]);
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
  await expect(juan.getByRole("region")).toHaveCount(1);
  await expect(juan.getByRole("region", { name: "Reyes" })).toContainText("Pendientes");
  expect(errors).toEqual([]);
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
  await papa.getByRole("button", { name: "Buscar" }).click();
  await papa.getByRole("button", { name: "Entrar en el grupo" }).click();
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
