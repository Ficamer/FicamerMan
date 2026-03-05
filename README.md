# Postman Clone

Una pequeña aplicación web que permite enviar peticiones HTTP a cualquier URL, similar a Postman.

## Requisitos
- Node.js (versión 14 o superior)
- npm (v6+)

## Instalación
```bash
# Desde la carpeta del proyecto
npm install
```

## Ejecutar la aplicación
```bash
npm start
```

La aplicación se iniciará en `http://localhost:3000`. Abra esa URL en su navegador y podrá:
- Introducir la URL a la que desea hacer la petición.
- Seleccionar el método HTTP (GET, POST, PUT, DELETE, PATCH, HEAD).
- Opcionalmente añadir cabeceras en formato JSON.
- Opcionalmente añadir un cuerpo (para métodos que lo permitan).

La respuesta mostrará el código de estado, las cabeceras y el cuerpo devuelto.

## Estructura del proyecto
- `server.js` – servidor Express que sirve los archivos estáticos y el endpoint `/api/request` que realiza la petición real usando **node-fetch**.
- `public/`
  - `index.html` – interfaz de usuario.
  - `script.js` – lógica del cliente que envía la petición al servidor y muestra la respuesta.
- `package.json` – dependencias (`express`, `node-fetch`).

## Notas
- Las cabeceras deben ser un JSON válido; de lo contrario se mostrará una alerta.
- Para métodos `GET` y `HEAD` el cuerpo no se envía.
- La aplicación está pensada para propósitos de prueba y desarrollo, no para producción.
