import { test } from "node:test";
import assert from "node:assert/strict";
import { supportLinks } from "../src/support.ts";

test("Papira offers only Mercado Pago by default and accepts an explicit opt-out", () => {
  assert.deepEqual(supportLinks({}), [
    {
      name: "Mercado Pago",
      detail: "Chile · CLP",
      href: "https://link.mercadopago.cl/miguemarchant",
    },
  ]);
  assert.deepEqual(supportLinks({ mercadoPago: "" }), []);
});

test("support providers can be overridden independently", () => {
  const paypal = "https://paypal.me/PapiraExample";
  const mercadoPago = "https://mpago.la/example";
  const sponsors = "https://github.com/sponsors/PapiraExample";
  assert.deepEqual(
    supportLinks({ paypal, mercadoPago, sponsors }).map((p) => p.href),
    [mercadoPago, paypal, sponsors],
  );
  assert.deepEqual(
    supportLinks({ paypal, mercadoPago: "", sponsors: "bad link" }).map(
      (p) => p.href,
    ),
    [paypal],
  );
  for (const url of [
    "https://link.mercadopago.cl/example",
    "https://www.mercadopago.cl/link/example",
    "https://www.mercadopago.cl/checkout/v1/redirect?pref_id=example",
  ])
    assert.equal(supportLinks({ mercadoPago: url })[0].href, url);
});

test("support links reject unrelated domains, credentials and insecure URLs", () => {
  for (const paypal of [
    "javascript:alert(1)",
    "http://paypal.me/example",
    "https://paypal.me",
    "https://paypal.me.example.com/name",
    "https://example.com@paypal.me/name",
    "https://paypal.me:1234/example",
    "https://www.paypal.com/other",
  ])
    assert.deepEqual(supportLinks({ paypal, mercadoPago: "" }), []);
  assert.deepEqual(
    supportLinks({
      mercadoPago: "https://mpago.la.example.com/name",
      sponsors: "https://github.com/PapiraExample",
    }),
    [],
  );
});
