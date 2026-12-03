/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_API_URL: string;
  readonly VITE_COMPANY_NAME: string;
  readonly VITE_COMPANY_NIT: string;
  readonly VITE_COMPANY_ADDRESS: string;
  readonly VITE_COMPANY_PHONE: string;
  readonly VITE_COMPANY_EMAIL: string;
  readonly VITE_FRONTEND_WRITES_KARDEX: string;
}
interface ImportMeta { readonly env: ImportMetaEnv; }
