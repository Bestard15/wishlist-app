# Cómo funciona Wishy

## Quién ve qué
- Cada persona entra con usuario y PIN de 6 cifras, y tiene un ID de 8 caracteres. Con el ID se ve su lista general.
- Cada deseo es para todos, para personas concretas, para un grupo o solo para su dueño.
- Al abrir el enlace de una persona, su lista se añade sola. Enseñarle la propia, o entrar en un grupo, se pregunta siempre.
- «Pedir la suya» deja una petición en `requests`, que sale al abrir la app. También se puede avisar con un enlace (`&ver=1`). Decide el dueño: sin su sí no se ve nada. Solo se puede pedir a quien ya ve la lista propia.
- «Ideal si es de…» recomienda quién debería regalarlo sin ocultárselo a los demás.
- En un grupo todos ven la lista general de todos. Al salir se pierde el acceso en el acto.
- Quitar a alguien cambia el ID, para que no vuelva a entrar con el antiguo.
- Quién ha pillado un regalo lo saben los demás, nunca el dueño: lo impide `firestore.rules`, no la pantalla.
- La lista antigua guardaba cada deseo junto a quién lo tenía pillado: tras importarla, nadie puede volver a leer la suya.
- Un deseo eliminado se guarda oculto 30 días para avisar a quien ya lo hubiera pillado.
- Las ideas para otros (con cuenta o sin ella) son de quien las apunta. Puede compartirlas con un grupo: las ven todos menos quien recibe el regalo.
- Si la ficha no está vinculada a un usuario, la app pregunta quién es antes de compartir. Quien entra después en el grupo no ve las ideas anteriores hasta que el autor se las enseña: podría ser justo quien las recibe.
- La sesión se queda en el dispositivo hasta que se cierra. Cambiar el PIN es la forma de echar a quien lo sepa.

## Probar en local (datos ficticios)
1. `npm run emulators`
2. `npm run local` y abrir http://localhost:5180
3. `npm test` (privacidad) y `npx playwright test` (uso con varias personas)

## Publicar por primera vez
1. Copia de seguridad de la base actual.
2. Activar «Correo y contraseña» (el usuario se guarda como dirección interna, ver `src/account.js`) en Firebase Authentication del proyecto `wishlist-duo`.
3. Publicar `firestore.rules`. Desde aquí la versión antigua deja de funcionar.
4. Subir el código a `main`.
5. Las dos personas de la versión de pareja crean su cuenta y pulsan «Traer mi lista de la app anterior» con su nombre y PIN de antes.
   Los datos antiguos quedan de solo lectura; se borran cuando ambos confirmen que está todo.
- Al pegar un enlace, el precio sale de la ficha que la tienda publica para los buscadores (`api/_price.js`), solo en euros y solo si el campo está vacío. Si la tienda bloquea la consulta, se queda en blanco.
- El resumen de Regalar (`src/summary.js`) suma lo comprado y lo pendiente. «Comprado» es un apunte privado en `private/bought`. Lo entregado hace más de 45 días deja de contar.
