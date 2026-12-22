import { describe, expect, it } from "vitest";
import { priceOf, toNumber } from "../api/_price.js";

const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o)}</script>`;
const product = (offers) => ({ "@type": "Product", name: "X", offers });

describe("precio desde el enlace", () => {
  it("entiende las formas de escribirlo", () => {
    const cases = { "54": 54, "19.99": 19.99, "19,99 €": 19.99, "1.299,00": 1299, "1,299.00": 1299, "1.299.000": null, "0": null, "": null, "0 ": null };
    for (const [raw, n] of Object.entries(cases)) expect(toNumber(raw), raw).toBe(n);
    expect(toNumber(undefined)).toBe(null);
  });
  it("lee la ficha del producto y no los relacionados", () => {
    expect(priceOf(ld({ "@type": "ItemList", itemListElement: [product({ price: 5 })] }) + ld(product({ price: "54.00", priceCurrency: "EUR" })))).toBe(54);
    expect(priceOf(ld({ "@graph": [{ "@type": "WebPage" }, product([{ price: 64 }, { price: 54 }])] }))).toBe(54);
    expect(priceOf(ld(product({ "@type": "AggregateOffer", lowPrice: "30,50", highPrice: 60 })))).toBe(30.5);
    expect(priceOf(ld(product({ priceSpecification: [{ price: 12, priceCurrency: "EUR" }] })))).toBe(12);
    expect(priceOf(ld({ "@type": "ProductGroup", hasVariant: [product({ price: 20 }), product({ price: 18 })] }))).toBe(18);
  });
  it("si no está en euros o no hay ficha, no se inventa nada", () => {
    expect(priceOf(ld(product({ price: 54, priceCurrency: "USD" })))).toBe(null);
    expect(priceOf("<title>Tienda</title><p>Desde 9,99 €</p>")).toBe(null);
    expect(priceOf('<script type="application/ld+json">{roto</script>')).toBe(null);
  });
  it("Amazon: la opción elegida, y solo en euros", () => {
    expect(priceOf('{"displayPrice":"59,00 €","priceAmount":59.00,"currencySymbol":"€"} {"displayPrice":"20,00 €","priceAmount":20.00}')).toBe(59);
    expect(priceOf('{"displayPrice":"$59.00","priceAmount":59.00,"currencySymbol":"$"}')).toBe(null);
  });
  it("sin ficha, usa las etiquetas de la página", () => {
    expect(priceOf('<meta content="47.90" property="product:price:amount"><meta property="product:price:currency" content="EUR">')).toBe(47.9);
    expect(priceOf('<meta property="og:price:amount" content="47.90"><meta property="og:price:currency" content="GBP">')).toBe(null);
  });
});
