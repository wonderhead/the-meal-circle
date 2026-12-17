/// <reference types="vite/client" />

type ViteEnv = {
  readonly VITE_API_URL?: string;
};

declare interface ImportMetaEnv extends ViteEnv {}
