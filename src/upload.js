import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import multer from 'multer';
import { HttpError } from './errors.js';

// Дозволені типи фото та розширення файлів для них
const EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/gif': '.gif',
  'image/webp': '.webp',
};

// multer розбирає multipart/form-data і зберігає файл одразу на диск
export function createUpload(photosDir) {
  const storage = multer.diskStorage({
    destination: photosDir,
    // Власне випадкове ім'я: ім'я від клієнта може містити ../ або збігатися з чужим
    filename: (req, file, cb) => cb(null, crypto.randomUUID() + EXTENSIONS[file.mimetype]),
  });

  return multer({
    storage,
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (req, file, cb) => {
      if (EXTENSIONS[file.mimetype]) return cb(null, true);
      cb(new HttpError(400, `Файл має бути зображенням JPEG, PNG, GIF або WebP (отримано ${file.mimetype})`));
    },
  });
}

// Тип файлу від клієнта (Content-Type частини) можна підробити,
// тому перевіряємо «магічні байти» на початку самого файлу
async function detectImageType(filePath) {
  const handle = await fs.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(12);
    await handle.read(buf, 0, 12, 0);
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
    if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
    const head = buf.subarray(0, 6).toString('ascii');
    if (head === 'GIF87a' || head === 'GIF89a') return 'image/gif';
    if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
    return null;
  } finally {
    await handle.close();
  }
}

// Повертає справжній MIME-тип або кидає 400
export async function ensureImage(file) {
  const realType = await detectImageType(file.path);
  if (realType !== file.mimetype) {
    throw new HttpError(400, 'Вміст файлу не відповідає зображенню заявленого типу');
  }
  return realType;
}
