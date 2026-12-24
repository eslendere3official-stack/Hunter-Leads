# Hunter Leads

Plataforma de prospección B2B: eliges un lugar en el globo, ves sus negocios en el
mapa y, al abrir uno, obtienes su contacto, un diagnóstico y una propuesta que
revisas antes de enviar. Cada paso aparece cuando termina el anterior.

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

## De dónde salen los datos

- **Negocios**: [Overture Maps](https://overturemaps.org), un catálogo abierto que
  se lee directamente de sus archivos públicos, sin clave. La API descarga su índice
  al arrancar (unos segundos) y luego solo los bloques de la zona buscada.
- **Ciudades**: `apps/api/data/cities.json.gz`, extraído de Overture Maps.
- **Mapa de calles**: [OpenFreeMap](https://openfreemap.org), sin clave. El globo usa
  los archivos de `apps/web/public/map`.
- **Perfil**: el CV se lee en el navegador y no se envía. Solo se guardan, y se
  envían a Gemini al redactar, el nombre, las habilidades, los sectores y el texto
  que la persona confirma.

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
   - `PAGESPEED_API_KEY`: clave con *PageSpeed Insights API* activada.
   - `GEMINI_API_KEY`: clave de Google AI Studio. Sin ella, las propuestas se
     redactan con una plantilla.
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

Cada propuesta gasta 1 crédito y cada auditoría, 2 por intento; buscar es gratis.
`DAILY_INTEGRATION_LIMIT` (100) limita cada espacio y
`GLOBAL_DAILY_INTEGRATION_LIMIT` (1000), toda la aplicación.

## Límites conocidos

- No hay recuperación de contraseña: requiere un proveedor de correo.
- Las propuestas se envían desde tu propio correo o WhatsApp; la aplicación abre
  el mensaje ya escrito y registra el envío cuando lo marcas.
- Overture Maps no incluye valoraciones ni reseñas, y puede faltar la web de un
  negocio que sí la tiene: por eso la aplicación dice «no consta» y ofrece
  comprobarlo.
- Las cadenas y los lugares con poca certeza de existir no se muestran.
- Las teselas de OpenFreeMap son un servicio gratuito sin garantía de
  disponibilidad; para un uso intenso conviene contratar o alojar las propias.
