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

/**
 * Sitio web público (p. ej. página principal Servi-Net). Opcional.
 * Si está definida, la sección "Web" de la app la muestra primero; si no, se usa el portal.
 */
export function getPublicSiteUrl(): string | null {
  const u = process.env.EXPO_PUBLIC_SITE_URL?.trim();
  if (!u) return null;
  if (!/^https?:\/\//i.test(u)) return null;
  return u;
}

/** URL que muestra la sección web al inicio: sitio público o, si no hay, portal. */
export function getWebSectionUrl(): string | null {
  return getPublicSiteUrl() ?? getPortalWebUrl();
}
