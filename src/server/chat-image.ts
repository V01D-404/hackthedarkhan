import sharp from 'sharp';
import { l } from '@/lib/i18n/core';
import { CHAT_ATTACHMENT_MAX_BYTES } from '@/lib/chat-contract';
import { HttpError } from './http';

const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const invalid = () => new HttpError(415, l('Зөвхөн PNG зураг хүлээн авна.', 'Upload a valid PNG image.'), 'attachment_type');
const tooLarge = () => new HttpError(413, l('Зурган файл хэт том байна.', 'Attachment exceeds the size limit.'), 'attachment_size');

export async function normalizeChatImage(req: Request) {
  if (req.headers.get('content-type') !== 'image/png' || !req.body) throw invalid();
  if (Number(req.headers.get('content-length')) > CHAT_ATTACHMENT_MAX_BYTES) throw tooLarge();
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > CHAT_ATTACHMENT_MAX_BYTES) throw tooLarge();
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  const input = Buffer.concat(chunks, size);
  if (!input.subarray(0, 8).equals(pngSignature)) throw invalid();

  let normalized: Buffer;
  try {
    const image = sharp(input, { failOn: 'warning', limitInputPixels: 1024 * 1024, pages: 1 });
    const { format, width, height, pages } = await image.metadata();
    if (format !== 'png' || !width || !height || width > 1024 || height > 1024 || (pages ?? 1) !== 1) throw invalid();
    normalized = await image.toColourspace('srgb').png().toBuffer();
  } catch {
    throw invalid();
  }
  if (normalized.length > CHAT_ATTACHMENT_MAX_BYTES) throw tooLarge();
  return normalized;
}
