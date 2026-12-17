# Papira · Vue 3

Editor de PDF local en español con Vue 3, TypeScript, Pinia, Vite, MuPDF.js y Tesseract.js. No usa una API remota, no tiene cuentas ni guarda copias de los archivos en el servidor.

## Abrir directamente

Después de ejecutar `npm run build`, abre **dist/index.html** en un navegador moderno con JavaScript y WebAssembly. El HTML de la raíz es la entrada de Vite y requiere el servidor de desarrollo.

1. Elige **Probar con un ejemplo** para explorar la guía de Patagonia o **Abrir PDF** para trabajar con archivos propios.
2. En **Editar**, pulsa una línea de texto del documento. Escribe sobre la hoja y confirma con **Aplicar** o Enter. Esc cancela la edición. El panel de propiedades permite cambiar la fuente, el tamaño y el color.
3. **Texto** crea una nueva caja. Usa Mayús + Enter para otra línea y arrastra la caja después de aplicar. **Reemplazar** busca coincidencias exactas en las líneas editables de todas las páginas. Una sustitución puede alterar el espaciado, por lo que conviene revisar el resultado.
4. **Imagen** permite insertar un PNG, JPEG o WebP. Arrastra el control de la esquina para cambiar su tamaño. Mayús + clic selecciona varios elementos añadidos o modificados. Arrástralos juntos para alinearlos con el centro de la hoja. Mantén Alt para moverlos sin ajuste. Supr borra la selección.
5. En la columna izquierda puedes unir documentos y rotar, eliminar o reordenar páginas. En móvil se abre desde el primer icono de la barra.
6. Ctrl o Cmd + Z deshace el cambio. Añade Mayús para rehacer. El historial abarca los últimos 60 cambios de la sesión. Usa Ctrl o Cmd + S o **Descargar** para elegir entre PDF completo, páginas específicas (por ejemplo 3, 1-2) o PNG de la página actual. El original permanece intacto.

## Imágenes, OCR y exportación

- **Imágenes a PDF** crea una página por cada PNG, JPEG o WebP. Puedes ordenarlas con el panel de páginas antes de descargar.
- **Reconocer texto** abre un PDF o una imagen. En el editor pulsa **OCR** para leer la página actual en español. Revisa el resultado, cópialo o guárdalo como TXT antes de cerrar el cuadro. El modelo y el motor se incluyen en el HTML. El reconocimiento puede equivocarse, en especial en fotografías borrosas o manuscritos. El escaneo sigue siendo una imagen y el texto reconocido no se incrusta en el PDF.
- En **Descargar**, puedes añadir una marca de agua centrada y numerar al pie las páginas del PDF según el orden de exportación. Estas opciones solo afectan a la copia descargada.
- La compresión **Básica** comprime los flujos del PDF. **Optimizada** también busca recursos duplicados. **Alta** intenta recomprimir con JPEG las imágenes RGB grandes compatibles y puede reducir su calidad. El tamaño final depende del contenido.

## Datos locales

El autoguardado es opcional. Activarlo conserva en IndexedDB un único borrador con los PDF originales completos, imágenes y ediciones aplicadas. Volver a la portada no elimina la copia. Para quitarla desactiva el interruptor o usa la papelera junto al borrador. El modo privado, los permisos del navegador, borrar los datos del sitio o mover el HTML pueden afectar a la recuperación. Descarga el resultado antes de salir.

## Diseño y estructura

Las vistas de la portada y el editor se incluyen en la carpeta vistas. La tipografía combina Lora para títulos con Manrope en la interfaz. La ilustración original de la Patagonia se comparte entre la portada y el documento de ejemplo. El modo oscuro modifica la interfaz y conserva los colores del PDF.

- `src/Welcome.vue` contiene la portada y los accesos a herramientas.
- `src/App.vue` coordina el editor, la selección y los gestos.
- `src/document.ts` gestiona el documento y el historial con Pinia.
- `src/usePreview.ts` y `src/Thumbnail.vue` generan la vista previa y las miniaturas visibles.
- `src/engine.ts` conecta la interfaz con `src/engine.worker.ts` mediante Comlink. El motor de `src/pdf.ts` lee, edita y exporta PDF en segundo plano.
- `src/ExportDialog.vue` y `src/OcrDialog.vue` se encargan de las descargas y del reconocimiento local, respectivamente.
- `src/geometry.ts` calcula movimientos y dimensiones. `src/draft.ts` conserva el borrador local.

## Desarrollo

Usa Node.js 22.13 o posterior de la rama 22, o Node.js 24. Ejecuta los comandos desde la carpeta que contiene `package.json`.

```sh
npm ci
npm run dev
```

Para comprobar los tipos, ejecutar las pruebas del motor y generar la versión autónoma, usa los siguientes comandos.

```sh
npm run typecheck
npm test
npm run build
```

El archivo generado en `dist/index.html` pesa unos 21 MB e incluye WebAssembly, los dos motores y el modelo en español. Puedes publicar la carpeta `dist` como sitio estático. El repositorio excluye `node_modules` y `dist`.

Después de compilar, prueba el HTML sin conexión en Chromium. La primera instalación del navegador requiere conexión. Si ya tienes un ejecutable compatible, puedes omitir la instalación e indicar su ruta en la variable de entorno `CHROMIUM_PATH`.

```sh
npx playwright install chromium
npm run test:browser
```

Las pruebas de navegador comprueban la edición de texto, el historial, la recuperación del borrador, la vista móvil, el contenido del PDF descargado y el OCR de una imagen generada para la prueba.

## Alcance

- El motor extrae líneas horizontales y elimina sus caracteres mediante una operación de redacción de MuPDF. Luego escribe texto PDF seleccionable con la fuente y el color indicados. Si la línea combina estilos, se usa un único estilo para el reemplazo.
- La edición se hace por línea, sin redistribución de párrafos. Una página escaneada sin capa de texto admite OCR y anotaciones. Los fragmentos girados, los textos convertidos en curvas y las fuentes con mapas de caracteres especiales pueden no detectarse correctamente.
- Papira intenta reutilizar las fuentes simples Type 1 o TrueType con codificación WinAnsi cuando reconoce los caracteres de la sustitución. En otros casos, usa Helvetica, Times o Courier y sus variantes. Admite español y símbolos latinos comunes. Las métricas pueden variar respecto de la tipografía original. Comprueba especialmente columnas, fondos, líneas muy próximas y textos que pueden superponerse.
- Los PDF cifrados con contraseña no son compatibles. Unir páginas puede perder formularios, enlaces y anotaciones del documento añadido. Una firma dibujada no es una firma criptográfica. Modificar un documento firmado puede invalidar su firma.
- Cubrir pone un rectángulo blanco. No uses esta aplicación para anonimizar información confidencial ni para certificar su eliminación completa.
- La edición de documentos muy grandes puede requerir bastante memoria y tiempo.

## Dependencias

El motor mupdf 1.28.6 de Artifex se ofrece bajo AGPL-3.0-or-later y también dispone de licencia comercial. Revisa las condiciones antes de publicar o distribuir el proyecto. Se incluye el texto en licencias/MuPDF.txt y los avisos de Vue, Lucide, Manrope y Lora en licencias/. Ver también https://mupdf.com y https://artifex.com/licensing/.

En `licencias/` también se incluyen los avisos de Pinia, Comlink y Tesseract.js. El OCR usa Tesseract.js y Tesseract.js Core (Apache 2.0), con el modelo en español de `@tesseract.js-data/spa` (variante `4.0.0_best_int`).
