# ATA Nova Talk Bot

ربات ارتباط خصوصی و پشتیبانی ATA Nova Apps بر پایه Telegram Bot API و Cloudflare Workers.

## قابلیت‌ها
- دریافت پیام خصوصی متنی و رسانه‌ای کاربران
- ارسال پیام دریافتی به مدیر
- پاسخ مدیر با Reply روی نسخه کپی‌شده پیام مخاطب
- نگهداری فهرست مخاطبان و حداکثر ۱۰۰ رویداد آخر هر مخاطب در Cloudflare KV
- دستورات مدیریتی: `/users`، `/history ID`، `/block ID` و `/unblock ID`

## نیازمندی‌ها
- یک ربات ساخته‌شده با BotFather
- یک Cloudflare Worker
- یک KV Namespace با نام دلخواه و Binding دقیقاً با نام `ATA_DATA`

## تنظیم متغیرها و Secrets در Cloudflare
در Worker بخش Settings → Variables and Secrets این موارد را تعریف کنید:

| نام | نوع | مقدار |
|---|---|---|
| `BOT_TOKEN` | Secret | توکن ربات از BotFather |
| `ADMIN_ID` | Variable یا Secret | شناسه عددی تلگرام مدیر |
| `WEBHOOK_SECRET` | Secret | یک رشته تصادفی امن، حداقل ۳۲ نویسه |
| `ATA_DATA` | KV binding | اتصال به KV Namespace |

توکن ربات و مقدار WEBHOOK_SECRET را در فایل‌ها یا مخزن GitHub قرار ندهید.

## تنظیم webhook
پس از Deploy شدن Worker، webhook را با درخواست زیر ثبت کنید. به‌جای مقادیر نمونه، توکن و secret واقعی خودتان را وارد کنید:

```text
https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://<WORKER_HOST>/webhook/<WEBHOOK_SECRET>&secret_token=<WEBHOOK_SECRET>
```

نمونه میزبان Worker این پروژه:
`atanova-talkbot.lotosman.workers.dev`

درخواست موفق باید خروجی `"ok":true` بدهد. برای بررسی:
```text
https://api.telegram.org/bot<TOKEN>/getWebhookInfo
```

## روش استفاده
1. کاربر به ربات پیام خصوصی می‌دهد و Start را می‌زند.
2. پیام او به گفت‌وگوی مدیر منتقل می‌شود.
3. مدیر روی خود پیام کپی‌شده Reply می‌کند؛ نه روی پیام اطلاع‌رسانی جداگانه.
4. پاسخ مدیر به همان مخاطب ارسال می‌شود.

## دستورات مدیر
- `/users` — فهرست مخاطبان
- `/history 123456789` — نمایش تاریخچه
- `/block 123456789` — مسدودسازی مخاطب
- `/unblock 123456789` — رفع مسدودی

## نکات
- این پروژه به polling نیاز ندارد؛ ارتباط از طریق webhook انجام می‌شود.
- Worker و KV تابع محدودیت‌های طرح Cloudflare هستند.
- پیش از استفاده عمومی، ارسال و دریافت متن، عکس، فایل، صوت و پاسخ مدیر را با چند حساب آزمایش کنید.
- اطلاعات کاربران در KV ذخیره می‌شود؛ فقط داده‌های ضروری را نگهداری کنید و سیاست حریم خصوصی مناسبی برای کاربران اعلام کنید.

ساخته‌شده برای **ATA Nova Apps**.
