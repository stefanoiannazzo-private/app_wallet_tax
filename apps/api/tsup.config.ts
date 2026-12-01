import { defineConfig } from 'tsup';

// I pacchetti del monorepo (@wallet/*) sono sorgenti TypeScript: vanno inclusi nel bundle.
export default defineConfig({
  entry: ['src/server.ts'],
  format: 'esm',
  platform: 'node',
  target: 'node22',
  outDir: 'dist',
  clean: true,
  sourcemap: true,
  noExternal: [/^@wallet\//],
  // PGlite serve solo in sviluppo: resta fuori dal bundle.
  external: ['@electric-sql/pglite'],
});
