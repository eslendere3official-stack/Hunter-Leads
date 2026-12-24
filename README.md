# Hunter Leads

Plataforma de prospección B2B: busca negocios locales, audita sus sitios web y
redacta propuestas comerciales que revisas antes de enviar.

- `apps/web`: interfaz (React + Vite)
- `apps/api`: API (Express, Better Auth). En producción también sirve la web
- `apps/worker`: ejecuta las auditorías en segundo plano (BullMQ)
- `packages/database`: esquema y migraciones (Prisma + PostgreSQL)
- `packages/shared`: tipos y validaciones comunes

## Desarrollo local

Necesitas Node 22.12 o superior y Docker.

```bash
cp .env.example .env    # cambia BETTER_AUTH_SECRET y AUTH_ALLOWED_EMAILS
docker compose up -d
npm ci
npm run build
npm run db:deploy
```

Para registrarte con contraseña, pon `AUTH_ALLOW_PASSWORD_SIGNUP=true` en `.env`.
Después arranca cada proceso en una terminal:

```bash
npm run dev:api
npm run dev:worker
npm run dev:web         # http://localhost:5173
```

Con `INTEGRATIONS_MODE=demo` los negocios y las auditorías son ficticios y no se
llama a ningún proveedor. Con `live` se usan solo datos reales: si falta una
clave, esa función muestra un error en lugar de inventar resultados.

## Pruebas

```bash
npm run typecheck && npm run lint && npm test
npm run test:integration
```

Las pruebas de integración necesitan PostgreSQL y Redis y **borran auditorías y
leads**: apunta `DATABASE_URL` a una base de datos de pruebas.

## Publicar en Render

1. En Render, elige **New > Blueprint** y selecciona este repositorio.
   `render.yaml` crea la web, el worker, PostgreSQL y la cola.
2. Rellena los valores que pide:
   - `AUTH_ALLOWED_EMAILS`: correos que pueden registrarse, separados por comas.
   - `GOOGLE_MAPS_API_KEY`: clave con *Places API (New)* activada.
   - `PAGESPEED_API_KEY`: clave con *PageSpeed Insights API* activada.
   - `GEMINI_API_KEY`: clave de Google AI Studio.
3. Abre la dirección que asigna Render y regístrate enseguida: el correo no se
   verifica, así que la primera persona que use una dirección invitada se queda
   con la cuenta.
4. Cuando todas las personas invitadas tengan cuenta, cambia
   `AUTH_ALLOW_PASSWORD_SIGNUP` a `false`.

Si usas un dominio propio, define `APP_ORIGIN` y `AUTH_BASE_URL` con su URL
completa. Para entrar con Google, crea un cliente OAuth con la redirección
`https://TU-DOMINIO/api/auth/callback/google` y define `GOOGLE_CLIENT_ID` y
`GOOGLE_CLIENT_SECRET`.

### Límites de gasto

Cada búsqueda y cada propuesta gastan 1 crédito; cada auditoría, 2 por intento.
`DAILY_INTEGRATION_LIMIT` (100) limita cada espacio y
`GLOBAL_DAILY_INTEGRATION_LIMIT` (1000), toda la aplicación.

## Límites conocidos

- No hay recuperación de contraseña: requiere un proveedor de correo.
- Las propuestas se envían desde tu propio correo o WhatsApp; la aplicación abre
  el mensaje ya escrito y registra el envío cuando lo marcas.
- Los datos de Google Places se guardan sin caducidad. Revisa los
  [términos de Google](https://developers.google.com/maps/documentation/places/web-service/policies)
  antes de abrir el producto a terceros.
