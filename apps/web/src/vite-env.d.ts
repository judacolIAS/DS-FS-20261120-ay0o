/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** API base URL; defaults to the relative `/api` (proxied by Vite in development). */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
