import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

/** True si la URL sigue siendo la del ejemplo (no es un proyecto real). */
export function looksLikeSupabaseUrlPlaceholder(url: string): boolean {
  let hostname: string;
  try {
    hostname = new URL(url.trim()).hostname.toLowerCase();
  } catch {
    return false;
  }
  if (!hostname.endsWith('.supabase.co')) return false;
  const sub = hostname.slice(0, -'.supabase.co'.length);
  const placeholders = new Set([
    'tu_proyecto',
    'your-project',
    'your_project',
    'example',
    'placeholder',
    'project-ref',
    'projectref',
  ]);
  return placeholders.has(sub);
}

export type SupabaseEnvStatus = 'missing' | 'placeholder' | 'ready';

export function getSupabaseEnvStatus(): SupabaseEnvStatus {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) return 'missing';
  if (looksLikeSupabaseUrlPlaceholder(url)) return 'placeholder';
  return 'ready';
}

export type NetDiagResult = {
  /** HTTPS genérico (p. ej. Google) — si falla, el problema no es solo Supabase */
  internet: { ok: boolean; detail: string };
  /** Tu proyecto Supabase: si hay respuesta HTTP (401 incluido), la red llega */
  supabase: { ok: boolean; detail: string };
  /** Host leído del .env (solo verificación) */
  supabaseHost: string;
};

function abortAfter(ms: number) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  return { signal: c.signal, clear: () => clearTimeout(t) };
}

/**
 * Diagnóstico de red sin Supabase SDK.
 * Nota: `/auth/v1/health` suele responder **401** sin sesión; eso significa que **sí hubo conexión**.
 */
export async function runNetworkDiagnostics(): Promise<NetDiagResult> {
  const base = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim()?.replace(/\/$/, '') ?? '';
  let supabaseHost = '';
  try {
    if (base.startsWith('https://')) supabaseHost = new URL(base).hostname;
  } catch {
    supabaseHost = '(URL inválida)';
  }

  let internet: NetDiagResult['internet'] = { ok: false, detail: '' };
  try {
    const { signal, clear } = abortAfter(15000);
    const r = await fetch('https://www.google.com', { method: 'HEAD', signal });
    clear();
    internet = { ok: true, detail: `HTTP ${r.status}` };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    internet = { ok: false, detail: msg };
  }

  if (!base || !base.startsWith('https://')) {
    return {
      internet,
      supabase: { ok: false, detail: 'EXPO_PUBLIC_SUPABASE_URL debe ser https://….supabase.co' },
      supabaseHost: supabaseHost || '(vacío)',
    };
  }

  if (looksLikeSupabaseUrlPlaceholder(base)) {
    return {
      internet,
      supabase: {
        ok: false,
        detail:
          'La URL sigue siendo el ejemplo (TU_PROYECTO): reemplazala por el Project URL real en Supabase → Settings → API.',
      },
      supabaseHost,
    };
  }

  let supabase: NetDiagResult['supabase'] = { ok: false, detail: '' };
  try {
    const { signal, clear } = abortAfter(20000);
    const res = await fetch(`${base}/auth/v1/health`, { method: 'GET', signal });
    clear();
    // Cualquier respuesta HTTP = TLS + DNS OK (401 es esperable sin token)
    supabase = {
      ok: true,
      detail: `HTTP ${res.status}${res.status === 401 ? ' (normal sin sesión)' : ''}`,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    supabase = { ok: false, detail: msg };
  }

  return { internet, supabase, supabaseHost };
}

/**
 * Misma instancia Supabase que el portal web (URL + anon key del proyecto).
 * Configurá `.env` con EXPO_PUBLIC_* (ver `.env.example`).
 *
 * Si usás la clave `sb_publishable_...` y falla el login, probá en Supabase → Settings → API
 * la clave **anon** larga que empieza con `eyJ...` (JWT) en EXPO_PUBLIC_SUPABASE_ANON_KEY.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (getSupabaseEnvStatus() !== 'ready') return null;
  if (client) return client;

  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    return null;
  }

  if (!url.startsWith('https://')) {
    console.warn('EXPO_PUBLIC_SUPABASE_URL debe usar https://');
    return null;
  }

  client = createClient(url, anonKey, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  return client;
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseEnvStatus() === 'ready';
}
