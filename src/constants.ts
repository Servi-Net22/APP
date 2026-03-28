/** Mismo enlace de soporte/reclamos que el portal web (portal-clientes.html). */
export const SOPORTE_RECLAMOS_URL = 'http://www.servinet.com.ar/OTickets/upload/';

/**
 * URL pública del portal (HTML) para verlo dentro de la app con WebView.
 * Ej: https://tudominio.com/portal-clientes.html
 */
export function getPortalWebUrl(): string | null {
  const u = process.env.EXPO_PUBLIC_PORTAL_WEB_URL?.trim();
  if (!u) return null;
  if (!/^https?:\/\//i.test(u)) return null;
  return u;
}
