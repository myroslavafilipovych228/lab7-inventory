FROM node:22-alpine

WORKDIR /app

# Спочатку лише package*.json: шар із залежностями кешується,
# і npm ci не запускається заново, якщо змінився тільки код
COPY package*.json ./
RUN npm ci

COPY . .

EXPOSE 3000 9229

# Запуск без nodemon (для «бойового» режиму). У розробці compose.yaml замінює цю команду
CMD node src/main.js --host "$HOST" --port "$PORT" --cache "$CACHE_DIR"
