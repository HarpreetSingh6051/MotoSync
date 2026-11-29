import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import ts from "typescript";
function compile(path) {
  return ts.transpileModule(
    readFileSync(new URL(path, import.meta.url), "utf8"),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
}
function storage(platform, browser = false) {
  const items = new Map(),
    calls = [];
  const context = {
    exports: {},
    ...(browser ? { window: {} } : {}),
    require: (name) =>
      name === "react-native"
        ? { Platform: { OS: platform } }
        : {
            __esModule: true,
            default: {
              getItem: async (k) => {
                calls.push("get");
                return items.get(k) || null;
              },
              setItem: async (k, v) => {
                calls.push("set");
                items.set(k, v);
              },
              removeItem: async (k) => {
                calls.push("remove");
                items.delete(k);
              },
            },
          },
  };
  vm.runInNewContext(compile("../lib/sessionStorage.ts"), context);
  return { storage: context.exports.sessionStorage, calls };
}
test("web static rendering never touches browser storage", async () => {
  const c = storage("web");
  await c.storage.setItem("session", "token");
  assert.equal(await c.storage.getItem("session"), null);
  await c.storage.removeItem("session");
  assert.equal(c.calls.length, 0);
});
test("native storage persists without a browser window", async () => {
  for (const platform of ["android", "ios"]) {
    const c = storage(platform);
    await c.storage.setItem("session", "token");
    assert.equal(await c.storage.getItem("session"), "token");
    await c.storage.removeItem("session");
    assert.equal(await c.storage.getItem("session"), null);
  }
});
test("browser storage persists normally", async () => {
  const c = storage("web", true);
  await c.storage.setItem("session", "token");
  assert.equal(await c.storage.getItem("session"), "token");
});
test("missing API configuration never falls through to production", () => {
  const context = { exports: {}, process: { env: {} } };
  vm.runInNewContext(compile("../lib/environment.ts"), context);
  assert.throws(
    () => context.exports.apiUrl("/rider/me"),
    /EXPO_PUBLIC_API_BASE_URL/,
  );
});
test("API paths use the configured environment", () => {
  const context = {
    exports: {},
    process: {
      env: { EXPO_PUBLIC_API_BASE_URL: "http://localhost:4000/api/v1/" },
    },
  };
  vm.runInNewContext(compile("../lib/environment.ts"), context);
  assert.equal(
    context.exports.apiUrl("/rider/me"),
    "http://localhost:4000/api/v1/rider/me",
  );
});
