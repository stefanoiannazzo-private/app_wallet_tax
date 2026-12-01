/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL pubblico dell'API (es. https://api.staging.example.it). */
  readonly VITE_API_URL?: string;
  /** development, staging o production. */
  readonly VITE_APP_ENV?: string;
  /** Commit della build, per legare gli errori alla versione. */
  readonly VITE_APP_VERSION?: string;
}
