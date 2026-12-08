import './env.js';
import fs from 'node:fs';
import path from 'node:path';
import { Command, InvalidArgumentError } from 'commander';
import express from 'express';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import { pool } from './db.js';
import { createInventoryRouter } from './inventory.js';
import { errorHandler, methodNotAllowed, notFound } from './errors.js';

// ---------- Аргументи командного рядка ----------
const parsePort = (value) => {
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new InvalidArgumentError('порт має бути цілим числом від 1 до 65535');
  }
  return port;
};

const program = new Command()
  .name('inventory')
  .description('Сервіс інвентаризації')
  .requiredOption('-H, --host <host>', 'адреса, на якій слухає сервер')
  .requiredOption('-p, --port <port>', 'порт сервера', parsePort)
  .requiredOption('-c, --cache <dir>', 'директорія для файлів фото')
  .parse();

const { host, port, cache } = program.opts();

// Директорію для фото створюємо, якщо її ще немає
const photosDir = path.resolve(cache);
fs.mkdirSync(photosDir, { recursive: true });

// ---------- Express ----------
const app = express();
app.use(express.json()); // application/json
app.use(express.urlencoded({ extended: false })); // application/x-www-form-urlencoded
// multipart/form-data розбирає multer — лише на маршрутах з файлами (див. inventory.js)

// Веб-форми — окремі HTML-файли
const formsDir = path.join(import.meta.dirname, '..', 'forms');
for (const form of ['RegisterForm.html', 'SearchForm.html']) {
  app.route(`/${form}`)
    .get((req, res) => res.sendFile(path.join(formsDir, form)))
    .all(methodNotAllowed('GET', 'HEAD'));
}

// Swagger UI з файлу docs/openapi.yaml
const openapi = YAML.parse(fs.readFileSync(path.join(import.meta.dirname, '..', 'docs', 'openapi.yaml'), 'utf8'));
app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));

app.use(createInventoryRouter(photosDir));
app.use(notFound);
app.use(errorHandler);

// ---------- Запуск ----------
try {
  await pool.query('SELECT 1');
  console.log(`Підключено до бази ${process.env.DB_NAME} на ${process.env.DB_HOST}:${process.env.DB_PORT}`);
} catch (err) {
  console.error(`Не вдалося підключитися до бази: ${err.message}`);
  process.exit(1);
}

app.listen(port, host, () => {
  console.log(`Сервер працює на http://${host}:${port}`);
  console.log(`Фото зберігаються в ${photosDir}`);
  console.log(`Документація: http://localhost:${port}/docs`);
});
