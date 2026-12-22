// Una ventana que se deja abierta no se entera de que hay versión nueva: se mira al volver a ella
const MAIN = /\/assets\/index-[\w-]+\.js/;
const current = document.querySelector('script[type="module"][src*="/assets/"]')?.getAttribute("src");
let last = 0;

async function check() {
  if (document.visibilityState !== "visible" || Date.now() - last < 60_000) return;
  last = Date.now();
  const latest = await fetch("/", { cache: "no-store" }).then((r) => (r.ok ? r.text() : "")).then((t) => t.match(MAIN)?.[0], () => null);
  if (!latest || latest === current || sessionStorage.getItem("updated") === latest) return;
  // Con una ventana abierta o algo a medio escribir no se recarga: se volverá a mirar después
  const busy = document.querySelector('[role="dialog"]') || [...document.querySelectorAll("input, textarea")].some((i) => i.value);
  if (busy) return;
  // Mientras se publica, la página nueva puede llegar antes que su código: sin él saldría en blanco
  const ready = await fetch(latest, { method: "HEAD", cache: "no-store" }).then((r) => r.ok, () => false);
  if (!ready) return;
  sessionStorage.setItem("updated", latest);
  location.reload();
}

export function keepUpdated() {
  sessionStorage.removeItem("retry"); // ha arrancado bien: ver index.html
  if (!current) return; // en local no hace falta
  addEventListener("focus", check);
  document.addEventListener("visibilitychange", check);
}
