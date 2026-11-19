import "@testing-library/jest-dom/vitest";

// Browser-only shims; tests that run in plain Node (e.g. file generation) skip them.
if (typeof window !== "undefined") {
  Object.defineProperty(window, "scrollTo", {
    writable: true,
    value: () => {},
  });

  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => {},
    }),
  });
}

// Tests never reach the internet: the market-rate API answers with fixed quotes.
if (typeof globalThis.fetch === "function") {
  const original = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.includes("economia.awesomeapi.com.br")) {
      return new Response(JSON.stringify({ USDBRL: { bid: "5.80", create_date: "2026-11-18 19:00:00" }, EURBRL: { bid: "6.40", create_date: "2026-11-18 19:00:00" } }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return original(input, init);
  }) as typeof fetch;
}
