// Precio en euros de la ficha de un producto, tal y como lo publica la tienda para los buscadores.
export function toNumber(raw) {
  let s = String(raw ?? "").replace(/[^\d.,]/g, "");
  const dot = s.lastIndexOf("."), comma = s.lastIndexOf(",");
  if (dot >= 0 && comma >= 0) s = dot > comma ? s.replace(/,/g, "") : s.replace(/\./g, "").replace(",", ".");
  else if (comma >= 0) s = /,\d{3}$/.test(s) && !/^0,/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, "");
  const n = Number(s);
  return s && n > 0 && n < 1e6 ? Math.round(n * 100) / 100 : null;
}

const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const isA = (o, re) => list(o?.["@type"]).some((t) => re.test(t));

function offerPrices(offers) {
  return list(offers).flatMap((o) => {
    const spec = list(o.priceSpecification)[0] || {};
    const currency = o.priceCurrency || spec.priceCurrency || "EUR";
    if (currency !== "EUR") return [];
    const own = toNumber(o.lowPrice ?? o.price ?? spec.price);
    return own ? [own] : offerPrices(o.offers);
  });
}

// El primer producto de la página; no se entra en listas de «productos relacionados»
function products(node, depth = 0) {
  if (!node || typeof node !== "object" || depth > 4) return [];
  if (Array.isArray(node)) return node.flatMap((n) => products(n, depth + 1));
  if (isA(node, /^(Product|ProductGroup|IndividualProduct)$/)) return [node];
  if (isA(node, /ItemList/)) return [];
  return [...products(node["@graph"], depth + 1), ...products(node.mainEntity, depth + 1)];
}

export function priceOf(html) {
  for (const [, raw] of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try {
      data = JSON.parse(raw.replace(/^\s*(<!--|\/\/<!\[CDATA\[)|(-->|\/\/\]\]>)\s*$/g, "").replace(/[\u0000-\u001f]+/g, " "));
    } catch {
      continue;
    }
    for (const p of products(data)) {
      const prices = [...offerPrices(p.offers), ...list(p.hasVariant).flatMap((v) => offerPrices(v.offers))];
      if (prices.length) return Math.min(...prices); // con varias tallas o tamaños, el «desde»
    }
  }
  const meta = (names) => {
    for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
      const key = tag.match(/(?:property|name|itemprop)=["']([^"']+)["']/i)?.[1];
      if (names.includes(key?.toLowerCase())) return tag.match(/content=["']([^"']*)["']/i)?.[1];
    }
  };
  const currency = meta(["product:price:currency", "og:price:currency", "pricecurrency"]);
  if (currency && currency.toUpperCase() !== "EUR") return null;
  // Amazon no publica ficha: el precio de la opción elegida va en sus propios datos
  const amazon = html.match(/"displayPrice":"[^"]*€[^"]*","priceAmount":([\d.]+)/);
  if (amazon) return toNumber(amazon[1]);
  return toNumber(meta(["product:sale_price:amount", "product:price:amount", "og:price:amount", "price"]));
}
