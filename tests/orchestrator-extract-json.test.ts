import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { extractJsonObject } from "../packages/orchestrator/src/grok.ts";

describe("extractJsonObject", () => {
  it("parses a clean JSON object", () => {
    assert.deepEqual(extractJsonObject('{"verdict":"build","score":78}'), {
      verdict: "build",
      score: 78,
    });
  });

  it("tolerates leading and trailing whitespace", () => {
    assert.deepEqual(extractJsonObject('\n\n  {"a":1}  \n'), { a: 1 });
  });

  it("unwraps a ```json fence", () => {
    assert.deepEqual(
      extractJsonObject('```json\n{"idea":"sidebar-only app","searchQueries":["a","b"]}\n```'),
      { idea: "sidebar-only app", searchQueries: ["a", "b"] },
    );
  });

  it("unwraps a bare ``` fence", () => {
    assert.deepEqual(extractJsonObject("```\n{\"a\":[1,2,3]}\n```"), { a: [1, 2, 3] });
  });

  it("unwraps a fence buried in prose on both sides", () => {
    assert.deepEqual(
      extractJsonObject('Here is the analysis:\n```json\n{"score":42}\n```\nLet me know!'),
      { score: 42 },
    );
  });

  it("recovers an object preceded by prose, with no fence", () => {
    assert.deepEqual(extractJsonObject('Sure thing. {"verdict":"risky","score":51}'), {
      verdict: "risky",
      score: 51,
    });
  });

  it("recovers by balancing braces and ignores trailing prose", () => {
    assert.deepEqual(
      extractJsonObject('{"a":{"b":{"c":1}},"d":2} — hope that helps!'),
      { a: { b: { c: 1 } }, d: 2 },
    );
  });

  it("does not stop at a brace that lives inside a string", () => {
    assert.deepEqual(
      extractJsonObject('Result: {"tagline":"} not the end {","score":9} trailing'),
      { tagline: "} not the end {", score: 9 },
    );
  });

  it("handles an escaped quote before a closing brace", () => {
    assert.deepEqual(
      extractJsonObject('{"name":"the \\"only sidebars\\" app"} done'),
      { name: 'the "only sidebars" app' },
    );
  });

  it("throws when the object is never closed", () => {
    assert.throws(
      () => extractJsonObject('{"verdict":"build","score":'),
      /unterminated JSON object in response/,
    );
  });

  it("throws when there is no object at all", () => {
    assert.throws(
      () => extractJsonObject("I could not complete that request."),
      /no JSON object found in response/,
    );
  });
});
