import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const fileEnv = loadEnv(mode, '.', '');
  const shellEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};
  // Ключи Supabase можно задать в .env.local (VITE_SUPABASE_*) или в секретах
  // проекта Freebuff (SUPABASE_URL, SUPABASE_ANON_KEY). В сборку попадает
  // только публичный anon-ключ; service-role ключ здесь не используется.
  const supabaseUrl = (shellEnv.SUPABASE_URL ?? fileEnv.VITE_SUPABASE_URL ?? fileEnv.SUPABASE_URL ?? '').trim();
  const supabaseAnonKey = (
    shellEnv.SUPABASE_ANON_KEY ??
    fileEnv.VITE_SUPABASE_ANON_KEY ??
    fileEnv.SUPABASE_ANON_KEY ??
    ''
  ).trim();
  return {
    base: './',
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(supabaseUrl),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(supabaseAnonKey),
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
    },
    preview: {
      host: '0.0.0.0',
      port: 4173,
    },
    build: {
      target: 'es2022',
      outDir: 'dist',
      assetsDir: 'assets',
    },
  };
});
