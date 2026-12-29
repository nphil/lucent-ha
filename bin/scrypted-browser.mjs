/** `@scrypted/client` (the Scrypted part of `lu-live`) is written for Node and browsers at once: a few Node modules it
 * names but never reaches in a browser are bundled as nothing, and `process.arch` says so. Only that package's own
 * imports are touched, so a bundle without it comes out exactly as before. */
import { builtinModules } from "node:module";

const NODE_ONLY = new RegExp(`^(node:)?(${[...builtinModules.filter((name) => !name.startsWith("_")), "follow-redirects"].join("|")})$`);

/** @type {import("esbuild").Plugin} */
const emptyNodeModules = {
  name: "lucent-scrypted",
  setup(build) {
    build.onResolve({ filter: NODE_ONLY }, ({ path, importer }) => (/[\\/]@scrypted[\\/]/.test(importer) ? { path, namespace: "lucent-empty" } : undefined));
    // Empty rather than a polyfill on purpose: nothing that runs in a browser calls into these.
    build.onLoad({ filter: /.*/, namespace: "lucent-empty" }, () => ({ contents: "module.exports = {};", loader: "js" }));
  },
};

/** esbuild options that let `lucent-ha/live/scrypted` be bundled for a browser. */
export const SCRYPTED_BROWSER = {
  define: { "process.arch": '"browser"' },
  plugins: [emptyNodeModules],
};
