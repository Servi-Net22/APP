# Servi-Net — app móvil (Expo)

Cliente nativo **aparte** del sitio web: misma API **Supabase**, sin cambiar el hosting del portal.

## Requisitos

- Node 20+
- **Expo SDK 54** — misma generación que la **Expo Go** actual en App Store / Play (en iPhone solo existe la última Expo Go; el proyecto debe usar el mismo SDK).
- Cuenta [Expo](https://expo.dev) (para builds de tienda más adelante con EAS)

## Configuración

1. En esta carpeta (`mobile/`):

   ```bash
   cp .env.example .env
   ```

2. Editá `.env` y pegá **URL** y **anon key** del mismo proyecto que usa `portal.js` / `portal-clientes.html` (Supabase → Settings → API).

3. Instalación y arranque:

   ```bash
   npm install
   npm start
   ```

   Si aparece **Network request failed**:
   - En la app mirá la línea **«Conexión con Supabase»**: si también falla, es red/firewall/VPN o URL mal copiada.
   - Reiniciá Metro con caché limpia: `npx expo start -c`.
   - En `.env`, la URL debe ser `https://….supabase.co` (https, sin barra final).
   - Si el ping está **OK** pero el login falla, en Supabase → **Settings → API** probá pegar la clave **anon** en formato **JWT** (`eyJ…`) en `EXPO_PUBLIC_SUPABASE_ANON_KEY` en lugar de `sb_publishable_…`.

   Polyfills incluidos: `react-native-get-random-values` y `react-native-url-polyfill` (requeridos por Supabase en React Native).

   Luego escaneá el QR con **Expo Go** o pulsá `a` / `i` para emulador.

## Relación con la web

| | Web (producción) | Esta app |
|---|------------------|----------|
| Ubicación | Archivos estáticos en tu hosting | Carpeta `mobile/` |
| Backend | Supabase | **El mismo** proyecto Supabase |
| Cambios en el portal | No requeridos por esta app | Solo variables `.env` locales |

Para **login con enlace por email** en la app, más adelante habrá que registrar en Supabase el **scheme** de deep link (p. ej. `servinet://`) en Authentication → URL configuration.

## Publicar en App Store / Play Store

1. Instalá EAS CLI: `npm install -g eas-cli`
2. `eas login` y `eas build:configure` dentro de `mobile/`
3. Seguí la guía [Expo EAS Submit](https://docs.expo.dev/submit/introduction/)

## Estructura

- `App.tsx` — pantalla inicial (comprobar sesión Supabase)
- `src/lib/supabase.ts` — cliente con persistencia de sesión en el dispositivo
