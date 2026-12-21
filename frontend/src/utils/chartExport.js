/**
 * Export the Recharts SVG inside a container element as a PNG file.
 * Serializes the live SVG (real rendered chart), draws it onto a canvas
 * with the Slate dashboard background, then downloads the PNG.
 * Throws with a readable message when there is nothing to export.
 */
export async function downloadChartPng(container, fileName = 'synapse-chart.png') {
  if (!container) throw new Error('Chart is not ready to export yet.');
  const svg = container.querySelector('svg.recharts-surface') || container.querySelector('svg');
  if (!svg) throw new Error('No chart graphic found to export — load data first.');

  const rect = svg.getBoundingClientRect();
  const width = Math.max(1, Math.round(rect.width || svg.viewBox?.baseVal?.width || 800));
  const height = Math.max(1, Math.round(rect.height || svg.viewBox?.baseVal?.height || 400));

  const clone = svg.cloneNode(true);
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  // Axis/label text inherits page CSS in the browser; pin a readable fill
  // so the exported image is legible on the dark ocean background.
  clone.querySelectorAll('text').forEach((node) => {
    if (!node.getAttribute('fill')) node.setAttribute('fill', 'rgba(232,235,242,0.72)');
  });

  const serialized = new XMLSerializer().serializeToString(clone);
  const svgBlob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);
  try {
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not render the chart image for export.'));
      img.src = svgUrl;
    });
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not available in this browser.');
    ctx.fillStyle = '#0E1116';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!pngBlob) throw new Error('Could not create the PNG file.');
    const url = URL.createObjectURL(pngBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return fileName;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}
