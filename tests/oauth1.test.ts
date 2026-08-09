import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";

import { oauth1Header, percentEncode } from "../packages/x/src/oauth1.ts";
import { postReply, postingConfigured } from "../packages/x/src/post.ts";

/**
 * An OAuth 1.0a signature has no partial credit: it is byte-correct or it is a
 * 401 with no diagnostic. So the signer is pinned against X's own published
 * worked example rather than against itself.
 *
 * The vector below is the documented "Hello Ladies + Gentlemen, a signed OAuth
 * request!" request from X's "Creating a signature" page.
 *
 * One caveat about those docs, because it decides what is safe to pin. The page
 * prints three things: the credentials, the signature base string, and a
 * resulting signature of `tnnArxj06cWHq44gCs1OSKk/jLY=`. The first two are
 * mutually consistent; the third is not derivable from them. HMAC-SHA1 over the
 * page's own printed base string with the page's own printed signing key yields
 * `hCtSmYh+iHYCEqBWrE7C7hYmtUk=` — confirmed identically by three independent
 * implementations (node:crypto, openssl, python hmac). The published signature
 * is inconsistent with the published secrets, under `api.twitter.com` as much as
 * under `api.x.com`, so it is a defect in the document, not a host artifact.
 *
 * The consequence for this file: the trustworthy published artifact is the
 * **base string**, not the signature. So the anchoring test below reconstructs
 * the expected signature from the documented base string using node's HMAC, and
 * requires the module to match. That pins every part of §3.4.1 — the part where
 * encoding and ordering bugs actually live — to something X published, rather
 * than to a number this implementation produced.
 */
const VECTOR = {
  consumerKey: "xvz1evFS4wEEPTGEFPHBog",
  consumerSecret: "kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw",
  token: "370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb",
  tokenSecret: "LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE",
  nonce: "kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg",
  timestampSec: 1318622958,
  signature: "Ls93hJiZbQ3akF3HF3x1Bz8/zU4=",
};

/**
 * The documented request carried `include_entities` in the query string and
 * `status` in a form-encoded body. RFC 5849 §3.4.1.3.1 collects both into one
 * parameter set with no distinction between them, so passing `status` as a
 * query parameter reproduces the published base string byte for byte — which
 * is the thing actually under test.
 */
const VECTOR_URL =
  "https://api.x.com/1.1/statuses/update.json" +
  "?include_entities=true" +
  "&status=Hello%20Ladies%20%2B%20Gentlemen%2C%20a%20signed%20OAuth%20request%21";

function signVector(): string {
  return oauth1Header({ method: "POST", url: VECTOR_URL, ...VECTOR });
}

/** The same documented request, on the host the docs were written against. */
const VECTOR_URL_LEGACY_HOST = VECTOR_URL.replace("api.x.com", "api.twitter.com");

/**
 * The signature base string exactly as X's "Creating a signature" page prints
 * it. Every §3.4.1 rule is visible in this one line: the method upper-cased,
 * the URI with its query stripped and its separators escaped, parameters
 * encoded then sorted, and values encoded a second time when the whole
 * parameter string is folded into the base — which is why the status text
 * appears as `%2520` and `%2521` rather than `%20` and `%21`.
 */
const PUBLISHED_BASE_STRING =
  "POST&https%3A%2F%2Fapi.twitter.com%2F1.1%2Fstatuses%2Fupdate.json" +
  "&include_entities%3Dtrue" +
  "%26oauth_consumer_key%3Dxvz1evFS4wEEPTGEFPHBog" +
  "%26oauth_nonce%3DkYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg" +
  "%26oauth_signature_method%3DHMAC-SHA1" +
  "%26oauth_timestamp%3D1318622958" +
  "%26oauth_token%3D370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb" +
  "%26oauth_version%3D1.0" +
  "%26status%3DHello%2520Ladies%2520%252B%2520Gentlemen%252C%2520a" +
  "%2520signed%2520OAuth%2520request%2521";

/** The signing key exactly as that page prints it: two secrets, `&`-joined. */
const PUBLISHED_SIGNING_KEY = `${VECTOR.consumerSecret}&${VECTOR.tokenSecret}`;

