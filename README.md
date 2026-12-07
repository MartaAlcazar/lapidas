# 🪦 El Cementerio de la Fiesta — Juego de Diseño e Impresión de Lápidas

Aplicación web para celebraciones: cada invitado entra desde su móvil (en **4G/5G** desde internet o en **Wi-Fi local**), esculpe su propia lápida en piedra realista y la coloca en el **Cementerio en directo** para votar y luego imprimirla en **impresora térmica de tickets (58mm / 80mm)** o **formato Polaroid / foto pequeña**.

---

## ☁️ Opción 1: Publicar gratis en Netlify (URL fija para 4G/5G y WhatsApp)

Todo el backend serverless ya está preparado en `netlify/functions/` con almacenamiento persistente **Netlify Blobs** (lápidas, votos, ajustes e imágenes PNG sin configurar bases de datos externas).

### Pasos para publicarla en 2 minutos

1. Sube esta carpeta a un repositorio en **GitHub** (puede ser privado o público).
2. Entra en [app.netlify.com](https://app.netlify.com/) → **Add new site** → **Import an existing project** → elige tu repositorio.
3. Netlify leerá automáticamente `netlify.toml` y `package.json`:
   - **Publish directory**: `public`
   - **Functions directory**: `netlify/functions`
4. Pulsa **Deploy site**. ¡En ~30 segundos tendrás una URL pública tipo `https://tu-fiesta.netlify.app`!
5. Comparte el enlace por **WhatsApp** (tienes el botón **💬 WhatsApp** en el panel de impresión y en el modal del QR) o proyecta el **Modo Proyector** el día de la fiesta.

### Opcional: Proteger el borrado y ajustes con PIN de anfitrión

Como la web es pública, si quieres evitar que un invitado borre lápidas o cambie el nombre de la fiesta:
1. En Netlify ve a **Site configuration → Environment variables**.
2. Crea una variable llamada `HOST_PIN` con el código que quieras (ej. `2026`).
3. Redespliega el sitio. Al intentar borrar, marcar como impresa o cambiar el nombre de la fiesta, la web te pedirá ese PIN.

---

## 🏠 Opción 2: Ejecutar en red local Wi-Fi (sin internet)

1. Conecta el ordenador al mismo Wi-Fi que los móviles.
2. Haz doble clic en `iniciar_cementerio.bat` (o ejecuta `python server.py 8080`).
3. Permite el acceso a Python en **Redes privadas** si Windows Firewall lo solicita.
4. En el navegador se abrirá el Cementerio y podrás mostrar el código QR local.

---

## Qué incluye cada vista

- **⚒️ Esculpir (`/`)**: 7 formas clásicas, 6 piedras procedimentales, musgo y grietas, 5 tipografías, grabado cincelado / oro antiguo, 10 ornamentos, **medallón de porcelana con selfie/foto** y generador **✨ Inspírame** + **🎲 Sorpréndeme**.
- **🕯️ Cementerio (`/cementerio`)**: galería en directo, velas 🕯️, flores 🌹, votaciones por categoría (😂 Más Graciosa, 🎭 Más Dramática, ✍️ Mejor Epitafio), **Podio de premios** y **📽️ Modo Proyector / TV** con QR.
- **🖨️ Imprimir (`/imprimir`)**: cola de pendientes/impresas, **Tickets térmicos 58mm y 80mm** con tramado B&N real (*Atkinson*, *Floyd-Steinberg*, *Alto Contraste*) y línea de corte `✂`, **Tarjeta Polaroid**, **Hoja A4 de 4 Polaroids** y descarga de **PNG listo para app de impresora Bluetooth**.
