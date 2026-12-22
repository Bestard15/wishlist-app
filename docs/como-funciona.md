# Cómo funciona Wishy

## Quién ve qué
- Cada persona entra con usuario y PIN de 6 cifras, y tiene un ID de 8 caracteres. Con el ID se ve su lista general.
- Cada deseo es para todos, para personas concretas, para un grupo o solo para su dueño.
- «Ideal si es de…» recomienda quién debería regalarlo sin ocultárselo a los demás.
- En un grupo todos ven la lista general de todos. Al salir se pierde el acceso en el acto.
- Quitar a alguien cambia el ID, para que no vuelva a entrar con el antiguo.
- Quién ha pillado un regalo lo saben los demás, nunca el dueño: lo impide `firestore.rules`, no la pantalla.
- La lista antigua guardaba cada deseo junto a quién lo tenía pillado: tras importarla, nadie puede volver a leer la suya.
- Un deseo eliminado se guarda oculto 30 días para avisar a quien ya lo hubiera pillado.
- Las ideas para otros (con cuenta o sin ella) solo las ve quien las apunta.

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