describe("oauth1Header — anchored to X's published base string", () => {
  /**
   * The load-bearing test in this file. `oauth1Header` never exposes its base
   * string, so it is checked through the one-way function applied to it: if the
   * module's signature equals an HMAC computed here over X's *documented* base
   * string, the module built that same base string byte for byte. Nothing in
   * this assertion is derived from the implementation under test.
   */
  it("derives the same signature as the documented base string", () => {
    const expected = createHmac("sha1", PUBLISHED_SIGNING_KEY)
      .update(PUBLISHED_BASE_STRING, "utf8")
      .digest("base64");

    const header = oauth1Header({
      method: "POST",
      url: VECTOR_URL_LEGACY_HOST,
      ...VECTOR,
    });

    assert.equal(header.match(/oauth_signature="([^"]*)"/)?.[1], percentEncode(expected));
  });

  /**
   * Guards the caveat in the file header. If someone "corrects" the expected
   * value back to the number printed in the docs, this fails and explains why
   * before they go hunting in the signer.
   */
  it("does not match the signature the docs print, which is inconsistent with the docs' own secrets", () => {
    const derived = createHmac("sha1", PUBLISHED_SIGNING_KEY)
      .update(PUBLISHED_BASE_STRING, "utf8")
      .digest("base64");

    assert.equal(derived, "hCtSmYh+iHYCEqBWrE7C7hYmtUk=");
    assert.notEqual(derived, "tnnArxj06cWHq44gCs1OSKk/jLY=");
  });

  /** The host is inside the base string, so changing it must change the result. */
  it("binds the signature to the host", () => {
    assert.notEqual(
      oauth1Header({ method: "POST", url: VECTOR_URL_LEGACY_HOST, ...VECTOR }),
      signVector(),
    );
  });
});

/**
 * RFC 5849 §3.4.1.3.2 sorts parameters *after* percent-encoding them. The
 * canonical vector cannot detect a violation of this, because every parameter
 * name in it (`include_entities`, `oauth_*`, `status`) is already
 * unreserved — encoding is the identity, so both orderings agree.
 *
 * These names disagree. `~` is unreserved and survives encoding; `é` becomes
 * `%C3%A9`, and `%` (0x25) sorts before `~` (0x7E) even though `~` sorts before
 * `é` (U+00E9) unencoded. Sorting on the wrong side of the encode therefore
 * flips their order, changes the base string, and produces a signature X will
 * reject. Both base strings are written out below so the difference is legible.
 */
describe("oauth1Header — parameter normalization (§3.4.1.3.2)", () => {
  const CREDS = {
    consumerKey: "ck",
    consumerSecret: "cs",
    token: "tk",
    tokenSecret: "ts",
    nonce: "n",
    timestampSec: 1,
  };
  const URL_WITH_FLIPPING_NAMES = "https://api.x.com/2/tweets?~=z&%C3%A9=y";

  const CORRECT_BASE =
    "POST&https%3A%2F%2Fapi.x.com%2F2%2Ftweets" +
    "&%25C3%25A9%3Dy%26oauth_consumer_key%3Dck%26oauth_nonce%3Dn" +
    "%26oauth_signature_method%3DHMAC-SHA1%26oauth_timestamp%3D1" +
    "%26oauth_token%3Dtk%26oauth_version%3D1.0%26~%3Dz";

  const WRONG_ORDER_BASE =
    "POST&https%3A%2F%2Fapi.x.com%2F2%2Ftweets" +
    "&oauth_consumer_key%3Dck%26oauth_nonce%3Dn" +
    "%26oauth_signature_method%3DHMAC-SHA1%26oauth_timestamp%3D1" +
    "%26oauth_token%3Dtk%26oauth_version%3D1.0%26~%3Dz%26%25C3%25A9%3Dy";

  const sigFor = (base: string): string =>
    createHmac("sha1", "cs&ts").update(base, "utf8").digest("base64");

  it("sorts by encoded name, not by raw name", () => {
    const header = oauth1Header({ method: "POST", url: URL_WITH_FLIPPING_NAMES, ...CREDS });
    const signature = header.match(/oauth_signature="([^"]*)"/)?.[1];

    assert.equal(signature, percentEncode(sigFor(CORRECT_BASE)));
    assert.notEqual(signature, percentEncode(sigFor(WRONG_ORDER_BASE)));
  });

  it("ignores the order parameters happen to appear in on the URL", () => {
    assert.equal(
      oauth1Header({ method: "POST", url: "https://api.x.com/2/tweets?~=z&%C3%A9=y", ...CREDS }),
      oauth1Header({ method: "POST", url: "https://api.x.com/2/tweets?%C3%A9=y&~=z", ...CREDS }),
    );
  });

  it("breaks ties on repeated names using the encoded value", () => {
    assert.equal(
      oauth1Header({ method: "POST", url: "https://api.x.com/2/tweets?d=b&d=a&d=c", ...CREDS }),
      oauth1Header({ method: "POST", url: "https://api.x.com/2/tweets?d=c&d=a&d=b", ...CREDS }),
    );
  });
});

