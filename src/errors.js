import fs from 'node:fs/promises';
import multer from 'multer';
import { respond } from './views.js';

// Помилка з HTTP-кодом: кидаємо її в обробниках, а відповідь формує errorHandler
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const REASONS = {
  400: 'Bad Request',
  404: 'Not Found',
  405: 'Method Not Allowed',
  500: 'Internal Server Error',
};

// Ставимо останнім у ланцюжку маршруту: шлях існує, а метод не підтримується
export function methodNotAllowed(...methods) {
  const allowed = methods.join(', ');
  return (req, res, next) => {
    res.set('Allow', allowed);
    next(new HttpError(405, `Метод ${req.method} не підтримується для ${req.path}. Дозволені методи: ${allowed}`));
  };
}

// Жоден маршрут не підійшов: такого шляху немає
export function notFound(req, res, next) {
  next(new HttpError(404, `Шлях ${req.path} не існує`));
}

// Єдиний обробник помилок: однаковий формат відповіді для всіх операцій
// eslint-disable-next-line no-unused-vars
export async function errorHandler(err, req, res, next) {
  // Якщо запит завершився помилкою, завантажений файл більше не потрібен
  if (req.file?.path) await fs.unlink(req.file.path).catch(() => {});

  let status = Number.isInteger(err.status) ? err.status : 500;
  let message = err.message;

  if (err instanceof multer.MulterError) {
    status = 400;
    message = err.code === 'LIMIT_FILE_SIZE'
      ? 'Файл завеликий: максимум 5 МБ'
      : `Помилка завантаження файлу: ${err.message} (поле ${err.field ?? '-'})`;
  } else if (err.type === 'entity.parse.failed') {
    message = 'Тіло запиту не є коректним JSON';
  }

  if (status >= 500) {
    console.error(err);
    message = 'Внутрішня помилка сервера';
  }

  const body = { error: { status, reason: REASONS[status] ?? 'Error', message } };
  res.status(status);
  respond(req, res, body, `Помилка ${status}`);
}
