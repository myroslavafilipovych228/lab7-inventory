// Завантажує змінні з файлу .env у process.env.
// Імпортується ПЕРШИМ у main.js: модулі ES виконуються в порядку імпорту,
// а db.js читає process.env одразу під час завантаження.
// У контейнері змінні вже передає docker compose (env_file), тоді .env не потрібен.
import dotenv from 'dotenv';

dotenv.config({ quiet: true });
