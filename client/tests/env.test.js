import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseClientEnv } from "../src/config/env.schema.js";

describe("Client Environment Validation (src/config/env.schema.js)", () => {
  const validBase = {
    VITE_API_URL: "http://localhost:3000/api/v1",
  };

  it("applies safe defaults for optional fields (MODE and VITE_APP_NAME)", () => {
    const result = parseClientEnv(validBase);
    assert.equal(result.ok, true);
    assert.equal(result.data.MODE, "development");
    assert.equal(result.data.VITE_APP_NAME, "Cadence");
    assert.equal(result.data.VITE_API_URL, "http://localhost:3000/api/v1");
  });

  it("trims VITE_APP_NAME and strips trailing slashes from VITE_API_URL", () => {
    const result = parseClientEnv({
      MODE: "production",
      VITE_APP_NAME: "  Cadence Study  ",
      VITE_API_URL: "https://api.cadence.app/api/v1///",
    });
    assert.equal(result.ok, true);
    assert.equal(result.data.MODE, "production");
    assert.equal(result.data.VITE_APP_NAME, "Cadence Study");
    assert.equal(result.data.VITE_API_URL, "https://api.cadence.app/api/v1");
  });

  it("fails fast when VITE_API_URL is missing or uses a non-HTTP protocol", () => {
    const missingResult = parseClientEnv({});
    assert.equal(missingResult.ok, false);
    assert.match(missingResult.errorMessage, /VITE_API_URL/);

    const ftpResult = parseClientEnv({ VITE_API_URL: "ftp://localhost:3000" });
    assert.equal(ftpResult.ok, false);
    assert.match(ftpResult.errorMessage, /http:\/\/ or https:\/\//);
  });

  it("lists all invalid variables at once in a single checklist", () => {
    const result = parseClientEnv({
      MODE: "invalid-mode",
      VITE_APP_NAME: "   ",
      VITE_API_URL: "not-a-url",
    });
    assert.equal(result.ok, false);
    assert.match(result.errorMessage, /MODE/);
    assert.match(result.errorMessage, /VITE_APP_NAME/);
    assert.match(result.errorMessage, /VITE_API_URL/);
  });

  it("returns a frozen, read-only env object", () => {
    const result = parseClientEnv(validBase);
    assert.equal(result.ok, true);
    assert.equal(Object.isFrozen(result.data), true);
    assert.throws(() => {
      result.data.VITE_API_URL = "http://evil.example.com";
    }, TypeError);
  });
});
