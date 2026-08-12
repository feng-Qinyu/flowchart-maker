import { graphToSvg, svgDimensions } from './export-svg.js';

export async function graphToPngBlob(graph, { pixelRatio = 2, padding = 40 } = {}) {
  const svg = graphToSvg(graph, { scale: 1, padding });
  const { width, height } = svgDimensions(svg);
  // WebKit treats blob-backed image loads as network work when the browser is
  // explicitly offline. A self-contained data URL keeps standalone exports
  // working without making a request or tainting the canvas.
  const imageUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  const image = new Image();
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => reject(new Error('SVG image could not be rendered for PNG export'));
    image.src = imageUrl;
  });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width * pixelRatio);
  canvas.height = Math.ceil(height * pixelRatio);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas 2D context is unavailable');
  context.scale(pixelRatio, pixelRatio);
  context.drawImage(image, 0, 0, width, height);
  return await new Promise((resolve, reject) => {
    canvas.toBlob((png) => png ? resolve(png) : reject(new Error('PNG encoding failed')), 'image/png');
  });
}
