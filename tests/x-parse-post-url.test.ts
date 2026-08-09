import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parsePostUrl } from "../packages/x/src/index.ts";

// parsePostUrl is the front door of the whole pipeline: everything a user can
// paste into the intake box lands here first, and a wrong answer means we
// either forge the wrong post or reject a perfectly good one.
describe("parsePostUrl", () => {
  it("pulls the id out of a canonical x.com status url", () => {
    assert.equal(
      parsePostUrl("https://x.com/brian_lovin/status/2085516343911305301"),
      "2085516343911305301",
    );
  });

  it("accepts the legacy twitter.com host", () => {
    assert.equal(
      parsePostUrl("https://twitter.com/iamnotstatic/status/2081017285829861502"),
      "2081017285829861502",
    );
  });

  it("accepts the mobile. and www. subdomains", () => {
    assert.equal(
      parsePostUrl("https://mobile.twitter.com/sockspuns/status/2082320971848208688"),
      "2082320971848208688",
    );
    assert.equal(
      parsePostUrl("https://www.x.com/AtRealBen/status/2080775894235480461"),
      "2080775894235480461",
    );
  });

  it("survives share-tracking query strings", () => {
    assert.equal(
      parsePostUrl("https://x.com/brian_lovin/status/2085516343911305301?s=20&t=Kf9dQ"),
      "2085516343911305301",
    );
  });

  it("survives trailing path segments and the /statuses/ spelling", () => {
    assert.equal(
      parsePostUrl("https://x.com/someone/status/2085516343911305301/photo/1"),
      "2085516343911305301",
    );
    assert.equal(
      parsePostUrl("https://x.com/someone/statuses/2085516343911305301"),
      "2085516343911305301",
    );
  });

  it("accepts a scheme-less url and trims surrounding whitespace", () => {
    assert.equal(parsePostUrl("x.com/someone/status/2085516343911305301"), "2085516343911305301");
    assert.equal(
      parsePostUrl("  https://x.com/someone/status/2085516343911305301  "),
      "2085516343911305301",
    );
  });

  it("accepts a bare numeric id", () => {
    assert.equal(parsePostUrl("2085516343911305301"), "2085516343911305301");
  });

  it("rejects a profile url with no status segment", () => {
    assert.equal(parsePostUrl("https://x.com/brian_lovin"), null);
  });

  it("rejects a look-alike host", () => {
    assert.equal(parsePostUrl("https://notx.com/a/status/2085516343911305301"), null);
    assert.equal(parsePostUrl("https://example.com/a/status/2085516343911305301"), null);
  });

  it("rejects an id too short to be a snowflake", () => {
    assert.equal(parsePostUrl("1234"), null);
  });

  it("rejects empty and junk input", () => {
    assert.equal(parsePostUrl(""), null);
    assert.equal(parsePostUrl("   "), null);
    assert.equal(parsePostUrl("someone should build an app"), null);
    assert.equal(parsePostUrl("https://"), null);
  });
});
