const MAX_BYTES = 10_000_000;
const MAX_PAGES = 12;

/** Extrae el texto de un CV sin que el archivo salga del navegador. */
export async function cvText(file: File): Promise<string> {
  if (file.size > MAX_BYTES) throw new Error('El archivo supera los 10 MB.');
  if (file.type === 'text/plain' || /\.txt$/i.test(file.name)) return file.text();
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
    throw new Error('Usa un PDF o un archivo de texto.');
  }

  // El lector de PDF pesa; solo se descarga cuando alguien sube uno.
  const [{ getDocument, GlobalWorkerOptions }, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  GlobalWorkerOptions.workerSrc = worker.default;

  let text = '';
  const task = getDocument({ data: await file.arrayBuffer() });
  try {
    const document = await task.promise;
    for (let number = 1; number <= Math.min(document.numPages, MAX_PAGES); number += 1) {
      const content = await (await document.getPage(number)).getTextContent();
      for (const item of content.items) {
        if ('str' in item) text += item.str + (item.hasEOL ? '\n' : '');
      }
      text += '\n';
    }
  } catch {
    throw new Error('No pudimos leer este PDF.');
  } finally {
    await task.destroy();
  }
  if (text.trim().length < 30) {
    throw new Error('Este PDF no contiene texto; quizá es una imagen. Rellena el perfil a mano.');
  }
  return text;
}
