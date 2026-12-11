# Servidor de WhatsApp (Evolution API)

Envía las alertas de incidencias por WhatsApp. Necesita un servidor encendido 24/7, porque mantiene abierta la sesión de WhatsApp. No funciona en Vercel.

## Opción A: VPS con Docker (recomendada)

Cualquier VPS con 1 GB de RAM sirve (DigitalOcean, Hetzner, Contabo, etc.).

```bash
# en el servidor
git clone https://github.com/jcartinmnz/Bread-House-quejas.git
cd Bread-House-quejas/deploy/evolution-api
cp .env.example .env
# edita .env: SERVER_URL, AUTHENTICATION_API_KEY (openssl rand -hex 32), POSTGRES_PASSWORD (openssl rand -hex 16)
docker compose up -d
```

Ponle HTTPS con un dominio (por ejemplo, Caddy: `evo.tudominio.com { reverse_proxy localhost:8080 }`).

## Opción B: Railway

1. Nuevo proyecto → **Deploy a Docker image** → `evoapicloud/evolution-api:v2.3.8`.
2. Agrega un servicio **PostgreSQL** al mismo proyecto.
3. En el servicio de Evolution, agrega un **Volume** montado en `/evolution/instances`.
4. Variables: las de `.env.example`, con `DATABASE_CONNECTION_URI=${{Postgres.DATABASE_URL}}`.
5. En **Networking**, genera un dominio público (puerto 8080).

## Conectar con la plataforma

En Vercel → proyecto `breadhouse-api` → Settings → Environment Variables:

| Variable | Valor |
|---|---|
| `EVOLUTION_API_URL` | la URL pública del servidor (`SERVER_URL`) |
| `EVOLUTION_API_KEY` | el mismo valor que `AUTHENTICATION_API_KEY` |
| `EVOLUTION_INSTANCE` | `breadhouse` |
| `WHATSAPP_ADMIN_NUMBERS` | números que reciben las alertas, con código de país: `50688887777,50677776666` |
| `WHATSAPP_PANEL_PASSWORD` | contraseña para la página del QR |

Vuelve a publicar `breadhouse-api` y abre **https://breadhouse-api.vercel.app/api/whatsapp**: ingresa la contraseña, toca **Conectar número** y escanea el QR desde WhatsApp → *Dispositivos vinculados* en el teléfono del número emisor. Después, **Enviar mensaje de prueba**.
