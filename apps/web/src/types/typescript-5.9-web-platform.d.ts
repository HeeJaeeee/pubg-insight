// TypeScript 5.9 does not yet declare the URLPattern Web API globals that
// Next.js 16.3.4 references in its public type surface. Keep this shim scoped
// to the protocol-approved TS 5.9 fallback and remove it when the toolchain is
// upgraded through the dependency-maintenance path to a lib.dom that owns them.
type URLPatternInput = string | URLPatternInit;

interface URLPatternOptions {
  ignoreCase?: boolean;
}
