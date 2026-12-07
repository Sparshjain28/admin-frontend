import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";

it("bypasses private upload and API requests and removes the prior app cache", async () => {
  const origin = "https://admin.finonest.com";
  const listeners = new Map();
  const remove = vi.fn();
  const claim = vi.fn();
  runInNewContext(readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8"), {
    URL,
    self: {
      location: { origin },
      addEventListener: (name: string, handler: unknown) => listeners.set(name, handler),
      clients: { claim },
    },
    caches: { keys: async () => ["finonest-pwa-v5", "finonest-pwa-v6"], delete: remove },
  });
  for (const path of ["/uploads/profile-photos/test.png", "/api/uploads/profile-photos/test.png", "/api/auth/profile"]) {
    const respondWith = vi.fn();
    listeners.get("fetch")({ request: { method: "GET", url: origin + path }, respondWith });
    expect(respondWith).not.toHaveBeenCalled();
  }
  const waitUntil = vi.fn();
  listeners.get("activate")({ waitUntil });
  await waitUntil.mock.calls[0][0];
  expect(remove).toHaveBeenCalledExactlyOnceWith("finonest-pwa-v5");
  expect(claim).toHaveBeenCalledOnce();
});
