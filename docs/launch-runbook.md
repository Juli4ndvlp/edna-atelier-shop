# Runbook de puesta en marcha — EDNA ATELIER

Orden recomendado para abrir tráfico real. No usar CLI de Netlify: los deploys se
hacen desde el panel. No copiar secretos al repositorio ni a `.env.example`.

## 1. Supabase

1. Crear proyecto en el plan Free, región **South America (São Paulo)** y guardar
   la contraseña de base de datos en el gestor de secretos.
2. En **Project Settings → Database** activar **Enforce SSL**.
3. Copiar dos cadenas de **Connect**:
   - **Direct connection** (`:5432`): solo para `drizzle-kit` y el cargador.
   - **Transaction pooler** (`:6543`): la que usará Next.js en Netlify.
4. El plan Free pausa el proyecto tras 7 días sin actividad. Verificar que esté
   activo antes de cada revisión o configurar una alerta.

## 2. Esquema y catálogo (local)

En `.env.local`, en la raíz del repositorio:

```dotenv
MIGRATION_DATABASE_URL=<direct-connection-5432>?sslmode=require
DATABASE_URL=<transaction-pooler-6543>?sslmode=require
```

`MIGRATION_DATABASE_URL` tiene prioridad para cambios de esquema y para el
cargador; `drizzle.config.ts` rechaza el pooler `:6543` para migraciones.

```powershell
npx drizzle-kit push
npm run seed:real-catalog
```

En una base nueva no hay que aplicar `drizzle/0001_order_safety.sql`,
`drizzle/0002_reservation_expiry.sql` ni `drizzle/0003_product_variants.sql`:
`push` ya crea `admin_audit`, `reservation_expires_at`, `product_variants` y la
restricción de idempotencia. Esos SQL son solo para bases preexistentes. Revisar el
plan de Drizzle antes de aceptarlo.

Verificar que haya 3 categorías, 12 productos y 60 variantes por talla. Las tres
prendas que hoy comparten fotografía (`hoodie-oversize-sombra`, `hoodie-doble-capa-noche`
y `chaqueta-termica-andina`) deben recibir sus fotos propias antes de pautarlas.

## 3. Netlify

En **Site configuration → Environment variables**, agregar o confirmar:

| Variable | Valor |
| --- | --- |
| `DATABASE_URL` | Transaction pooler de Supabase (`:6543?sslmode=require`) |
| `ADMIN_PASSWORD` | Contraseña fuerte del panel (16+ caracteres) |
| `ADMIN_SESSION_SECRET` | Aleatoria, 32+ caracteres, independiente |
| `CRON_SECRET` | Aleatoria, 32+ caracteres, independiente |
| `TRUSTED_CLIENT_IP_HEADER` | `x-nf-client-connection-ip` |
| `NEXT_PUBLIC_SITE_URL` | Dominio HTTPS canónico final (p. ej. `https://ednaatelier.com`) |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Número internacional real con prefijo `57` (p. ej. `573153840957`) |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | Flujo web GA4 `G-WY34VL7QBY` (EDNA ATELIER) |

`NEXT_PUBLIC_GA_MEASUREMENT_ID` es el ID del flujo web de GA4. Sin ese valor no
se carga ni se mide nada; con él, el tag solo se descarga después del opt-in de
analítica y se retira al revocar. La integración usa el tag directo de GA4; no
añadir también el snippet de Google Tag Manager (`GTM-...`) porque duplicaría
las mediciones.

El build ya está fijado en `netlify.toml` (`npm run build`, publish `.next`,
Node 22). Hacer **Trigger deploy → Deploy site** desde el panel.

Antes de confiar en el rate limit, confirmar en el panel/proxy que Netlify
sobrescribe la cabecera `x-nf-client-connection-ip` enviada por el visitante: si
no la sanea, cualquier persona podría falsificar su IP. El código falla cerrado
si la cabecera falta o es inválida.

## 4. Cron de expiración

La ejecución periódica vive en Netlify: `netlify/functions/expire-orders.mjs` es
una Scheduled Function que corre cada 15 minutos, toma `CRON_SECRET` y la URL
pública del propio panel y llama a `/api/cron/expire-orders`. No requiere
secretos en GitHub ni un servicio externo.

Requisitos en **Site configuration → Environment variables**:

- `CRON_SECRET` (32+ caracteres, independiente de `ADMIN_SESSION_SECRET`).
- `NEXT_PUBLIC_SITE_URL` con el dominio HTTPS canónico.

Verificar en **Logs → Functions → expire-orders** que la primera ejecución
programada devuelve `expire-orders 200: {"ok":true,...}`. No marcar completo
hasta verla.

`.github/workflows/expire-orders.yml` queda como disparo manual de respaldo
(`workflow_dispatch`) y solo necesita `COBIJO_CRON_URL` y `COBIJO_CRON_SECRET`
si se usa.

## 5. Verificación tras el deploy

1. `GET /api/health` → HTTP 200 y
   `{"ok":true,"mode":"database","siteUrlConfigured":true,"whatsappConfigured":true,"clientIpHeaderConfigured":true,"adminConfigured":true,"cronConfigured":true}`.
   Si falta cualquiera de las tres últimas, el deploy responde 503
   `env-unconfigured` a propósito.
2. `/` y `/tienda` muestran las 12 prendas reales, nunca datos semilla. Si la DB
   falla, debe verse un error visible, no catálogo de demostración.
3. `/checkout`, `/privacidad`, `/cookies`, `/terminos` responden 200.
4. En el HTML: canonical del dominio configurado (`NEXT_PUBLIC_SITE_URL`) y enlaces
   `https://wa.me/57...` con prefijo internacional. Ningún enlace al número demo.
5. Las respuestas incluyen CSP con nonce por request, HSTS y
   `X-Frame-Options: DENY`.
6. En el navegador, sin consentimiento no hay solicitudes a Google; al revocar,
   se expiran las cookies `_ga`.
7. Probar una orden controlada: recotización, reserva de stock, WhatsApp y
   resumen `/pedido/[code]`. Avisar al negocio antes de generarla o usar un
   deploy de preview con base separada. Cancelar/devolver para liberar stock y
   comprobar que no se repone dos veces.
8. Revisar `/admin`: login, cambio de estado y stock, y registros en
   `admin_audit`.

## 6. Después de abrir tráfico

- Crear propiedad y stream de GA4, obtener el Measurement ID y recién entonces
  configurar `NEXT_PUBLIC_GA_MEASUREMENT_ID` y repetir la prueba de consentimiento.
- Enviar `sitemap.xml` a Search Console y revisar indexación/canonicales.
- Medir Core Web Vitals en campo antes de decidir migrar rutas a Astro. El pilot
  legal de Astro sigue siendo solo preview; no enrutarlo a producción todavía.
