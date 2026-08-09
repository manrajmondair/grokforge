import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";

import { MEDIA_HOST, downloadMedia, parseMediaUrl, readCapped } from "../apps/web/lib/media-source.ts";
import { percentEncode } from "../packages/x/src/oauth1.ts";
import { uploadVideo } from "../packages/x/src/media.ts";
import { postReply } from "../packages/x/src/post.ts";

/**
 * The chunked upload is the one flow in this codebase that signs requests two
 * different ways, and the two ways are not distinguishable from a failure
 * message: X answers 401 either way. So both rules are pinned to a base string
 * rebuilt here by hand, rather than to whatever the implementation produced.
 *
 * Nothing in this file reaches the network. `fetch` is replaced throughout, and
 * a stray real request would fail loudly rather than spend the bot account.
 */

const ENDPOINT = "https://upload.twitter.com/1.1/media/upload.json";
const CREDS = {
  X_CONSUMER_KEY: "ck",
  X_CONSUMER_SECRET: "cs",
  X_ACCESS_TOKEN: "at",
  X_ACCESS_SECRET: "as",
} as const;

interface Call {
  url: string;
  init: RequestInit;
}

/** Runs `fn` with fake credentials and `fetch` captured, never called through. */
async function withStubbedUpload(
  respond: (call: number) => Response,
  fn: (calls: Call[]) => Promise<void>,
): Promise<void> {
  const saved = Object.keys(CREDS).map((key) => [key, process.env[key]] as const);
  const realFetch = globalThis.fetch;
  const calls: Call[] = [];

  for (const [key, value] of Object.entries(CREDS)) process.env[key] = value;
  globalThis.fetch = ((url: string, init: RequestInit = {}) => {
    calls.push({ url: String(url), init });
    return Promise.resolve(respond(calls.length));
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

function headerOf(call: Call): string {
  return (call.init.headers as Record<string, string>).Authorization ?? "";
}

function fieldOf(auth: string, name: string): string {
  return decodeURIComponent(auth.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? "");
}

/** Signs a base string with the stub credentials' key. */
function sign(base: string): string {
  return createHmac("sha1", "cs&as").update(base, "utf8").digest("base64");
}

function baseString(pairs: Array<[string, string]>): string {
  const normalized = pairs
    .map(([key, value]): [string, string] => [percentEncode(key), percentEncode(value)])
    .sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
  return ["POST", percentEncode(ENDPOINT), percentEncode(normalized)].join("&");
}

/** The oauth_* pairs actually used on a given request, read back off the header. */
function oauthPairs(auth: string): Array<[string, string]> {
  return [
    ["oauth_consumer_key", "ck"],
    ["oauth_nonce", fieldOf(auth, "oauth_nonce")],
    ["oauth_signature_method", "HMAC-SHA1"],
    ["oauth_timestamp", fieldOf(auth, "oauth_timestamp")],
    ["oauth_token", "at"],
    ["oauth_version", "1.0"],
  ];
}

describe("uploadVideo — INIT", () => {
  it("sends the documented INIT parameters as a form-encoded body", async () => {
    await withStubbedUpload(
      () => new Response("stop", { status: 599 }),
      async (calls) => {
        const result = await uploadVideo(new Uint8Array(3), "video/mp4");
        assert.deepEqual(result, { ok: false, reason: "http_error", status: 599, phase: "init" });

        assert.equal(calls.length, 1, "a failed INIT must not continue to APPEND");
        assert.equal(calls[0]!.url, ENDPOINT);
        assert.deepEqual(
          Object.fromEntries(new URLSearchParams(String(calls[0]!.init.body))),
          {
            command: "INIT",
            total_bytes: "3",
            media_type: "video/mp4",
            media_category: "tweet_video",
          },
        );
      },
    );
  });

  /**
   * §3.4.1.3.1 collects parameters from a form-encoded body, so INIT's four
   * fields belong in the base string. Dropping them is the mistake that looks
   * like working code and answers 401 in production.
   */
  it("folds the form body into the signature", async () => {
    await withStubbedUpload(
      () => new Response("stop", { status: 599 }),
      async (calls) => {
        await uploadVideo(new Uint8Array(3), "video/mp4");

        const auth = headerOf(calls[0]!);
        const withBody = baseString([
          ...oauthPairs(auth),
          ["command", "INIT"],
          ["total_bytes", "3"],
          ["media_type", "video/mp4"],
          ["media_category", "tweet_video"],
        ]);
        const withoutBody = baseString(oauthPairs(auth));

        assert.equal(fieldOf(auth, "oauth_signature"), sign(withBody));
        assert.notEqual(fieldOf(auth, "oauth_signature"), sign(withoutBody));
      },
    );
  });
});

describe("uploadVideo — APPEND", () => {
  const initOk = (call: number): Response =>
    call === 1
      ? Response.json({ media_id_string: "1234567890123456789" })
      : new Response("stop", { status: 599 });

  it("sends multipart chunks and lets fetch write the boundary", async () => {
    await withStubbedUpload(initOk, async (calls) => {
      const result = await uploadVideo(new Uint8Array(3), "video/mp4");
      assert.deepEqual(result, { ok: false, reason: "http_error", status: 599, phase: "append" });

      const append = calls[1]!;
      assert.equal(append.url, ENDPOINT, "APPEND must carry no query string");
      assert.ok(append.init.body instanceof FormData);

      const form = append.init.body as FormData;
      assert.equal(form.get("command"), "APPEND");
      assert.equal(form.get("media_id"), "1234567890123456789");
      assert.equal(form.get("segment_index"), "0");
      assert.equal((form.get("media") as Blob).size, 3);

      // Setting this by hand would omit the boundary and break the upload.
      assert.equal((append.init.headers as Record<string, string>)["Content-Type"], undefined);
    });
  });

  /**
   * The counterpart to the INIT test: a multipart body is *not* a source of
   * request parameters, so the same fields that must be signed above must be
   * absent here.
   */
  it("signs the oauth_* set only, never the multipart fields", async () => {
    await withStubbedUpload(initOk, async (calls) => {
      await uploadVideo(new Uint8Array(3), "video/mp4");

      const auth = headerOf(calls[1]!);
      assert.equal(fieldOf(auth, "oauth_signature"), sign(baseString(oauthPairs(auth))));

      for (const leak of ["APPEND", "segment_index", "1234567890123456789"]) {
        assert.ok(!auth.includes(leak), `header leaked ${leak}`);
      }
    });
  });

  it("splits a body larger than one chunk into numbered segments", async () => {
    await withStubbedUpload(
      (call) =>
        call === 1
          ? Response.json({ media_id_string: "1234567890123456789" })
          : new Response(null, { status: 204 }),
      async (calls) => {
        // Two full megabytes plus a byte: three segments, the last one short.
        const result = await uploadVideo(new Uint8Array(2 * 1024 * 1024 + 1));
        assert.deepEqual(result, { ok: true, mediaId: "1234567890123456789" });

        const segments = calls
          .filter((c) => c.init.body instanceof FormData)
          .map((c) => c.init.body as FormData);
        assert.deepEqual(
          segments.map((f) => f.get("segment_index")),
          ["0", "1", "2"],
        );
        assert.deepEqual(
          segments.map((f) => (f.get("media") as Blob).size),
          [1024 * 1024, 1024 * 1024, 1],
        );
      },
    );
  });
});

describe("uploadVideo — FINALIZE and processing", () => {
  it("returns the id when FINALIZE reports no processing", async () => {
    await withStubbedUpload(
      (call) => {
        if (call === 1) return Response.json({ media_id_string: "1234567890123456789" });
        if (call === 2) return new Response(null, { status: 204 });
        return Response.json({ media_id_string: "1234567890123456789" });
      },
      async (calls) => {
        assert.deepEqual(await uploadVideo(new Uint8Array(3)), {
          ok: true,
          mediaId: "1234567890123456789",
        });

        // INIT, one APPEND, FINALIZE — and no STATUS poll, because there was
        // nothing to wait for.
        assert.equal(calls.length, 3);
        assert.deepEqual(
          Object.fromEntries(new URLSearchParams(String(calls[2]!.init.body))),
          { command: "FINALIZE", media_id: "1234567890123456789" },
        );
      },
    );
  });

  it("polls STATUS while processing is pending, and signs the query string", async () => {
    await withStubbedUpload(
      (call) => {
        if (call === 1) return Response.json({ media_id_string: "1234567890123456789" });
        if (call === 2) return new Response(null, { status: 204 });
        if (call === 3) {
          return Response.json({
            media_id_string: "1234567890123456789",
            processing_info: { state: "in_progress", check_after_secs: 0 },
          });
        }
        return Response.json({
          media_id_string: "1234567890123456789",
          processing_info: { state: "succeeded" },
        });
      },
      async (calls) => {
        assert.deepEqual(await uploadVideo(new Uint8Array(3)), {
          ok: true,
          mediaId: "1234567890123456789",
        });

        const status = calls[3]!;
        assert.match(status.url, /\?command=STATUS&media_id=1234567890123456789$/);
        assert.equal(status.init.method ?? "GET", "GET");
      },
    );
  });

  it("reports a failed transcode instead of returning an unusable id", async () => {
    await withStubbedUpload(
      (call) => {
        if (call === 1) return Response.json({ media_id_string: "1234567890123456789" });
        if (call === 2) return new Response(null, { status: 204 });
        return Response.json({
          media_id_string: "1234567890123456789",
          processing_info: { state: "failed", error: { name: "InvalidMedia" } },
        });
      },
      async () => {
        assert.deepEqual(await uploadVideo(new Uint8Array(3)), {
          ok: false,
          reason: "processing_failed",
          phase: "status",
        });
      },
    );
  });

  /** A 64-bit id cannot survive JSON's float, so only the string form is used. */
  it("refuses a response that carries no media_id_string", async () => {
    await withStubbedUpload(
      () => Response.json({ media_id: 1234567890123456789 }),
      async () => {
        assert.deepEqual(await uploadVideo(new Uint8Array(3)), {
          ok: false,
          reason: "malformed_response",
          status: 200,
          phase: "init",
        });
      },
    );
  });
});

describe("uploadVideo — guards", () => {
  it("rejects bad input before spending a request", async () => {
    await withStubbedUpload(
      () => Response.json({ media_id_string: "1234567890123456789" }),
      async (calls) => {
        assert.deepEqual(await uploadVideo(new Uint8Array(0)), {
          ok: false,
          reason: "empty_media",
        });
        assert.deepEqual(await uploadVideo(new Uint8Array(2), "image/png"), {
          ok: false,
          reason: "unsupported_media_type",
        });
        assert.equal(calls.length, 0);
      },
    );
  });

  it("reports not configured and sends nothing", async () => {
    const saved = Object.keys(CREDS).map((key) => [key, process.env[key]] as const);
    const realFetch = globalThis.fetch;
    globalThis.fetch = (() => {
      throw new Error("uploadVideo must not reach the network when unconfigured");
    }) as typeof globalThis.fetch;
    for (const key of Object.keys(CREDS)) delete process.env[key];

    try {
      assert.deepEqual(await uploadVideo(new Uint8Array(3)), {
        ok: false,
        reason: "not_configured",
      });
    } finally {
      globalThis.fetch = realFetch;
      for (const [key, value] of saved) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});

describe("postReply — media attachment", () => {
  async function withStubbedPost(fn: (calls: Call[]) => Promise<void>): Promise<void> {
    await withStubbedUpload(() => Response.json({ data: { id: "2090000000000000001" } }), fn);
  }

  it("attaches the media id and leaves the rest of the body untouched", async () => {
    await withStubbedPost(async (calls) => {
      const result = await postReply("shipped it.", "2085516343911305301", "1234567890123456789");
      assert.deepEqual(result, { ok: true, id: "2090000000000000001" });

      assert.deepEqual(JSON.parse(String(calls[0]!.init.body)), {
        text: "shipped it.",
        reply: { in_reply_to_tweet_id: "2085516343911305301" },
        media: { media_ids: ["1234567890123456789"] },
      });
    });
  });

  it("omits the media key entirely when no id is given", async () => {
    await withStubbedPost(async (calls) => {
      await postReply("shipped it.", "2085516343911305301");
      assert.ok(!("media" in JSON.parse(String(calls[0]!.init.body))));
    });
  });

  it("rejects a malformed media id before writing", async () => {
    await withStubbedPost(async (calls) => {
      assert.deepEqual(await postReply("hello", "2085516343911305301", "not-an-id"), {
        ok: false,
        reason: "invalid_media_id",
      });
      assert.equal(calls.length, 0);
    });
  });

  it("keeps the JSON body out of the signature", async () => {
    await withStubbedPost(async (calls) => {
      await postReply("shipped it.", "2085516343911305301", "1234567890123456789");
      const auth = headerOf(calls[0]!);
      assert.ok(!auth.includes("media"), "header leaked the media field");
      assert.ok(!auth.includes("1234567890123456789"), "header leaked the media id");
    });
  });
});

/**
 * The route hands whatever this accepts to the bot's own credentials, so the
 * allowlist is a security control, not a convenience. These are the shapes that
 * defeat a careless implementation.
 */
describe("parseMediaUrl", () => {
  const good = `https://${MEDIA_HOST}/film/demos/some-build.mp4`;

  it("accepts a clip on the blob host", () => {
    assert.equal(parseMediaUrl(good)?.href, good);
    assert.equal(parseMediaUrl(`  ${good}  `)?.href, good);
    // The host is compared case-insensitively, as hosts are.
    assert.equal(parseMediaUrl(good.replace(MEDIA_HOST, MEDIA_HOST.toUpperCase()))?.href, good);
  });

  it("rejects every other host, including look-alikes", () => {
    for (const url of [
      "https://evil.com/clip.mp4",
      `https://evil-${MEDIA_HOST}/clip.mp4`,
      `https://${MEDIA_HOST}.evil.com/clip.mp4`,
      `https://evil.com/${MEDIA_HOST}/clip.mp4`,
      `https://evil.com/?u=https://${MEDIA_HOST}/clip.mp4`,
    ]) {
      assert.equal(parseMediaUrl(url), null, url);
    }
  });

  it("rejects non-https schemes, including the ones that read local state", () => {
    for (const url of [
      `http://${MEDIA_HOST}/clip.mp4`,
      "file:///etc/passwd",
      "data:video/mp4;base64,AAAA",
      "http://169.254.169.254/latest/meta-data/",
      "not a url",
      "",
    ]) {
      assert.equal(parseMediaUrl(url), null, url);
    }
  });

  it("rejects a port or embedded credentials", () => {
    assert.equal(parseMediaUrl(`https://${MEDIA_HOST}:8443/clip.mp4`), null);
    assert.equal(parseMediaUrl(`https://user:pass@${MEDIA_HOST}/clip.mp4`), null);
  });
});

describe("readCapped", () => {
  function streamOf(chunks: number[]): Response {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const size of chunks) controller.enqueue(new Uint8Array(size));
        controller.close();
      },
    });
    return new Response(stream);
  }

  it("assembles chunks in order up to the cap", async () => {
    const body = await readCapped(streamOf([4, 4, 2]), 100);
    assert.ok(body instanceof Uint8Array);
    assert.equal(body.byteLength, 10);
  });

  it("stops at the cap rather than buffering the whole body", async () => {
    assert.equal(await readCapped(streamOf([8, 8, 8]), 10), "too_large");
  });

  it("treats a bodyless response as nothing to read", async () => {
    assert.equal(await readCapped(new Response(null, { status: 204 }), 100), null);
  });
});

describe("downloadMedia", () => {
  async function withFetch(
    respond: (url: string) => Response,
    fn: () => Promise<void>,
  ): Promise<void> {
    const realFetch = globalThis.fetch;
    globalThis.fetch = ((url: URL | string) =>
      Promise.resolve(respond(String(url)))) as unknown as typeof globalThis.fetch;
    try {
      await fn();
    } finally {
      globalThis.fetch = realFetch;
    }
  }

  const target = new URL(`https://${MEDIA_HOST}/film/demos/some-build.mp4`);

  it("returns the bytes and the declared video type", async () => {
    await withFetch(
      () => new Response(new Uint8Array(6), { headers: { "content-type": "video/mp4" } }),
      async () => {
        const out = await downloadMedia(target);
        assert.ok(out.ok);
        assert.equal(out.bytes.byteLength, 6);
        assert.equal(out.mediaType, "video/mp4");
      },
    );
  });

  it("falls back to video/mp4 when the store answers octet-stream", async () => {
    await withFetch(
      () =>
        new Response(new Uint8Array(6), {
          headers: { "content-type": "application/octet-stream" },
        }),
      async () => {
        const out = await downloadMedia(target);
        assert.ok(out.ok);
        assert.equal(out.mediaType, "video/mp4");
      },
    );
  });

  it("refuses a body that declares itself over the cap", async () => {
    await withFetch(
      () =>
        new Response(new Uint8Array(4), {
          headers: { "content-length": String(64 * 1024 * 1024) },
        }),
      async () => {
        const out = await downloadMedia(target);
        assert.deepEqual(out, { ok: false, error: "The attached video is too large.", status: 413 });
      },
    );
  });

  it("reports a missing or failing object as an upstream failure", async () => {
    await withFetch(
      () => new Response("gone", { status: 404 }),
      async () => {
        const out = await downloadMedia(target);
        assert.equal(out.ok, false);
        assert.equal(out.ok === false && out.status, 502);
      },
    );
  });
});
