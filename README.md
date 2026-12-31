# ENERGOAUTONOMY

Світлий преміальний storefront для магазину енергообладнання.

## Поточна архітектура

- index.html — адаптивна головна сторінка.
- styles.css — дизайн-система LIGHT PREMIUM.
- app.js — пошук, фільтри, сортування, кошик і розпізнавання повного фіду товарів.
- api/catalog.js — same-origin proxy до production API постачальника з fallback на каталог-снапшот.
- favicon.svg — фірмова іконка.
- vercel.json — заголовки безпеки та правила кешування API.

## Preview

Гілка redesign-light-premium використовується для окремого Vercel preview-проєкту. Основний домен не змінюється, доки не пройдені перевірки каталогу, замовлень, оплати та доставки.

## API та секрети

Preview читає каталог через власний same-origin API proxy, який звертається до публічного production API та має fallback на shop_data.json. Фронтенд підтримує масиви й словники товарів, поля Yugtorg (name_ukr, artikul, cat_top, cat_2l, cat, cat_id) та будує фільтр категорій з отриманих даних. Секретні ключі не зберігаються у frontend і не комітяться до Git.

Поточні серверні інтеграції потребують перевірки/налаштування:

- YUGTORG_API_KEY — API постачальника.
- NOVAPOSHTA_API_KEY — API Нової Пошти (саме таку назву перевіряє поточний health endpoint; старий README помилково вказував NOVA_POSHTA_API_KEY).
- MONO_TOKEN — токен Monobank, якщо використовується еквайринг.
- TELEGRAM_BOT_TOKEN та TELEGRAM_CHAT_ID — повідомлення про замовлення.
- ADMIN_SECRET — авторизація адміністративних API.
- CRON_SECRET — захист запланованих задач.
- BLOB_READ_WRITE_TOKEN — приватне зберігання замовлень.
- SELLER_IBAN, SELLER_EDRPOU, SELLER_NAME — реквізити для IBAN/QR.

Усі значення додаються тільки у Vercel → Project → Settings → Environment Variables. Не вставляйте ключі у вихідний код або публічні коміти.

## Production cutover checklist

1. Перевірити, що API постачальника повертає реальні товари, ціни та фото.
2. Перевірити створення та збереження тестового замовлення.
3. Перевірити Нову Пошту, Telegram та платіжний сценарій у тестовому режимі.
4. Перевірити мобільну версію, SEO, політики та сторінки товарів.
5. Лише після цього перемикати energoautonomy.ua та energoautonomy.vercel.app.