import { FOTO_CONSTRAINTS } from '../types/pauta';

const MAX_OUTPUT_DATA_URL_LENGTH = 440000;

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Não foi possível ler esta imagem.'));
    };
    img.src = objectUrl;
  });
}

function renderScaledJpeg(
  img: HTMLImageElement,
  maxDimension: number,
  quality: number,
): string {
  const { naturalWidth, naturalHeight } = img;
  if (!naturalWidth || !naturalHeight) {
    throw new Error('Imagem inválida ou vazia.');
  }

  const scale = Math.min(1, maxDimension / Math.max(naturalWidth, naturalHeight));
  const width = Math.max(1, Math.round(naturalWidth * scale));
  const height = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Navegador sem suporte para processamento de imagem.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return canvas.toDataURL('image/jpeg', quality);
}

export async function compressImageFile(file: File): Promise<{
  nomeArquivo: string;
  dataUrl: string;
}> {
  if (!file.type.startsWith('image/')) {
    throw new Error(`O arquivo "${file.name}" não é uma imagem válida.`);
  }

  if (file.size > 20 * 1024 * 1024) {
    throw new Error(`A imagem "${file.name}" excede o limite de 20 MB.`);
  }

  const img = await loadImageElement(file);

  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 1600, quality: 0.84 },
    { maxDim: 1440, quality: 0.78 },
    { maxDim: 1200, quality: 0.72 },
    { maxDim: 960, quality: 0.64 },
  ];

  let dataUrl = '';
  for (const attempt of attempts) {
    dataUrl = renderScaledJpeg(img, attempt.maxDim, attempt.quality);
    if (dataUrl.length <= MAX_OUTPUT_DATA_URL_LENGTH) {
      break;
    }
  }

  if (
    dataUrl.length > FOTO_CONSTRAINTS.dataUrl.maxLength ||
    !FOTO_CONSTRAINTS.dataUrl.pattern.test(dataUrl)
  ) {
    throw new Error(
      `Não foi possível otimizar "${file.name}" para envio. Tente uma foto menor.`,
    );
  }

  const baseName = file.name.replace(/\.[^.]+$/, '').trim() || 'foto_pauta';
  const cleanName = `${baseName}.jpg`.slice(0, FOTO_CONSTRAINTS.nomeArquivo.maxLength);

  return {
    nomeArquivo: cleanName,
    dataUrl,
  };
}
