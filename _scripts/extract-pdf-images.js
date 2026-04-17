/**
 * Extrai cada página dos PDFs dos catálogos como PNG usando pdf-to-png-converter
 * (baseado em pdf.js + node-canvas internamente, com handling melhor de imagens embutidas).
 *
 * Uso: node extract-pdf-images.js
 */
const fs = require('fs');
const path = require('path');
const { pdfToPng } = require('pdf-to-png-converter');

async function extract(pdfPath, outDir, prefix) {
  console.log(`\n📄 ${path.basename(pdfPath)}`);
  const pngPages = await pdfToPng(pdfPath, {
    viewportScale: 2.5,
    outputFileMaskFunc: (pageNum) => `${prefix}-${String(pageNum).padStart(2, '0')}`,
    outputFolder: outDir,
  });
  pngPages.forEach(p => {
    console.log(`  → ${path.basename(p.path)} (${p.width}×${p.height})`);
  });
}

(async () => {
  const base = path.resolve(__dirname, '..');
  const outDir = path.join(base, 'site/img/catalogo');
  fs.mkdirSync(outDir, { recursive: true });

  await extract(path.join(base, 'Catalogo-ADhome-by-Adriana.pdf'), outDir, 'adriana');
  await extract(path.join(base, 'Catalogo-Ceramicas-by-DaniBragaDebian-02.pdf'), outDir, 'dani');
  console.log('\n✅ Concluído');
})().catch(e => { console.error(e); process.exit(1); });
