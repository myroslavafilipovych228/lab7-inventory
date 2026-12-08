# Сервіс інвентаризації (лабораторна робота №7)

Веб-сервіс на Express.js 5 + PostgreSQL у Docker для обліку речей з фото.

## Запуск

Потрібні Git і Docker Desktop (Docker Compose v2).

```bash
git clone <адреса репозиторію>
cd lab7-inventory
cp .env.sample .env        # Windows PowerShell: Copy-Item .env.sample .env
# відкрийте .env і змініть DB_PASSWORD (та інші значення за потреби)
docker compose up --build
```

Після запуску:

| Що | Адреса |
| --- | --- |
| Форма реєстрації | http://localhost:3000/RegisterForm.html |
| Форма пошуку | http://localhost:3000/SearchForm.html |
| Swagger UI | http://localhost:3000/docs |
| Інспектор Node.js (Chrome) | chrome://inspect → localhost:9229 |

Зупинити: `docker compose down` (дані й фото зберігаються в томах `pgdata` і `photos`).
Видалити разом з даними: `docker compose down --volumes`.

Якщо змінили `package.json`: `docker compose up --build --renew-anon-volumes`.

## Аргументи командного рядка

| Аргумент | Що задає | Обов'язковий |
| --- | --- | --- |
| `-H, --host <host>` | адреса сервера | так |
| `-p, --port <port>` | порт (1–65535) | так |
| `-c, --cache <dir>` | директорія для фото (створюється, якщо немає) | так |

У контейнері значення беруться з `.env` (`HOST`, `PORT`, `CACHE_DIR`) через `compose.yaml`.

## Таблиця API

Усі відповіді з даними — `application/json; charset=utf-8`. Браузер (заголовок `Accept: text/html`) після надсилання форм отримує HTML-сторінку з тими ж даними.

| № | Дія | Метод і шлях | Тіло запиту | Успішна відповідь | Помилки |
| --- | --- | --- | --- | --- | --- |
| 1 | Форма реєстрації | `GET /RegisterForm.html` | — | 200, `text/html` | 405 |
| 2 | Форма пошуку | `GET /SearchForm.html` | — | 200, `text/html` | 405 |
| 3 | Зареєструвати річ | `POST /register` | `multipart/form-data`: `inventory_name` (рядок, обов'язкове), `description` (рядок), `photo` (файл-зображення, необов'язкове) | 201, заголовок `Location: /inventory/{id}`, тіло — Item | 400, 405 |
| 4 | Перелік речей | `GET /inventory` | — | 200, масив Item | 405 |
| 5 | Одна річ | `GET /inventory/{id}` | — | 200, Item | 400, 404, 405 |
| 6 | Змінити назву/опис | `PATCH /inventory/{id}` | `application/json` або `application/x-www-form-urlencoded`: `name` (непорожній рядок), `description` (рядок); хоча б одне поле | 200, оновлений Item | 400, 404, 405 |
| 7 | Отримати фото | `GET /inventory/{id}/photo` | — | 200, `image/jpeg`, `image/png`, `image/gif` або `image/webp` | 400, 404, 405 |
| 8 | Замінити фото | `PUT /inventory/{id}/photo` | `multipart/form-data`: `photo` (файл, обов'язкове) | 200, оновлений Item | 400, 404, 405 |
| 9 | Видалити річ | `DELETE /inventory/{id}` | — | 204, без тіла | 400, 404, 405 |
| 10 | Пошук | `GET /search?id={id}&includePhoto=on` | рядок запиту: `id` (обов'язковий), `includePhoto` (`on` або відсутній) | 200, Item; `photo_url` лише з `includePhoto=on` | 400, 404, 405 |
| 11 | Документація | `GET /docs` | — | 200, Swagger UI | — |

Параметр шляху `{id}` — ціле число від 1 (тип `SERIAL` у базі).

### Ресурс Item

| Поле | Тип | Хто формує | Опис |
| --- | --- | --- | --- |
| `id` | integer | сервер | унікальний ідентифікатор, змінити не можна |
| `name` | string | клієнт | назва, обов'язкова, непорожня |
| `description` | string | клієнт | опис, за замовчуванням `""` |
| `photo_url` | string або null | сервер | посилання на `GET /inventory/{id}/photo`; `null`, якщо фото немає |

### Коди стану

| Код | Коли |
| --- | --- |
| 200 | успішне читання або зміна |
| 201 | річ створено (`POST /register`), є заголовок `Location` |
| 204 | річ видалено |
| 400 | немає назви; порожня назва; поле, яке не можна змінювати (`id`, `photo_url`); файл не зображення або більший за 5 МБ; немає файлу в `PUT …/photo`; некоректний `id`; некоректний JSON |
| 404 | речі немає; у речі ще немає фото; шлях не існує |
| 405 | шлях існує, метод не підтримується; заголовок `Allow` перелічує дозволені методи |
| 500 | внутрішня помилка (наприклад, база недоступна) |

### Формат помилки (однаковий для всіх операцій)

```json
{ "error": { "status": 404, "reason": "Not Found", "message": "Річ з id=5 не знайдено" } }
```

## Тестування

Колекція Postman — `collection.json` у корені. Імпортуйте її, у запитах з полем `photo` оберіть файл (для «не зображення» — будь-який `.txt`) і запустіть колекцію (Run collection). Адреса сервера — змінна колекції `baseUrl`.
