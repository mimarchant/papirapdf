# Papira · Vue 3

Editor de PDF local en español con Vue 3, TypeScript, Pinia, Vite, MuPDF.js y Tesseract.js. No usa una API remota, no tiene cuentas ni guarda copias de los archivos en el servidor.

## Usar Papira

Abre la [web de Papira](https://papirapdf.mimarchtt.workers.dev/) o genera el archivo autónomo con `npm run build:offline` y abre **dist-offline/index.html** con doble clic. Usa un navegador moderno compatible con JavaScript y WebAssembly.

1. Elige **Probar con un ejemplo** para explorar la guía de Patagonia o **Abrir PDF** para trabajar con archivos propios.
2. En **Editar**, pulsa una línea de texto del documento. Escribe sobre la hoja y confirma con **Aplicar** o Enter. Esc cancela la edición. El panel de propiedades permite cambiar la fuente, el tamaño y el color.
3. **Texto** crea una nueva caja. Usa Mayús + Enter para otra línea y arrastra la caja después de aplicar. **Reemplazar** busca coincidencias exactas en las líneas editables de todas las páginas. Una sustitución puede alterar el espaciado, por lo que conviene revisar el resultado.
4. **Imagen** permite insertar un PNG, JPEG o WebP. Arrastra el control de la esquina para cambiar su tamaño. Mayús + clic selecciona varios elementos añadidos o modificados. Arrástralos juntos para alinearlos con el centro de la hoja. Mantén Alt para moverlos sin ajuste. Supr borra la selección.
5. En la columna izquierda puedes unir documentos y rotar, eliminar o reordenar páginas. En móvil se abre desde el primer icono de la barra.
6. Ctrl o Cmd + Z deshace el cambio. Añade Mayús para rehacer. El historial abarca los últimos 60 cambios de la sesión. Usa Ctrl o Cmd + S o **Descargar** para elegir entre PDF completo, páginas específicas (por ejemplo 3, 1-2) o PNG de la página actual. El original permanece intacto.

En pantallas pequeñas, la barra del editor muestra **Editar**, **Texto** e **Imagen**. Abre **Más** para resaltar, dibujar, firmar, cubrir, reconocer texto o buscar y reemplazar.

## Comparar dos versiones

En la portada, elige **Comparar PDF** junto a **Herramientas rápidas** y selecciona el original y la nueva versión. Desde el editor puedes usar **Comparar** para tomar el documento abierto con sus ediciones aplicadas como original. En móvil lo encontrarás en **Más**. El segundo archivo se utiliza exclusivamente en la comparación.

Papira muestra la versión original en naranja y la nueva en verde. Usa **Siguiente cambio**, el selector de página o las flechas para navegar. Puedes ampliar la vista o desactivar **Resaltar**. Al cerrar vuelves al documento y conservas el historial.

La comparación es visual y local. El motor renderiza las páginas a una escala común con 1400 píxeles en el lado más largo del par. Resalta zonas de 16 × 16 píxeles cuando algún canal de color difiere en más de 18 niveles. Se comparan las páginas por posición. Si se inserta una hoja al principio, las siguientes pueden aparecer cambiadas por el desplazamiento. Las páginas sobrantes se indican como añadidas o eliminadas. Los cambios minúsculos, el texto invisible y los metadatos pueden pasar inadvertidos.

## Orden e idioma

En **Páginas**, arrastra una miniatura a su nueva posición. En pantallas táctiles usa el número con puntos como asa. Al acercarte a un borde la lista se desplaza. Con el teclado, enfoca la miniatura y usa **Alt + ↑/↓**. También puedes usar los botones de flechas. **Deshacer** restaura el orden anterior. La descarga sigue el nuevo orden.

Usa **EN** o **ES** para cambiar el idioma en la portada y en el editor. En el editor móvil el selector está en **Más**. El español es el idioma inicial y el navegador recuerda la preferencia si permite el almacenamiento local. El cambio afecta a la interfaz, las guías y la ayuda. El contenido de los documentos y el modelo de OCR en español se mantienen. Las rutas y los metadatos públicos para buscadores conservan la versión en español.

## Firmas reutilizables

Abre **Firmar** y pulsa **Crear o usar firma guardada**. Dibuja en el recuadro y pulsa **Insertar firma**. Puedes mover la imagen transparente, cambiarle el tamaño o deshacer la inserción. También puedes seguir dibujando directamente sobre la página.

Para reutilizarla, activa **Guardar en este navegador** y escribe un nombre antes de insertarla. Se conserva en IndexedDB, separada del borrador. En **Mis firmas**, pulsa una firma para insertarla o la papelera y luego **Eliminar** para borrar la copia guardada. Las firmas que ya insertaste siguen en el documento y en las copias exportadas. Cualquiera que use ese perfil del navegador podrá usar las firmas guardadas. Evita guardarlas en equipos compartidos. Esta función añade una imagen sin certificado digital.

## Rellenar formularios

En **Editar**, selecciona un campo resaltado o pulsa **Rellenar formulario**. Cada página muestra sus campos AcroForm compatibles. Se admiten texto de una o varias líneas, casillas, opciones de grupo y listas de selección única. Pulsa **Aplicar cambios** y revisa el PDF antes de descargarlo. Los campos del mismo documento con el mismo nombre comparten el valor. Puedes deshacer, rehacer y recuperar las respuestas con el autoguardado.

El PDF principal conserva los campos interactivos. Al unir documentos, las respuestas de los archivos añadidos se incorporan como contenido fijo. Se omiten campos ocultos, de solo lectura, de contraseña y de firma digital. No se ejecutan cálculos o validaciones JavaScript ni se interpretan formularios XFA dinámicos. En escaneos y plantillas sin campos usa **Texto** o **Firmar**.

## Instalación y modo sin conexión

Abre la web por HTTPS y pulsa **Instalar** en la cabecera. En móvil busca el icono de pantalla con una flecha. Si el navegador ofrece la instalación, confírmala. En iOS, usa **Compartir** y **Añadir a pantalla de inicio** en Safari.

En el mismo menú pulsa **Preparar para usar sin conexión** y espera el aviso de que está listo. Esta descarga opcional de unos 17 MB incluye el motor de PDF, el OCR en español y las guías. Para liberar ese espacio usa **Quitar descarga sin conexión**. La caché incluye únicamente recursos públicos de la aplicación. El navegador puede liberar espacio o borrar el almacenamiento local. Conserva tus PDF descargados por separado.

El proceso de compilación genera el servicio de caché con una lista de recursos y una versión basada en su contenido. Cuando hay una descarga previa, la nueva versión prepara todos los recursos antes de activarse al cerrar las pestañas anteriores. Para comprobarlo en local usa la compilación web con `npm run preview` en localhost. El HTML autónomo funciona sin instalar la PWA.

## Proteger PDF

Pulsa **Proteger PDF** en la portada o marca **Proteger con contraseña** en **Descargar**. Escribe dos veces la contraseña de apertura. Puedes guardar todo el PDF o un intervalo. MuPDF cifra la copia con AES-256 y Papira comprueba que se pueda abrir con la contraseña antes de ofrecer la descarga. El límite es de 127 bytes en UTF-8. Guarda la clave en un lugar seguro.

La protección se aplica solo a la copia PDF. El original, los borradores locales y las descargas DOCX, PNG o TXT no se cifran con esta opción. Papira no guarda la contraseña con el borrador. Abre la copia protegida con un lector de PDF que admita contraseñas.

## PDF a Word

Abre **PDF a Word** o elige **Word editable (.docx)** en **Descargar**. El archivo incluye todas las páginas en el orden del editor. Se convierte el texto seleccionable en párrafos editables con formato básico y se incluyen imágenes y saltos de página. Comprueba el resultado, especialmente en documentos con columnas, tablas, dibujos, formularios o fuentes especiales. La distribución y el número final de páginas pueden variar. El texto que ocultes con **Cubrir** puede seguir apareciendo en Word.

Las páginas sin texto se conservan como imágenes. Para obtener texto editable de un escaneo, abre **OCR** en la página, revisa el texto reconocido en español y pulsa **Guardar Word**. Esta opción guarda solo el texto corregido de esa página.

## Escanear con cámara

Usa **Escanear con cámara** en la portada o **Escanear** en el panel de páginas o en **Más**. El navegador pide acceso a la cámara al iniciar esta herramienta. Si no hay cámara disponible o prefieres no dar permiso, usa **Elegir foto**. La captura en vivo requiere un navegador compatible y un contexto seguro, como HTTPS o localhost.

Papira busca los cuatro bordes al tomar o elegir una foto. Para que los detecte mejor, deja un margen visible alrededor de la hoja y usa un fondo que contraste. Si no encuentra los bordes, conserva la foto completa.

Puedes mover cada esquina con el dedo, el ratón o las flechas del teclado. **Auto** recupera los bordes detectados y **Foto completa** restablece el encuadre. Pulsa **Vista previa** para ver la hoja enderezada y **Ajustar bordes** para retocar el recorte. También puedes girar la foto o activar **Grises** para aumentar el contraste.

Con **Otra página** puedes seguir capturando y quitar tomas desde sus miniaturas. **Usar páginas** lleva las fotos al editor para ordenarlas y descargarlas como PDF, o las añade al final del documento abierto. La cámara se detiene al revisar una foto, al ocultar la pestaña o al cerrar el panel.

## Imágenes, OCR y exportación

- **Imágenes a PDF** crea una página por cada PNG, JPEG o WebP. Puedes ordenarlas con el panel de páginas antes de descargar.
- **Reconocer texto** abre un PDF o una imagen. En el editor puedes pulsar **OCR** para leer la página actual en español. Revisa el resultado, corrígelo y guárdalo como TXT o Word. Las correcciones de este cuadro solo se aplican a esos archivos.
- Para buscar y copiar texto en varias páginas, elige **OCR → PDF completo → Crear PDF con texto**. También puedes entrar desde **Descargar → PDF con texto (OCR) → Continuar con OCR**. Puedes cancelar el proceso y volver a iniciarlo. Al terminar, revisa el resumen y pulsa **Descargar PDF**.
- La copia `-OCR.pdf` conserva el orden, los giros y las ediciones. Papira añade una capa de texto invisible sobre las palabras reconocidas. Omite las páginas de texto digital sin imágenes y evita superponer palabras sobre las líneas de texto existentes. Conserva las páginas donde no detecta texto.
- Papira procesa una página a la vez en el dispositivo. La web descarga el motor y el modelo de español al pedir el reconocimiento. El HTML autónomo ya los incluye. Revisa el resultado antes de compartirlo, sobre todo en fotos borrosas, manuscritos o documentos con otros alfabetos.
- En **Descargar**, puedes añadir una marca de agua centrada y numerar al pie las páginas del PDF según el orden de exportación. Estas opciones solo afectan a la copia descargada.
- La compresión **Básica** comprime los flujos del PDF. **Optimizada** también busca recursos duplicados. **Alta** intenta recomprimir con JPEG las imágenes RGB grandes compatibles y puede reducir su calidad. El tamaño final depende del contenido.

## Datos locales

El autoguardado es opcional. Activarlo conserva en IndexedDB un único borrador con los PDF originales completos, imágenes y ediciones aplicadas. La portada consulta solo el nombre del borrador. El documento se recupera cuando pulsas **Continuar**. Los borradores anteriores sin nombre separado aparecen como **Continuar con el borrador local**. Volver a la portada no elimina la copia. Para quitarla desactiva el interruptor o usa la papelera junto al borrador. El modo privado, los permisos del navegador, borrar los datos del sitio o mover el HTML pueden afectar a la recuperación. Descarga el resultado antes de salir.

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

## Compilación y publicación

| Uso | Comando | Salida |
| --- | --- | --- |
| Web y Cloudflare | `npm run build` | `dist/` |
| HTML para abrir sin conexión | `npm run build:offline` | `dist-offline/index.html` |

Ambos comandos verifican los tipos. Para probar la web compilada, usa `npm run preview`. Publica **todo el contenido de `dist/`**, incluidos `assets/` y `_headers`. El HTML de la web requiere un servidor HTTP.

La compilación web genera la portada y trece guías con enlaces directos a cada herramienta. Entra en una guía desde **Ver guía** o usa el botón de la tarjeta para elegir un archivo directamente. El HTML autónomo conserva los accesos directos sin enlaces a otras páginas.

Las rutas y los textos están en `src/tools.ts`. El script `scripts/prerender.mjs` genera el HTML estático, los metadatos sociales, los datos estructurados, el sitemap y robots.txt. Si cambias de dominio, actualiza la constante `origin` del script y vuelve a compilar. Las vistas previas apuntan a las URL canónicas de producción.

La portada web carga la interfaz, los estilos y las fuentes. Al abrir un archivo, cargar el ejemplo o recuperar un borrador, descarga MuPDF e inicia un único trabajador para la sesión. Tesseract y el modelo en español se cargan al pedir OCR. Los archivos del usuario se procesan en el navegador.

En Cloudflare Workers con recursos estáticos, `public/_headers` define un año de caché para los archivos con hash de `/assets/`. El HTML conserva la revalidación predeterminada. Si un Worker genera las respuestas por código, comprueba sus cabeceras por separado. Consulta la [documentación de Cloudflare](https://developers.cloudflare.com/workers/static-assets/headers/).

## Aportes voluntarios

La web muestra **Invítame un café** con [Mercado Pago](https://link.mercadopago.cl/miguemarchant) como única opción predeterminada. PayPal y GitHub Sponsors se muestran solo si configuras sus enlaces. El HTML autónomo omite los aportes.

Para cambiar el destinatario o añadir otra opción, define las variables de compilación en Cloudflare o en `.env.local` para desarrollo. Para quitar Mercado Pago, define `VITE_MERCADO_PAGO_URL` con un valor vacío (`VITE_MERCADO_PAGO_URL=`). Si omites la variable, se usa el enlace de Papira definido en `src/support.ts`.

Usa solo enlaces públicos de tus propias cuentas. Cualquier valor con el prefijo `VITE_` queda visible en la aplicación. Nunca incluyas contraseñas, claves privadas ni tokens de acceso.

| Variable | Enlace HTTPS |
| --- | --- |
| `VITE_MERCADO_PAGO_URL` | Link de pago para Chile en `mpago.la`, `link.mercadopago.cl` o `mercadopago.cl/link/…` |
| `VITE_PAYPAL_ME_URL` | Perfil de PayPal.Me en `paypal.me/…` o `www.paypal.com/paypalme/…` |
| `VITE_GITHUB_SPONSORS_URL` | Perfil de patrocinio ya activo en `github.com/sponsors/…` |

Vuelve a ejecutar `npm run build` después de modificar los enlaces. Las variables deben estar disponibles durante la compilación, incluido el paso de generación de páginas estáticas. Verifica el destinatario de cada enlace antes de publicar. El editor revisa el formato y el dominio, pero desconoce el titular y el estado de la cuenta.

Cada opción es independiente. Si ninguna está configurada correctamente, el botón queda oculto. En la web, se puede abrir el panel desde el encabezado o desde **Más** en el editor móvil. Al iniciar una descarga de PDF o PNG con conexión, aparece una invitación que se puede cerrar. Se muestra como máximo una vez por carga de la aplicación y se omite si ya abriste el panel.

Los proveedores se abren en otra pestaña solo al elegirlos. Papira no carga scripts de pago ni comparte el documento o el nombre del archivo.

## Pruebas

```sh
npm test
npx playwright install chromium
npm run build
npm run test:browser
npm run build:offline
npm run test:offline
```

Puedes omitir la instalación de Chromium si defines `CHROMIUM_PATH` con la ruta de un ejecutable compatible. Las pruebas web inician un servidor local temporal y comprueban que la portada se mantenga por debajo de 500 kB sin comprimir, que no solicite los motores al inicio y que se pueda reintentar una descarga fallida. También comprueban la recuperación de borradores anteriores. Las dos versiones se prueban con edición de texto, historial, recuperación, vista móvil, lectura del PDF descargado y OCR de una imagen generada. También se verifican firmas guardadas, edición y exportación de formularios. Las pruebas del HTML autónomo bloquean el acceso a la red. La prueba de la PWA desconecta el navegador después de descargar los recursos, abre el ejemplo y ejecuta el OCR.

## Alcance

- El motor extrae líneas horizontales y elimina sus caracteres mediante una operación de redacción de MuPDF. Luego escribe texto PDF seleccionable con la fuente y el color indicados. Si la línea combina estilos, se usa un único estilo para el reemplazo.
- La edición se hace por línea, sin redistribución de párrafos. Una página escaneada sin capa de texto admite OCR y anotaciones. Los fragmentos girados, los textos convertidos en curvas y las fuentes con mapas de caracteres especiales pueden no detectarse correctamente.
- Papira intenta reutilizar las fuentes simples Type 1 o TrueType con codificación WinAnsi cuando reconoce los caracteres de la sustitución. En otros casos, usa Helvetica, Times o Courier y sus variantes. Admite español y símbolos latinos comunes. Las métricas pueden variar respecto de la tipografía original. Comprueba especialmente columnas, fondos, líneas muy próximas y textos que pueden superponerse.
- El editor requiere un PDF de entrada sin contraseña. Unir páginas puede perder enlaces y anotaciones del documento añadido. Una firma dibujada no es una firma criptográfica. Modificar un documento firmado puede invalidar su firma.
- Cubrir pone un rectángulo blanco. No uses esta aplicación para anonimizar información confidencial ni para certificar su eliminación completa.
- La edición de documentos muy grandes puede requerir bastante memoria y tiempo.

## Dependencias

El motor mupdf 1.28.6 de Artifex se ofrece bajo AGPL-3.0-or-later y también dispone de licencia comercial. Revisa las condiciones antes de publicar o distribuir el proyecto. Se incluye el texto en licencias/MuPDF.txt y los avisos de Vue, Lucide, Manrope y Lora en licencias/. Ver también https://mupdf.com y https://artifex.com/licensing/.

La exportación DOCX usa zlibjs 0.3.1 (MIT) para empaquetar el documento. En `licencias/` también se incluyen los avisos de Pinia, Comlink y Tesseract.js. El OCR usa Tesseract.js y Tesseract.js Core (Apache 2.0), con el modelo en español de `@tesseract.js-data/spa` (variante `4.0.0_best_int`).
