import type { SupabaseClient } from '@supabase/supabase-js';

export type Cliente = {
  id: string;
  user_id: string;
  email: string | null;
  empresa: string | null;
  estado: string;
  /** Alta en el sistema (Supabase). */
  created_at?: string | null;
  direccion?: string | null;
  servicio_contratado?: string | null;
};

export type FacturaRow = {
  id: string;
  nombre?: string | null;
  archivo_url: string;
  fecha?: string | null;
  valor?: number | string | null;
  numero_factura?: string | null;
};

export type ComprobanteRow = {
  id: string;
  factura_id: string;
  archivo_url: string;
  fecha?: string | null;
  factura_nombre?: string | null;
  factura_valor?: number | string | null;
  factura_numero?: string | null;
};

export type CuentaCorrienteRow = {
  fecha: string | null | undefined;
  tipo: string;
  documento: string;
  numero_factura: string | null;
  url: string;
  valor: number | null;
};

export type ClienteUpdatePayload = {
  empresa?: string;
  direccion?: string | null;
  servicio_contratado?: string | null;
};

export async function updateClienteProfile(
  supabase: SupabaseClient,
  clienteId: string,
  patch: ClienteUpdatePayload
): Promise<{ data: Cliente | null; error: Error | null }> {
  const { data, error } = await supabase
    .from('clientes')
    .update({
      ...(patch.empresa !== undefined ? { empresa: patch.empresa } : {}),
      ...(patch.direccion !== undefined ? { direccion: patch.direccion } : {}),
      ...(patch.servicio_contratado !== undefined ? { servicio_contratado: patch.servicio_contratado } : {}),
    })
    .eq('id', clienteId)
    .select()
    .maybeSingle();

  if (error) return { data: null, error: new Error(error.message) };
  return { data: data as Cliente | null, error: null };
}

export async function getCliente(
  supabase: SupabaseClient,
  userId: string,
  emailFallback?: string | null
): Promise<Cliente | null> {
  const { data, error } = await supabase.rpc('get_my_cliente');
  if (!error && data && Array.isArray(data) && data.length) {
    return data[0] as Cliente;
  }
  const fallback = await supabase.from('clientes').select('*').eq('user_id', userId).maybeSingle();
  if (fallback.data) return fallback.data as Cliente;
  if (emailFallback) {
    const r = await supabase.from('clientes').select('*').eq('email', emailFallback).maybeSingle();
    return (r.data as Cliente) || null;
  }
  return null;
}

export async function fetchFacturasData(supabase: SupabaseClient, clienteId: string): Promise<FacturaRow[]> {
  const fr = await supabase.rpc('get_my_facturas');
  if (fr.data && Array.isArray(fr.data) && fr.data.length) return fr.data as FacturaRow[];
  const r = await supabase
    .from('facturas')
    .select('*')
    .eq('cliente_id', clienteId)
    .order('fecha', { ascending: false });
  return (r.data as FacturaRow[]) || [];
}

export async function fetchComprobantesData(
  supabase: SupabaseClient,
  clienteId: string
): Promise<ComprobanteRow[]> {
  const cr = await supabase.rpc('get_my_comprobantes');
  if (cr.data && Array.isArray(cr.data) && cr.data.length) return cr.data as ComprobanteRow[];
  const r = await supabase
    .from('comprobantes')
    .select('*, facturas(nombre, valor, numero_factura)')
    .eq('cliente_id', clienteId)
    .order('fecha', { ascending: false });
  const rows = r.data || [];
  return rows.map((c: Record<string, unknown>) => {
    const facturas = c.facturas as { nombre?: string; valor?: number | string | null; numero_factura?: unknown } | null;
    return {
      id: String(c.id),
      factura_id: String(c.factura_id),
      archivo_url: String(c.archivo_url),
      fecha: c.fecha as string | undefined,
      factura_nombre: facturas?.nombre ?? 'Factura',
      factura_valor: facturas?.valor ?? null,
      factura_numero: facturas?.numero_factura != null ? String(facturas.numero_factura) : null,
    };
  });
}

function parseValor(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isNaN(n) ? null : n;
}