/**
 * §3.4.1.2: scheme and host lower-cased, default port omitted, non-default port
 * kept, query and fragment excluded from the URI component.
 */
describe("oauth1Header — base string URI (§3.4.1.2)", () => {
  const CREDS = {
    consumerKey: "ck",
    consumerSecret: "cs",
    token: "tk",
    tokenSecret: "ts",
    nonce: "n",
    timestampSec: 1,
  };
  const sign = (url: string): string => oauth1Header({ method: "POST", url, ...CREDS });
  const canonical = sign("https://api.x.com/2/tweets");

  it("lower-cases the scheme and host", () => {
    assert.equal(sign("HTTPS://API.X.COM/2/tweets"), canonical);
  });

  it("omits the default port and keeps a non-default one", () => {
    assert.equal(sign("https://api.x.com:443/2/tweets"), canonical);
    assert.notEqual(sign("https://api.x.com:8443/2/tweets"), canonical);
  });

  it("preserves path case, which is significant", () => {
    assert.notEqual(sign("https://api.x.com/2/TWEETS"), canonical);
  });
});

/** §3.4.2: the key is enc(consumer secret) & enc(token secret) — both halves. */
describe("oauth1Header — signing key (§3.4.2)", () => {
  const CREDS = {
    consumerKey: "ck",
    consumerSecret: "cs",
    token: "tk",
    tokenSecret: "ts",
    nonce: "n",
    timestampSec: 1,
  };
  const URL = "https://api.x.com/2/tweets";
  const canonical = oauth1Header({ method: "POST", url: URL, ...CREDS });

  it("includes the token secret — the half that is easiest to drop", () => {
    assert.notEqual(oauth1Header({ method: "POST", url: URL, ...CREDS, tokenSecret: "" }), canonical);
    assert.notEqual(
      oauth1Header({ method: "POST", url: URL, ...CREDS, tokenSecret: "other" }),
      canonical,
    );
  });

  it("includes the consumer secret", () => {
    assert.notEqual(
      oauth1Header({ method: "POST", url: URL, ...CREDS, consumerSecret: "other" }),
      canonical,
    );
  });

  it("percent-encodes each half, so a reserved character cannot shift the separator", () => {
    // Unencoded, both of these would produce the key `cs&a&b`; encoded, only
    // one does. A rotated secret containing `&` is exactly how this breaks.
    assert.notEqual(
      oauth1Header({ method: "POST", url: URL, ...CREDS, tokenSecret: "a&b" }),
      oauth1Header({ method: "POST", url: URL, ...CREDS, tokenSecret: "a%26b" }),
    );
  });

  it("matches a key built by hand from the two encoded halves", () => {
    const creds = { ...CREDS, consumerSecret: "c s!", tokenSecret: "t&s*" };
    const expected = createHmac("sha1", `${percentEncode("c s!")}&${percentEncode("t&s*")}`)
      .update(
        "POST&https%3A%2F%2Fapi.x.com%2F2%2Ftweets" +
          "&oauth_consumer_key%3Dck%26oauth_nonce%3Dn" +
          "%26oauth_signature_method%3DHMAC-SHA1%26oauth_timestamp%3D1" +
          "%26oauth_token%3Dtk%26oauth_version%3D1.0",
        "utf8",
      )
      .digest("base64");

    const header = oauth1Header({ method: "POST", url: URL, ...creds });
    assert.equal(header.match(/oauth_signature="([^"]*)"/)?.[1], percentEncode(expected));
  });
});

