// Minimal structural bindings for the host globals. Declared locally instead of
// pulling in @types/node so this package typechecks standalone under its own
// tsconfig and never collides with the app's ambient global declarations.

interface FetchResponseLike {
  ok: boolean;
  status: number;
  statusText: string;
  text(): Promise<string>;
}

interface AbortSignalLike {
  aborted: boolean;
}

interface FetchInitLike {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  signal?: AbortSignalLike;
}

type FetchLike = (url: string, init?: FetchInitLike) => Promise<FetchResponseLike>;

interface GlobalHost {
  fetch: FetchLike;
  process?: { env?: Record<string, string | undefined> };
}

const host = globalThis as unknown as GlobalHost;

export const httpFetch: FetchLike = (url, init) => host.fetch(url, init);

export function requireEnv(name: string): string {
  const value = host.process?.env?.[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return value;
}
