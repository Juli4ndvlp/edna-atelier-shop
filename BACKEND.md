# Backend de Cobijo

El backend vive dentro de este mismo proyecto, en `src/app/api`. Next.js sirve la
tienda y sus endpoints desde un solo servidor, así que no hace falta mantener otro
proyecto o proceso de backend por separado.

## Endpoints

| Ruta | Uso |
| --- | --- |
| `GET /api/health` | Comprueba la configuración y conexión a la base de datos. |
| `GET /api/products` | Consulta y filtra el catálogo. |
| `POST /api/orders` | Valida y crea pedidos con reserva de inventario. |
| `POST /api/newsletter` | Registra suscripciones al boletín. |
| `GET /api/cron/expire-orders` | Libera reservas vencidas; requiere secreto de cron. |

## Dónde está el código

- Rutas HTTP: `src/app/api/`
- Tablas PostgreSQL: `src/db/schema.ts`
- Conexión Drizzle/PostgreSQL: `src/db/index.ts`
- Lógica de catálogo y negocio: `src/lib/`
- Variables de ejemplo: `.env.example`

## Iniciarlo localmente

Desde esta carpeta (`C:\Users\Julian\Documents\cobijo`):

```powershell
npm run dev
```

La tienda y su backend estarán disponibles en `http://localhost:3000`. Comprueba
el backend en `http://localhost:3000/api/health`. Sin base configurada, el entorno
local puede usar el catálogo de demostración.

## Conectarlo más adelante a Supabase

En `.env.local`, guarda las cadenas privadas del proyecto:

```dotenv
DATABASE_URL=<transaction-pooler-de-supabase>
MIGRATION_DATABASE_URL=<conexion-directa-o-session-pooler>
```

`DATABASE_URL` es para la app; `MIGRATION_DATABASE_URL` es para preparar el
esquema. No publiques estas cadenas ni las guardes en Git. El procedimiento
completo está en [`docs/supabase-netlify.md`](docs/supabase-netlify.md); el orden
de despliegue está en [`docs/launch-runbook.md`](docs/launch-runbook.md).
