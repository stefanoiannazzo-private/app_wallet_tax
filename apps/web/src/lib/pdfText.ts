/**
 * Estrae il testo di un PDF nel browser, riga per riga, con pdf.js.
 * Il file non lascia il dispositivo. La libreria si carica solo quando serve.
 */
interface TextItem {
  str: string;
  transform: number[];
  width: number;
}

export async function pdfToText(file: Blob, maxPages = 20): Promise<string> {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
  });
  const doc = await task.promise;
  const pages: string[] = [];
  try {
    for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      pages.push(itemsToLines(content.items as TextItem[]));
    }
  } finally {
    await task.destroy();
  }
  return pages.join('\n');
}

/** Raggruppa i frammenti per riga (stessa altezza) e li ordina da sinistra a destra. */
export function itemsToLines(items: TextItem[]): string {
  const rows: { y: number; parts: { x: number; end: number; s: string }[] }[] = [];
  for (const it of items) {
    if (!('str' in it) || !it.str.trim()) continue;
    const x = it.transform[4]!;
    const y = it.transform[5]!;
    let row = rows.find((r) => Math.abs(r.y - y) < 3);
    if (!row) rows.push((row = { y, parts: [] }));
    row.parts.push({ x, end: x + it.width, s: it.str });
  }
  return rows
    .sort((a, b) => b.y - a.y)
    .map((r) => {
      const parts = r.parts.sort((a, b) => a.x - b.x);
      let line = '';
      let lastEnd = -Infinity;
      for (const p of parts) {
        // Un salto ampio separa due colonne: lo si rende con un a capo logico (doppio spazio).
        if (line) line += p.x - lastEnd > 20 ? '  ' : p.x - lastEnd > 1 ? ' ' : '';
        line += p.s;
        lastEnd = p.end;
      }
      return line;
    })
    .join('\n');
}
