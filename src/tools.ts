export const tools = [
  {
    id: "merge",
    slug: "unir-pdf",
    title: "Unir PDF",
    description:
      "Combina varios PDF en un solo archivo. Ordena las páginas, elimina las que sobren y guarda una copia sin subir tus documentos a la nube.",
    cta: "Elegir archivos",
    steps: [
      "Selecciona los PDF que quieres combinar.",
      "Abre Páginas y arrastra las miniaturas o usa las flechas para ordenarlas.",
      "Pulsa Descargar y elige Todo el PDF.",
    ],
    note: "También puedes añadir archivos con Unir PDF. Revisa los enlaces y formularios de los documentos añadidos.",
  },
  {
    id: "split",
    slug: "extraer-paginas-pdf",
    title: "Extraer páginas de un PDF",
    description:
      "Guarda solo las páginas que necesitas en un nuevo PDF. Elige páginas sueltas o intervalos y conserva el documento original.",
    steps: [
      "Abre el PDF del que quieres sacar páginas.",
      "Indica tu selección. Escribe 3, 5-7 para guardar las páginas 3, 5, 6 y 7.",
      "Pulsa Guardar copia para descargar la selección.",
    ],
    note: "El orden de los números también importa. Escribe 4, 1-2 para colocar primero la página 4.",
  },
  {
    id: "sign",
    slug: "firmar-pdf",
    title: "Firmar un PDF a mano",
    description:
      "Dibuja tu firma sobre un PDF con el dedo, el lápiz o el ratón. Elige el color del trazo y descarga una copia desde el navegador.",
    steps: [
      "Abre el PDF y busca la página donde quieres firmar.",
      "Dibuja en la hoja o pulsa Crear o usar firma guardada. Marca Guardar en este navegador para reutilizarla.",
      "Mueve la firma insertada, ajusta su tamaño y pulsa Descargar.",
    ],
    note: "La firma es un dibujo. Papira no añade un certificado digital.",
  },
  {
    id: "replace",
    slug: "reemplazar-texto-pdf",
    title: "Reemplazar texto en un PDF",
    description:
      "Busca una palabra o frase en un PDF y cambia todas sus coincidencias exactas. Revisa los cambios antes de descargar el archivo.",
    steps: [
      "Abre un PDF con texto seleccionable.",
      "Escribe el texto actual y el nuevo. La búsqueda distingue mayúsculas y minúsculas.",
      "Pulsa Reemplazar todo y revisa las líneas modificadas.",
    ],
    note: "Si dejas vacío el segundo campo, se eliminarán las coincidencias. Usa Deshacer para recuperar el texto.",
  },
  {
    id: "photos",
    slug: "imagenes-a-pdf",
    title: "Convertir imágenes a PDF",
    description:
      "Crea un PDF con fotos JPG, PNG o WebP. Cada imagen ocupa una página que puedes mover, girar o quitar antes de descargar.",
    cta: "Elegir imágenes",
    steps: [
      "Selecciona una o varias imágenes de tu dispositivo.",
      "Comprueba la orientación y el orden en el panel Páginas.",
      "Pulsa Descargar y guarda todas las imágenes en un PDF.",
    ],
    note: "Para copiar palabras de una foto, usa Reconocer texto. Convertirla en una página conserva la imagen.",
  },
  {
    id: "ocr",
    slug: "ocr-pdf",
    title: "Extraer texto con OCR",
    description:
      "Convierte una foto o una página escaneada en texto que puedes copiar, corregir y guardar como TXT o Word. Papira reconoce español en tu dispositivo.",
    cta: "Abrir PDF o imagen",
    steps: [
      "Elige una imagen o un PDF escaneado.",
      "Espera a que Papira lea la página y corrige las palabras que haga falta.",
      "Copia el resultado o guárdalo como TXT o Word antes de cerrar.",
    ],
    note: "OCR significa reconocimiento óptico de caracteres. Por ejemplo, puedes copiar el número de una boleta fotografiada. Para leer otra página, selecciónala y pulsa OCR de nuevo. El texto se guarda por separado.",
  },
  {
    id: "protect",
    slug: "proteger-pdf",
    title: "Proteger un PDF con contraseña",
    description:
      "Cifra una copia de tu PDF con AES-256 desde el navegador. Puedes proteger todas las páginas o solo una selección.",
    steps: [
      "Abre un PDF sin contraseña.",
      "Escribe la contraseña dos veces y elige las páginas.",
      "Pulsa Guardar copia y ábrela con tu lector de PDF.",
    ],
    note: "La contraseña se aplica solo al archivo descargado. Papira no la guarda ni puede recuperarla.",
  },
  {
    id: "word",
    slug: "pdf-a-word",
    title: "Convertir PDF a Word",
    description:
      "Convierte el texto y las imágenes de un PDF en un documento DOCX que puedes editar en Word.",
    steps: [
      "Selecciona el PDF que quieres convertir.",
      "En Descargar, selecciona Word editable (.docx).",
      "Pulsa Guardar Word y revisa el documento.",
    ],
    note: "El diseño puede cambiar. Para convertir una foto en texto editable, usa OCR y guarda el resultado en Word.",
  },
  {
    id: "scan",
    slug: "escanear-pdf",
    title: "Escanear documentos a PDF",
    description:
      "Usa la cámara de tu dispositivo o selecciona fotos. Recorta, gira y combina varias páginas en un PDF.",
    steps: [
      "Abre la cámara y permite el acceso o elige una foto.",
      "Captura la hoja y ajusta el recorte con las esquinas.",
      "Añade otra página o pulsa Usar páginas y luego Descargar.",
    ],
    note: "La cámara se apaga al revisar la captura. Las fotos se quedan en tu dispositivo.",
    cta: "Abrir cámara",
  },
  {
    id: "edit",
    slug: "editar-pdf",
    title: "Editar un PDF",
    description:
      "Corrige texto existente, agrega nuevas líneas o inserta imágenes en tu PDF. Edita desde el navegador y guarda una copia en tu dispositivo.",
    steps: [
      "Abre el PDF y pulsa una línea para corregirla. Si hay campos interactivos, pulsa Rellenar formulario.",
      "Escribe el cambio, ajusta el tamaño y pulsa Aplicar. Para añadir una línea, elige Texto.",
      "Revisa los espacios y descarga una copia.",
    ],
    note: "Si la página es una foto, usa OCR para extraer las palabras o Texto para escribir encima.",
  },
  {
    id: "compress",
    slug: "comprimir-pdf",
    title: "Comprimir un PDF",
    description:
      "Reduce el tamaño de un PDF con tres niveles de compresión. Conserva la calidad de las fotos o elige una copia más ligera.",
    steps: [
      "Elige el PDF que quieres comprimir.",
      "Prueba Optimizada para conservar las imágenes o Alta para recomprimir las fotos compatibles.",
      "Guarda la copia y compara el tamaño con el original.",
    ],
    note: "El ahorro depende del contenido. Un PDF que ya está comprimido puede quedar del mismo tamaño o incluso crecer.",
  },
  {
    id: "watermark",
    slug: "marca-de-agua-pdf",
    title: "Añadir una marca de agua",
    description:
      "Agrega una marca de agua de texto semitransparente a tu PDF. Puedes aplicarla a todo el documento o solo a las páginas que selecciones.",
    steps: [
      "Abre el PDF y elige las páginas que quieres descargar.",
      "En Marca de agua escribe una frase corta, como BORRADOR.",
      "Pulsa Guardar copia y revisa la marca centrada en cada página.",
    ],
    note: "La marca se incorpora al descargar. No oculta ni elimina los datos que hay debajo.",
  },
  {
    id: "number",
    slug: "numerar-pdf",
    title: "Numerar páginas de un PDF",
    description:
      "Añade el número de página y el total al pie de tu PDF. Papira sigue el orden de la selección que elijas para la copia.",
    steps: [
      "Abre el PDF y selecciona todas las páginas o un intervalo.",
      "Comprueba que Numerar páginas al pie esté activado.",
      "Guarda la copia y revisa el margen inferior.",
    ],
    note: "Si solo exportas tres páginas, se numerarán del 1 al 3 aunque ocupen otro lugar en el original.",
  },
] as const;
export type ToolPage = (typeof tools)[number];
export const toolPath = (tool: ToolPage) => "/" + tool.slug + "/";
export function toolAt(path: string) {
  const slug = path.replace(/\/index\.html$/, "/").replace(/^\/|\/$/g, "");
  return tools.find((t) => t.slug === slug);
}
