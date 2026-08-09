import { createHmac, randomBytes } from "node:crypto";

/**
 * OAuth 1.0a request signing (HMAC-SHA1), per RFC 5849 §3.4.
 *
 * X still requires OAuth 1.0a for write endpoints — a bearer token can read the
 * timeline but cannot post as the bot account. This module is the whole of that
 * mechanism and deliberately nothing else: it takes credentials and a target,
 * and returns one header string. No transport, no env reads, no state. That
 * makes it exactly testable, which matters more here than anywhere else in the
 * codebase — a signature is either byte-correct or it is a 401, with no partial
 * credit and no useful error message from the far end.
 *
 * `nonce` and `timestampSec` are injectable so a test can pin the output
 * against a published vector; in production both default to fresh values.
 */

export interface Oauth1Options {
  /** HTTP method; case-insensitive, upper-cased for the base string */
  method: string;
  /** absolute request URL — any query string is folded into the signature */
  url: string;
  consumerKey: string;
  consumerSecret: string;
  token: string;
  tokenSecret: string;
  /**
   * Extra request parameters to fold into the signature (§3.4.1.3.1). Use this
   * *only* for an `application/x-www-form-urlencoded` body, whose parameters the
   * spec collects; a JSON or multipart body must leave this unset.
   */
  params?: Record<string, string>;
  /** override the random nonce (tests only) */
  nonce?: string;
  /** override the clock, in whole seconds since the epoch (tests only) */
  timestampSec?: number;
}

/**
 * RFC 3986 unreserved-set encoding.
 *
 * `encodeURIComponent` is *almost* right: it leaves `!`, `'`, `(`, `)` and `*`
 * unescaped, which RFC 5849 §3.6 requires to be escaped. Getting this wrong
 * produces a signature that works for most text and fails only on the posts
 * that contain those characters — the worst possible failure shape, so it is
 * handled once, here, and used for every value that enters a base string.
 */
export function percentEncode(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

/** A fresh nonce: 32 random bytes, base64, stripped to word characters. */
function freshNonce(): string {
  return randomBytes(32).toString("base64").replace(/[^a-zA-Z0-9]/g, "");
}

/**
 * The base string URI (RFC 5849 §3.4.1.2): scheme and authority lower-cased,
 * default port omitted, query and fragment removed. `URL` already drops a
 * default port from `host`, so this is mostly a matter of not including
 * `search`.
 */
function baseStringUri(parsed: URL): string {
  return (
    parsed.protocol.toLowerCase() +
    "//" +
    parsed.host.toLowerCase() +
    parsed.pathname
  );
}

/**
 * Normalized parameter string (RFC 5849 §3.4.1.3.2): every name and value
 * percent-encoded, then sorted by encoded name and — for repeats — by encoded
 * value, then joined as `k=v` pairs with `&`.
 */
function normalizeParams(pairs: Array<[string, string]>): string {
  return pairs
    .map(([key, value]): [string, string] => [percentEncode(key), percentEncode(value)])
    .sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0) : a[0] < b[0] ? -1 : 1))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
}

/**
 * Builds the `Authorization: OAuth ...` header value for a request.
 *
 * Query-string parameters on `url` are folded into the signature because
 * RFC 5849 §3.4.1.3.1 makes no distinction between them and any other request
 * parameter. A **JSON request body is deliberately excluded**: the spec only
 * collects body parameters when the entity body is
 * `application/x-www-form-urlencoded`, so signing a JSON payload's contents
 * would produce a signature X cannot reproduce. The endpoint this package
 * targets sends JSON, so in practice only the oauth_* parameters are signed.
 */
export function oauth1Header(opts: Oauth1Options): string {
  const parsed = new URL(opts.url);

  const oauthParams: Record<string, string> = {
    oauth_consumer_key: opts.consumerKey,
    oauth_nonce: opts.nonce ?? freshNonce(),
    oauth_signature_method: "HMAC-SHA1",
    oauth_timestamp: String(opts.timestampSec ?? Math.floor(Date.now() / 1000)),
    oauth_token: opts.token,
    oauth_version: "1.0",
  };

  const signed: Array<[string, string]> = Object.entries(oauthParams);
  for (const [key, value] of parsed.searchParams) signed.push([key, value]);
  for (const [key, value] of Object.entries(opts.params ?? {})) signed.push([key, value]);

  const base = [
    opts.method.toUpperCase(),
    percentEncode(baseStringUri(parsed)),
    percentEncode(normalizeParams(signed)),
  ].join("&");

  // Both halves of the key are encoded even though X's secrets are
  // alphanumeric today — §3.4.2 requires it, and an unencoded key would break
  // silently if a rotated secret ever contained a reserved character.
  const signingKey = `${percentEncode(opts.consumerSecret)}&${percentEncode(opts.tokenSecret)}`;
  const signature = createHmac("sha1", signingKey).update(base, "utf8").digest("base64");

  // Only oauth_* parameters go in the header — the query parameters were signed
  // but belong to the URL. Sorted for a stable, diffable string.
  return (
    "OAuth " +
    Object.entries({ ...oauthParams, oauth_signature: signature })
      .sort((a, b) => (a[0] < b[0] ? -1 : 1))
      .map(([key, value]) => `${percentEncode(key)}="${percentEncode(value)}"`)
      .join(", ")
  );
}
