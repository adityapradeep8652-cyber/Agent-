import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { getClientConfig } from "../src/lib/pinterest";
import type { Db } from "../src/lib/types";

type Stored = Db["pinterestAppConfig"];

function stored(overrides: Partial<Stored> = {}): Stored {
  return {
    mode: "",
    appId: "",
    appSecretEnc: "",
    redirectUri: "",
    scopes: [],
    ...overrides,
  };
}

const ENV_KEYS = ["PINTEREST_MODE", "PINTEREST_APP_ID", "PINTEREST_APP_SECRET", "PINTEREST_REDIRECT_URI"];
const savedEnv = new Map(ENV_KEYS.map((k) => [k, process.env[k]]));

afterEach(() => {
  for (const k of ENV_KEYS) {
    const v = savedEnv.get(k);
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe("getClientConfig demo-off rule", () => {
  it("no credentials anywhere → mock (demo)", () => {
    delete process.env.PINTEREST_MODE;
    delete process.env.PINTEREST_APP_ID;
    assert.equal(getClientConfig(stored()).mode, "mock");
  });

  it("saved App ID with Auto mode → sandbox, never demo", () => {
    delete process.env.PINTEREST_MODE;
    delete process.env.PINTEREST_APP_ID;
    assert.equal(getClientConfig(stored({ appId: "1234567890" })).mode, "sandbox");
  });

  it("env App ID with Auto mode → sandbox", () => {
    delete process.env.PINTEREST_MODE;
    process.env.PINTEREST_APP_ID = "env-app-1";
    assert.equal(getClientConfig(stored()).mode, "sandbox");
  });

  it("explicit saved Live/Mock always wins", () => {
    delete process.env.PINTEREST_MODE;
    assert.equal(getClientConfig(stored({ mode: "live", appId: "1" })).mode, "live");
    assert.equal(getClientConfig(stored({ mode: "mock", appId: "1" })).mode, "mock");
  });

  it("explicit env Live wins over Auto even without saved App ID", () => {
    process.env.PINTEREST_MODE = "live";
    delete process.env.PINTEREST_APP_ID;
    assert.equal(getClientConfig(stored()).mode, "live");
  });
});
