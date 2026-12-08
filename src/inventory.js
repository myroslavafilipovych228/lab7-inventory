import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import { pool } from './db.js';
import { HttpError, methodNotAllowed } from './errors.js';
import { createUpload, ensureImage } from './upload.js';
import { respond } from './views.js';

export function createInventoryRouter(photosDir) {
  const router = Router();
  const upload = createUpload(photosDir);

  // Рядок таблиці -> JSON для клієнта. Замість самого фото — посилання на нього
  const toJson = (req, row) => ({
    id: row.id,
    name: row.name,
    description: row.description,
    photo_url: row.photo ? `${req.protocol}://${req.get('host')}/inventory/${row.id}/photo` : null,
  });

  // Ідентифікатор — ціле додатне число (тип SERIAL у базі)
  const parseId = (raw) => {
    const id = Number(raw);
    if (!Number.isInteger(id) || id < 1 || id > 2147483647) {
      throw new HttpError(400, `Некоректний ідентифікатор "${raw}": очікується ціле додатне число`);
    }
    return id;
  };

  const findItem = async (id) => {
    // $1 — параметр запиту: значення передається окремо від SQL, тож SQL-ін'єкція неможлива
    const { rows } = await pool.query('SELECT * FROM inventory WHERE id = $1', [id]);
    if (rows.length === 0) throw new HttpError(404, `Річ з id=${id} не знайдено`);
    return rows[0];
  };

  const removePhoto = async (fileName) => {
    if (fileName) await fs.unlink(path.join(photosDir, fileName)).catch(() => {});
  };

  // 1. Реєстрація нової речі (форма RegisterForm.html, multipart/form-data)
  router.route('/register')
    .post(upload.single('photo'), async (req, res) => {
      const name = String(req.body?.inventory_name ?? '').trim();
      const description = String(req.body?.description ?? '').trim();
      if (!name) throw new HttpError(400, "Поле inventory_name (назва) обов'язкове");

      const mime = req.file ? await ensureImage(req.file) : null;
      const { rows } = await pool.query(
        'INSERT INTO inventory (name, description, photo, photo_mime) VALUES ($1, $2, $3, $4) RETURNING *',
        [name, description, req.file?.filename ?? null, mime],
      );
      const item = toJson(req, rows[0]);
      res.status(201).location(`/inventory/${item.id}`);
      respond(req, res, item, 'Річ зареєстровано');
    })
    .all(methodNotAllowed('POST'));

  // 2. Перелік усіх речей
  router.route('/inventory')
    .get(async (req, res) => {
      const { rows } = await pool.query('SELECT * FROM inventory ORDER BY id');
      res.json(rows.map((row) => toJson(req, row)));
    })
    .all(methodNotAllowed('GET', 'HEAD'));

  // 3, 4, 7. Одна річ: отримати, змінити назву/опис, видалити
  router.route('/inventory/:id')
    .get(async (req, res) => {
      const item = await findItem(parseId(req.params.id));
      res.json(toJson(req, item));
    })
    .patch(async (req, res) => {
      const id = parseId(req.params.id);
      const body = req.body ?? {};
      const extra = Object.keys(body).filter((key) => !['name', 'description'].includes(key));
      if (extra.length > 0) {
        throw new HttpError(400, `Ці поля не можна змінювати: ${extra.join(', ')}. Дозволені: name, description`);
      }
      const { name, description } = body;
      if (name === undefined && description === undefined) {
        throw new HttpError(400, 'Передайте хоча б одне поле: name або description');
      }
      if (name !== undefined && (typeof name !== 'string' || name.trim() === '')) {
        throw new HttpError(400, 'Поле name має бути непорожнім рядком');
      }
      if (description !== undefined && typeof description !== 'string') {
        throw new HttpError(400, 'Поле description має бути рядком');
      }

      // COALESCE залишає старе значення, якщо нове не передали (NULL)
      const { rows } = await pool.query(
        'UPDATE inventory SET name = COALESCE($1, name), description = COALESCE($2, description) WHERE id = $3 RETURNING *',
        [name?.trim() ?? null, description?.trim() ?? null, id],
      );
      if (rows.length === 0) throw new HttpError(404, `Річ з id=${id} не знайдено`);
      res.json(toJson(req, rows[0]));
    })
    .delete(async (req, res) => {
      const id = parseId(req.params.id);
      const { rows } = await pool.query('DELETE FROM inventory WHERE id = $1 RETURNING photo', [id]);
      if (rows.length === 0) throw new HttpError(404, `Річ з id=${id} не знайдено`);
      await removePhoto(rows[0].photo);
      res.status(204).end();
    })
    .all(methodNotAllowed('GET', 'HEAD', 'PATCH', 'DELETE'));

  // 5, 6. Фото речі як окремий підресурс: отримати, замінити
  router.route('/inventory/:id/photo')
    .get(async (req, res, next) => {
      const item = await findItem(parseId(req.params.id));
      if (!item.photo) throw new HttpError(404, `У речі з id=${item.id} ще немає фото`);
      // Content-Type: image/... без Content-Disposition: attachment -> браузер показує картинку
      res.type(item.photo_mime);
      res.sendFile(path.join(photosDir, item.photo), (err) => {
        if (!err) return;
        next(err.code === 'ENOENT' ? new HttpError(404, 'Файл фото не знайдено на диску') : err);
      });
    })
    .put(upload.single('photo'), async (req, res) => {
      const id = parseId(req.params.id);
      if (!req.file) throw new HttpError(400, 'Передайте файл у полі photo (multipart/form-data)');
      const mime = await ensureImage(req.file);
      const old = await findItem(id);

      const { rows } = await pool.query(
        'UPDATE inventory SET photo = $1, photo_mime = $2 WHERE id = $3 RETURNING *',
        [req.file.filename, mime, id],
      );
      await removePhoto(old.photo);
      res.json(toJson(req, rows[0]));
    })
    .all(methodNotAllowed('GET', 'HEAD', 'PUT'));

  // 8. Пошук за ідентифікатором (форма SearchForm.html, GET із query-рядком)
  router.route('/search')
    .get(async (req, res) => {
      const raw = String(req.query.id ?? '').trim();
      if (!raw) throw new HttpError(400, "Параметр id обов'язковий");
      const item = toJson(req, await findItem(parseId(raw)));
      // Вимкнений прапорець браузер не надсилає взагалі, увімкнений — includePhoto=on
      if (req.query.includePhoto !== 'on') delete item.photo_url;
      respond(req, res, item, 'Результат пошуку');
    })
    .all(methodNotAllowed('GET', 'HEAD'));

  return router;
}
