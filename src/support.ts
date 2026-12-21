type SupportConfig = {
  paypal?: string;
  mercadoPago?: string;
  sponsors?: string;
};

export function supportLinks(config: SupportConfig) {
  const providers = [
    {
      name: "Mercado Pago",
      detail: "Chile · CLP",
      url: config.mercadoPago ?? "https://link.mercadopago.cl/miguemarchant",
      accepts: ({ hostname, pathname }: URL) =>
        ["mpago.la", "link.mercadopago.cl"].includes(hostname) ||
        (["mercadopago.cl", "www.mercadopago.cl"].includes(hostname) &&
          /^\/(link|checkout|subscriptions)\/.+/.test(pathname)),
    },
    {
      name: "PayPal",
      detail: "Internacional",
      url: config.paypal,
      accepts: ({ hostname, pathname }: URL) =>
        ["paypal.me", "www.paypal.me"].includes(hostname) ||
        (["paypal.com", "www.paypal.com"].includes(hostname) &&
          /^\/paypalme\/.+/i.test(pathname)),
    },
    {
      name: "GitHub Sponsors",
      detail: "Código abierto",
      url: config.sponsors,
      accepts: ({ hostname, pathname }: URL) =>
        hostname === "github.com" && /^\/sponsors\/[\w-]+\/?$/.test(pathname),
    },
  ];
  return providers.flatMap(({ name, detail, url, accepts }) => {
    if (!url) return [];
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return [];
    }
    if (
      parsed.protocol !== "https:" ||
      parsed.username ||
      parsed.password ||
      parsed.port ||
      parsed.pathname === "/" ||
      !accepts(parsed)
    )
      return [];
    return [{ name, detail, href: parsed.href }];
  });
}
