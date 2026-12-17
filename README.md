# Papira · Vue 3

Editor de PDF local en español con Vue 3, Vite y MuPDF.js. No usa una API remota, no tiene cuentas ni guarda copias de los archivos en el servidor.

## Abrir directamente

Extrae el ZIP. Abre **dist/index.html** en un navegador moderno con JavaScript y WebAssembly. El HTML de la raíz es la entrada de Vite y requiere el servidor de desarrollo.

1. Elige **Probar con un ejemplo** para explorar la guía de Patagonia o **Abrir PDF** para trabajar con archivos propios.
2. En **Editar**, pulsa una línea de texto del documento. Escribe sobre la hoja y confirma con **Aplicar** o Enter. Esc cancela la edición. El panel de propiedades permite cambiar la fuente, el tamaño y el color.
3. **Texto** crea una nueva caja. Usa Mayús + Enter para otra línea y arrastra la caja después de aplicar. **Reemplazar** busca coincidencias exactas en las líneas editables de todas las páginas. Una sustitución puede alterar el espaciado, por lo que conviene revisar el resultado.
4. **Imagen** permite insertar un PNG, JPEG o WebP. Arrastra el control de la esquina para cambiar su tamaño. Mayús + clic selecciona varios elementos añadidos o modificados. Arrástralos juntos para alinearlos con el centro de la hoja. Mantén Alt para moverlos sin ajuste. Supr borra la selección.
5. En la columna izquierda puedes unir documentos y rotar, eliminar o reordenar páginas. En móvil se abre desde el primer icono de la barra.
6. Ctrl o Cmd + Z deshace el cambio. Añade Mayús para rehacer. El historial abarca los últimos 60 cambios de la sesión. Usa Ctrl o Cmd + S o **Descargar** para elegir entre PDF completo, páginas específicas (por ejemplo 3, 1-2) o PNG de la página actual. El original permanece intacto.

## Datos locales

El autoguardado es opcional. Activarlo conserva en IndexedDB un único borrador con los PDF originales completos, imágenes y ediciones aplicadas. Volver a la portada no elimina la copia. Para quitarla desactiva el interruptor o usa la papelera junto al borrador. El modo privado, los permisos del navegador, borrar los datos del sitio o mover el HTML pueden afectar a la recuperación. Descarga el resultado antes de salir.

## Diseño y estructura

Las vistas de la portada y el editor se incluyen en la carpeta vistas. La tipografía combina Lora para títulos con Manrope en la interfaz. La ilustración original de la Patagonia se comparte entre la portada y el documento de ejemplo. El modo oscuro modifica la interfaz y conserva los colores del PDF.

- src/Welcome.vue contiene la portada y los accesos a herramientas.
- src/App.vue organiza el editor, la selección, el historial y la exportación.
- src/Thumbnail.vue genera las miniaturas cercanas al área visible.
- src/pdf.js gestiona la lectura, la redacción y la escritura de contenido PDF.
- src/geometry.js calcula el movimiento de grupos y las dimensiones de imágenes.
- src/draft.js gestiona el borrador local.

## Desarrollo

Node.js 22.12 o posterior de la rama 22, o Node.js 24. Usa npm desde la carpeta que contiene package.json.

```sh
npm ci
npm run dev
```

`npm test` ejecuta las pruebas de sustitución, eliminación, anotación, organización y geometría. `npm run build` genera un HTML autónomo en dist. Para publicar el sitio estático puedes usar esa carpeta. El archivo incluye el motor WebAssembly y pesa unos 14 MB. Vite puede emitir avisos sobre módulos de Node que MuPDF reserva para ejecución fuera del navegador.

Puedes iniciar tu propio repositorio desde esta carpeta. El .gitignore excluye node_modules y dist. Las dependencias se reconstruyen con el archivo de bloqueo.

## Alcance

- El motor extrae líneas horizontales y elimina sus caracteres mediante una operación de redacción de MuPDF. Luego escribe texto PDF seleccionable con la fuente y el color indicados. Si la línea combina estilos, se usa un único estilo para el reemplazo.
- No hay OCR ni redistribución automática de párrafos. Una página escaneada sin capa de texto admite anotaciones. Los fragmentos girados, los textos convertidos en curvas y las fuentes con mapas de caracteres especiales pueden no detectarse correctamente.
- Se usan Helvetica, Times y Courier y sus variantes, con codificación WinAnsi. Admite español y símbolos latinos comunes. Las métricas pueden variar respecto de la tipografía original. Comprueba especialmente columnas, fondos, líneas muy próximas y textos que pueden superponerse.
- Los PDF cifrados con contraseña no son compatibles. Unir páginas puede perder formularios, enlaces y anotaciones del documento añadido. Una firma dibujada no es una firma criptográfica. Modificar un documento firmado puede invalidar su firma.
- Cubrir pone un rectángulo blanco. No uses esta aplicación para anonimizar información confidencial ni para certificar su eliminación completa.
- Optimizar tamaño comprime flujos y busca objetos duplicados. La reducción depende del contenido. La edición de documentos muy grandes puede requerir bastante memoria y tiempo.

## Dependencias

El motor mupdf 1.28.6 de Artifex se ofrece bajo AGPL-3.0-or-later y también dispone de licencia comercial. Revisa las condiciones antes de publicar o distribuir el proyecto. Se incluye el texto en licencias/MuPDF.txt y los avisos de Vue, Lucide, Manrope y Lora en licencias/. Ver también https://mupdf.com y https://artifex.com/licensing/.