export function mergeCuentaCorriente(facturas: FacturaRow[], comprobantes: ComprobanteRow[]): CuentaCorrienteRow[] {
  const rows: CuentaCorrienteRow[] = [];
  (facturas || []).forEach((f) => {
    rows.push({
      fecha: f.fecha,
      tipo: 'Factura',
      documento: f.nombre || 'Factura',
      numero_factura:
        f.numero_factura != null && String(f.numero_factura).trim() !== ''
          ? String(f.numero_factura).trim()
          : null,
      url: f.archivo_url,
      valor: parseValor(f.valor),
    });
  });
  (comprobantes || []).forEach((c) => {
    rows.push({
      fecha: c.fecha,
      tipo: 'Comprobante',
      documento: `Pago — ${c.factura_nombre || 'Factura'}`,
      numero_factura:
        c.factura_numero != null && String(c.factura_numero).trim() !== ''
          ? String(c.factura_numero).trim()
          : null,
      url: c.archivo_url,
      valor: parseValor(c.factura_valor),
    });
  });
  rows.sort((a, b) => new Date(b.fecha || 0).getTime() - new Date(a.fecha || 0).getTime());
  return rows;
}

export function exportCuentaCorrienteCsv(empresa: string, rows: CuentaCorrienteRow[]): string {
  const lines = ['Fecha,Tipo,Documento,Número factura,Importe total,URL'];
  rows.forEach((r) => {
    const fecha = r.fecha ? new Date(r.fecha).toLocaleString('es-AR') : '';
    const doc = `"${String(r.documento || '').replace(/"/g, '""')}"`;
    const num = `"${String(r.numero_factura || '').replace(/"/g, '""')}"`;
    const val =
      r.valor != null && !Number.isNaN(r.valor) ? r.valor.toFixed(2) : '';
    const u = `"${String(r.url || '').replace(/"/g, '""')}"`;
    lines.push([fecha, r.tipo, doc, num, val, u].join(','));
  });
  return '\uFEFF' + lines.join('\n');
}

export async function ensureClienteForUser(
  supabase: SupabaseClient,
  userId: string,
  email: string | undefined,
  empresaMeta?: string
): Promise<{ cliente: Cliente | null; error?: string }> {
  let cliente = await getCliente(supabase, userId, email);
  if (!cliente) {
    await new Promise((r) => setTimeout(r, 500));
    cliente = await getCliente(supabase, userId, email);
  }
  if (!cliente) {
    const { data: ins, error: insErr } = await supabase
      .from('clientes')
      .insert({
        user_id: userId,
        email: email ?? '',
        empresa: empresaMeta || 'Sin empresa',
        estado: 'aprobado',
      })
      .select()
      .single();
    if (insErr) {
      cliente = await getCliente(supabase, userId, email);
      if (!cliente) return { cliente: null, error: insErr.message };
    } else {
      cliente = ins as Cliente;
    }
  }
  if (cliente && cliente.user_id !== userId) {
    await supabase.from('clientes').update({ user_id: userId }).eq('id', cliente.id);
    cliente = { ...cliente, user_id: userId };
  }
  return { cliente };
}

export async function uploadComprobante(
  supabase: SupabaseClient,
  clienteId: string,
  facturaId: string,
  fileUri: string,
  mimeType: string | undefined
): Promise<void> {
  const ext = fileUri.split('.').pop()?.replace(/\?.*$/, '') || 'bin';
  const safeExt = /^[a-zA-Z0-9]{1,8}$/.test(ext) ? ext : 'bin';
  const path = `${clienteId}/${Date.now()}.${safeExt}`;

  const response = await fetch(fileUri);
  const blob = await response.blob();

  const { error: uploadErr } = await supabase.storage.from('comprobantes').upload(path, blob, {
    contentType: mimeType || blob.type || 'application/octet-stream',
    upsert: false,
  });
  if (uploadErr) throw uploadErr;

  const { data: urlData } = supabase.storage.from('comprobantes').getPublicUrl(path);
  const publicUrl = urlData.publicUrl;

  const { error: rpcErr } = await supabase.rpc('insertar_comprobante', {
    p_cliente_id: clienteId,
    p_factura_id: facturaId,
    p_archivo_url: publicUrl,
  });
  if (rpcErr) {
    const { error: insErr } = await supabase.from('comprobantes').insert({
      cliente_id: clienteId,
      factura_id: facturaId,
      archivo_url: publicUrl,
    });
    if (insErr) throw insErr;
  }
}

export function formatFechaDisplay(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('es-AR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function formatValorCuenta(v: unknown): string {
  if (v == null || v === '') return '—';
  const n = Number(v);
  if (Number.isNaN(n)) return '—';
  return n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
