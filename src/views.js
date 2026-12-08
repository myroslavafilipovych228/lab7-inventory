// Екрануємо текст від користувача, щоб назва на кшталт <script> не виконалась у браузері
function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function htmlPage(title, data) {
  const photo = data.photo_url
    ? `<p><img src="${escapeHtml(data.photo_url)}" alt="Фото" style="max-width:320px"></p>`
    : '';
  return `<!DOCTYPE html>
<html lang="uk">
<head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head>
<body>
  <h2>${escapeHtml(title)}</h2>
  <pre>${escapeHtml(JSON.stringify(data, null, 2))}</pre>
  ${photo}
  <p><a href="/RegisterForm.html">Зареєструвати річ</a> | <a href="/SearchForm.html">Пошук</a> | <a href="/inventory">Усі речі</a></p>
</body>
</html>`;
}

// Узгодження вмісту: браузер (Accept: text/html) отримує сторінку, Postman і програми — JSON
export function respond(req, res, data, title) {
  if (req.accepts(['json', 'html']) === 'html') {
    res.type('html').send(htmlPage(title, data));
  } else {
    res.json(data);
  }
}
