/**
 * Resolution hooks that let Node's built-in test runner load this repo's
 * TypeScript sources unmodified.
 *
 * The sources are written for a bundler: every relative import is
 * extensionless (`./demo`, `./html`) and every workspace import is a bare
 * specifier (`@forge/artifact-schema`) whose package `main` points straight at
 * a `.ts` file. Node's own resolver does neither — extensionless relative
 * specifiers are an error in ESM, and a directory import has no index lookup.
 *
 * So: let the default resolver try first, and only when it comes back
 * empty-handed retry the same specifier with each TypeScript extension we
 * expect to find. This applies to *every* failed resolution, not just relative
 * ones, because the failure surfaces identically for a workspace package's
 * extensionless internals once its entry point has been reached.
 */

/** Tried in order against any specifier the default resolver rejects. */
const SUFFIXES = ["/index.ts", ".ts", ".mts", ".tsx", "/index.tsx"];

/** Resolver failures that mean "nothing at that path", not "that path is bad". */
const RETRYABLE = new Set([
  "ERR_MODULE_NOT_FOUND",
  "ERR_UNSUPPORTED_DIR_IMPORT",
  "ERR_UNSUPPORTED_ESM_URL_SCHEME",
  "ERR_PACKAGE_PATH_NOT_EXPORTED",
]);

function isRetryable(error) {
  return typeof error?.code === "string" && RETRYABLE.has(error.code);
}

export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (error) {
    if (!isRetryable(error)) throw error;

    // Never append to something that already names a file we understand.
    if (/\.(ts|tsx|mts|cts|js|mjs|cjs|json|node)$/i.test(specifier)) throw error;

    for (const suffix of SUFFIXES) {
      try {
        return await nextResolve(specifier + suffix, context);
      } catch (retryError) {
        if (!isRetryable(retryError)) throw retryError;
      }
    }

    throw error;
  }
}

/**
 * None of the packages declare `"type": "module"`, so every `.ts` file reached
 * through them is *ambiguous*: Node falls back to sniffing for ESM syntax and
 * classifies anything without it as CommonJS. That works today only because
 * every module we load happens to have a runtime `import`/`export` left after
 * stripping. A type-only module (`packages/x/src/api-types.ts` is entirely
 * interfaces) strips down to whitespace and would be classified CommonJS, so
 * pin the format instead of relying on the sniff.
 */
export async function load(url, context, nextLoad) {
  if (url.endsWith(".ts") || url.endsWith(".tsx")) {
    return nextLoad(url, { ...context, format: "module-typescript" });
  }
  return nextLoad(url, context);
}