describe("oauth1Header — canonical X vector", () => {
  it("reproduces the published signature", () => {
    const header = signVector();
    assert.match(header, /oauth_signature="Ls93hJiZbQ3akF3HF3x1Bz8%2FzU4%3D"/);
  });

  it("produces the exact documented Authorization header", () => {
    assert.equal(
      signVector(),
      'OAuth oauth_consumer_key="xvz1evFS4wEEPTGEFPHBog", ' +
        'oauth_nonce="kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg", ' +
        'oauth_signature="Ls93hJiZbQ3akF3HF3x1Bz8%2FzU4%3D", ' +
        'oauth_signature_method="HMAC-SHA1", ' +
        'oauth_timestamp="1318622958", ' +
        'oauth_token="370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb", ' +
        'oauth_version="1.0"',
    );
  });

  it("percent-encodes the signature inside the header, not raw base64", () => {
    // `/` and `=` are the two characters base64 produces that must not appear
    // unescaped in a header parameter.
    const value = signVector().match(/oauth_signature="([^"]*)"/)?.[1] ?? "";
    assert.equal(value, percentEncode(VECTOR.signature));
    assert.ok(!value.includes("/") && !value.includes("="));
  });

  it("orders header parameters alphabetically, comma-space separated", () => {
    const names = [...signVector().matchAll(/(oauth_[a-z_]+)="/g)].map((m) => m[1]);
    assert.deepEqual(names, [...names].sort());
    assert.deepEqual(names, [
      "oauth_consumer_key",
      "oauth_nonce",
      "oauth_signature",
      "oauth_signature_method",
      "oauth_timestamp",
      "oauth_token",
      "oauth_version",
    ]);
  });

  it("signs query parameters — dropping them changes the signature", () => {
    const withoutQuery = oauth1Header({
      method: "POST",
      url: "https://api.x.com/1.1/statuses/update.json",
      ...VECTOR,
    });
    assert.notEqual(withoutQuery, signVector());
  });

  it("is deterministic for a fixed nonce and clock, and varies without one", () => {
    assert.equal(signVector(), signVector());

    const other = oauth1Header({ method: "POST", url: VECTOR_URL, ...VECTOR, nonce: "different" });
    assert.notEqual(other, signVector());

    // Freshly generated nonces must not collide.
    const target = { method: "POST", url: "https://api.x.com/2/tweets", ...VECTOR, nonce: undefined };
    assert.notEqual(oauth1Header(target), oauth1Header(target));
  });

  it("upper-cases the method and ignores the fragment", () => {
    assert.equal(
      oauth1Header({ method: "post", url: VECTOR_URL, ...VECTOR }),
      signVector(),
    );
    assert.equal(
      oauth1Header({ method: "POST", url: `${VECTOR_URL}#anchor`, ...VECTOR }),
      signVector(),
    );
  });
});

describe("percentEncode", () => {
  it("escapes the five characters encodeURIComponent leaves behind", () => {
    // This is the entire reason the helper exists.
    assert.equal(percentEncode("!"), "%21");
    assert.equal(percentEncode("'"), "%27");
    assert.equal(percentEncode("("), "%28");
    assert.equal(percentEncode(")"), "%29");
    assert.equal(percentEncode("*"), "%2A");
    assert.equal(percentEncode("!'()*"), "%21%27%28%29%2A");
  });

  it("leaves the RFC 3986 unreserved set untouched", () => {
    const unreserved = "abcXYZ019-._~";
    assert.equal(percentEncode(unreserved), unreserved);
  });

  it("escapes spaces as %20, never as +", () => {
    assert.equal(percentEncode("a b"), "a%20b");
    assert.ok(!percentEncode("a b").includes("+"));
    assert.equal(percentEncode("+"), "%2B");
  });

  it("escapes the reserved characters that appear in real reply text", () => {
    assert.equal(percentEncode(","), "%2C");
    assert.equal(percentEncode("@"), "%40");
    assert.equal(percentEncode("&"), "%26");
    assert.equal(percentEncode("="), "%3D");
    assert.equal(percentEncode("/"), "%2F");
    assert.equal(percentEncode("#"), "%23");
  });

  it("encodes non-ASCII as UTF-8 byte sequences", () => {
    assert.equal(percentEncode("é"), "%C3%A9");
    assert.equal(percentEncode("日本"), "%E6%97%A5%E6%9C%AC");
    // Astral plane: a surrogate pair must become four bytes, not two escapes.
    assert.equal(percentEncode("🚀"), "%F0%9F%9A%80");
  });

  it("encodes the documented status value exactly as the docs print it", () => {
    assert.equal(
      percentEncode("Hello Ladies + Gentlemen, a signed OAuth request!"),
      "Hello%20Ladies%20%2B%20Gentlemen%2C%20a%20signed%20OAuth%20request%21",
    );
  });

  it("handles the empty string", () => {
    assert.equal(percentEncode(""), "");
  });
});

/** Runs `fn` with the four posting credentials removed, then restores them. */
async function withoutCredentials(fn: () => Promise<void>): Promise<void> {
  const keys = [
    "X_CONSUMER_KEY",
    "X_CONSUMER_SECRET",
    "X_ACCESS_TOKEN",
    "X_ACCESS_SECRET",
  ] as const;
  const saved = keys.map((key) => [key, process.env[key]] as const);
  const fetchSpy = globalThis.fetch;

  // Any network call on an unconfigured path is itself the bug.
  globalThis.fetch = (() => {
    throw new Error("postReply must not reach the network when unconfigured");
  }) as typeof globalThis.fetch;

  for (const key of keys) delete process.env[key];
  try {
    await fn();
  } finally {
    globalThis.fetch = fetchSpy;
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

/** Runs `fn` with fake credentials in place and `fetch` captured, not called. */
async function withStubbedPost(
  respond: () => Response,
  fn: (calls: Array<{ url: string; init: RequestInit }>) => Promise<void>,
): Promise<void> {
  const keys = ["X_CONSUMER_KEY", "X_CONSUMER_SECRET", "X_ACCESS_TOKEN", "X_ACCESS_SECRET"] as const;
  const saved = keys.map((key) => [key, process.env[key]] as const);
  const realFetch = globalThis.fetch;
  const calls: Array<{ url: string; init: RequestInit }> = [];

  process.env.X_CONSUMER_KEY = "ck";
  process.env.X_CONSUMER_SECRET = "cs";
  process.env.X_ACCESS_TOKEN = "at";
  process.env.X_ACCESS_SECRET = "as";
  globalThis.fetch = ((url: string, init: RequestInit) => {
    calls.push({ url, init });
    return Promise.resolve(respond());
  }) as unknown as typeof globalThis.fetch;

  try {
    await fn(calls);
  } finally {
    globalThis.fetch = realFetch;
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

describe("postReply — request shape", () => {
  it("threads under the original post and signs the request", async () => {
    await withStubbedPost(
      () => Response.json({ data: { id: "2090000000000000001" } }),
      async (calls) => {
        const result = await postReply("@someone shipped it.", "2085516343911305301");
        assert.deepEqual(result, { ok: true, id: "2090000000000000001" });

        assert.equal(calls.length, 1);
        const call = calls[0]!;
        assert.equal(call.url, "https://api.x.com/2/tweets");
        assert.equal(call.init.method, "POST");

        // Threading is the whole point: a reply without this lands as an
        // orphan post nobody sees in context.
        assert.deepEqual(JSON.parse(String(call.init.body)), {
          text: "@someone shipped it.",
          reply: { in_reply_to_tweet_id: "2085516343911305301" },
        });

        const headers = call.init.headers as Record<string, string>;
        assert.equal(headers["Content-Type"], "application/json");
        assert.match(headers.Authorization ?? "", /^OAuth oauth_consumer_key="ck", /);
        assert.match(headers.Authorization ?? "", /oauth_signature="[^"]+"/);
        // The JSON body must not be folded into the signature.
        assert.ok(!(headers.Authorization ?? "").includes("text"));
      },
    );
  });

  /**
   * §3.4.1.3.1 collects body parameters only when the body is
   * `application/x-www-form-urlencoded`. This body is JSON, so the request
   * parameters are the oauth_* set and nothing else — the endpoint carries no
   * query string either. Asserting the *exact* set is what catches a future
   * change that starts folding the payload in: X would answer 401 with no clue
   * why, and that failure is much cheaper to find here.
   */
  it("signs only the oauth_* parameters — never the JSON body", async () => {
    await withStubbedPost(
      () => Response.json({ data: { id: "1234567890123456789" } }),
      async (calls) => {
        await postReply("Ship it — 100% & done!", "2085516343911305301");

        const auth = (calls[0]!.init.headers as Record<string, string>).Authorization ?? "";
        assert.ok(auth.startsWith("OAuth "));

        const names = [...auth.matchAll(/([a-z_]+)="/g)].map((m) => m[1]);
        assert.deepEqual(names, [
          "oauth_consumer_key",
          "oauth_nonce",
          "oauth_signature",
          "oauth_signature_method",
          "oauth_timestamp",
          "oauth_token",
          "oauth_version",
        ]);

        // No fragment of the payload may appear anywhere in the header.
        for (const fragment of ["Ship", "done", "text", "reply", "in_reply_to_tweet_id"]) {
          assert.ok(!auth.includes(fragment), `header leaked ${fragment}`);
        }
      },
    );
  });

  it("maps hostile status codes to terse reasons instead of throwing", async () => {
    for (const [status, reason] of [
      [401, "unauthorized"],
      [403, "forbidden"],
      [429, "rate_limited"],
      [500, "http_error"],
    ] as const) {
      await withStubbedPost(
        () => new Response("nope", { status }),
        async () => {
          assert.deepEqual(await postReply("hello there", "2085516343911305301"), {
            ok: false,
            reason,
            status,
          });
        },
      );
    }
  });

  it("rejects bad input before spending a request", async () => {
    await withStubbedPost(
      () => Response.json({ data: { id: "1" } }),
      async (calls) => {
        assert.deepEqual(await postReply("   ", "2085516343911305301"), {
          ok: false,
          reason: "empty_text",
        });
        assert.deepEqual(await postReply("hello", "not-an-id"), {
          ok: false,
          reason: "invalid_reply_target",
        });
        assert.deepEqual(await postReply("x".repeat(281), "2085516343911305301"), {
          ok: false,
          reason: "text_too_long",
        });
        assert.equal(calls.length, 0);
      },
    );
  });
});

describe("postReply — unconfigured environment", () => {
  it("reports not configured and sends nothing", async () => {
    await withoutCredentials(async () => {
      assert.equal(postingConfigured(), false);

      const result = await postReply("@someone this is a perfectly valid reply.", "2085516343911305301");
      assert.deepEqual(result, { ok: false, reason: "not_configured" });
    });
  });

  it("prefers not_configured over input validation, and never throws", async () => {
    await withoutCredentials(async () => {
      // Missing credentials is the more useful answer than "your text is empty".
      assert.deepEqual(await postReply("", ""), { ok: false, reason: "not_configured" });
    });
  });

  it("treats a partially configured environment as unconfigured", async () => {
    await withoutCredentials(async () => {
      process.env.X_CONSUMER_KEY = "key";
      process.env.X_CONSUMER_SECRET = "secret";
      // The two access-token values are still absent.
      assert.equal(postingConfigured(), false);
      assert.deepEqual(await postReply("hello", "2085516343911305301"), {
        ok: false,
        reason: "not_configured",
      });
    });
  });
});
