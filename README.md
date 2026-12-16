# Raqmiyat — رقميات

Source code of **[raqmiyat.pages.dev](https://raqmiyat.pages.dev)**, an Arabic-first website with 30 small browser tools, a PDF/Word conversion suite, a services order page with order tracking, a subscriber dashboard and a small admin panel.

Everything a visitor does with the tools happens inside their browser. Files are never uploaded to a server.

[العربية ↓](#العربية)

---

## What it is

- **22 everyday tools** (`tools.html`) — QR maker, Arabic text cleaner, password generator, installment, zakat and percentage calculators, age and date-difference calculators, Hijri date converter, unit converter, WhatsApp link maker, SRT subtitle shifter, color extractor, Arabic CV builder, voice recorder, word counter, budget and savings tools, and more.
- **8 document tools** (`pdf.html`) — Word→PDF, text→PDF, PDF→Word, merge, split, rotate, compress and watermark, all in the browser.
- **Services page** (`services.html`) with an order form (`order.html`): each order gets a number, and the customer can check its status with that number plus the contact they left.
- **Subscriber dashboard** (`manage.html`): subscribing returns a private token link the subscriber can use to see their status or cancel. No password, no account.
- **Admin panel** (`admin.html`): order list and status, 30-day views, ratings, subscriber count, and an ad slot editor. Protected by a PIN held as a server secret, with a 12-hour signed token after login.
- **Arabic and English** UI through `i18n.js`; Arabic is the default (`lang="ar" dir="rtl"`).

## Stack

- Plain HTML, CSS and JavaScript. No framework, no bundler, no build step, no runtime dependencies.
- **Cloudflare Pages** for hosting, plus one **advanced-mode worker** (`_worker.js`) that serves the API next to the static files.
- **KV** (`SUBS` binding) for subscribers and rate-limit counters, **D1** (`DB` binding) for orders, ratings, page views and the ad slot.
- Third-party libraries are vendored in the repo so the site works offline and without a CDN. See [THIRD-PARTY.md](THIRD-PARTY.md).
- Security headers (CSP, HSTS, anti-framing, permissions policy) live in `_headers`; `admin.html` and `manage.html` are marked `noindex`.

## Project structure

```
.
├── index.html          home page
├── tools.html          the 22 everyday tools (markup + inline handlers)
├── tools.js            shared helpers for the tools
├── pdf.html            document tools page
├── pdf-tools.js        PDF merge/split/rotate/compress/watermark
├── convert-tools.js    Word→PDF, text→PDF, PDF→Word
├── services.html       editing / motion graphics services
├── order.html          order form and order tracking
├── app.html            the Android apps page
├── manage.html         subscriber dashboard (token link)
├── admin.html          admin panel
├── i18n.js             Arabic→English strings
├── ui.js               navigation, reveal-on-scroll, hero rotator, app buttons
├── ads.js, ads.json    local ad slots
├── style.css           all styling
├── _worker.js          Cloudflare Pages worker: public API + admin API
├── _headers            security headers and MIME types
├── fonts/              Cairo (Arabic + Latin subsets, self-hosted)
├── apps/               screenshots used by app.html
└── *.min.js, qrcode.js vendored libraries
```

## Run it locally

**Static preview** — good enough to browse the pages and try the browser-only tools:

```bash
python3 -m http.server 8080
# open http://localhost:8080
```

The `/api/*`, `/subscribe` and `/manage` calls will fail in this mode; the pages handle that and keep working.

**Full stack** — the worker and the bindings need Wrangler:

```bash
npm install -g wrangler
wrangler kv namespace create SUBS
wrangler d1 create raqmiyat
cp wrangler.toml.example wrangler.toml   # paste the ids Wrangler printed
echo 'ADMIN_PIN="123456"' > .dev.vars    # local admin PIN, never commit this file
wrangler pages dev .
```

Bindings used by `_worker.js`:

| Binding | Type | Purpose |
| --- | --- | --- |
| `SUBS` | KV namespace | subscribers (`e:<email>`, `k:<token hash>`) and rate-limit counters |
| `DB` | D1 database | `orders`, `ratings`, `stats`, `kv` (ad slot). Tables are created on first use. |
| `ADMIN_PIN` | secret | admin panel PIN; the login token is an HMAC of it, valid for 12 hours |
| `ASSETS` | built-in | static files, served by `env.ASSETS.fetch` |

## Deploy

1. Push this repo to GitHub.
2. In Cloudflare Pages, create a project from the repo. No build command, output directory `/`. `_worker.js` is picked up automatically in advanced mode.
3. Add the KV namespace (`SUBS`), the D1 database (`DB`) and the `ADMIN_PIN` secret to the project settings, then redeploy.

The live site uses the same layout and has been running on Cloudflare Pages since 2026.

## API surface

| Route | Method | What it does |
| --- | --- | --- |
| `/subscribe` | POST | email + consent → returns a private token; `429` on abuse |
| `/manage` | POST | token → status, or `cancel` |
| `/api/order` | POST | create an order, returns its number |
| `/api/order-status` | GET | order number + contact → status |
| `/api/rate`, `/api/ratings` | POST / GET | per-tool star ratings |
| `/api/stats` | POST | page view counter (aggregate, no cookies, no IP storage) |
| `/api/ad` | GET | current ad slot |
| `/api/admin/login`, `/api/admin/*` | POST | admin panel; every call needs the signed token |

Writes are rate-limited per IP through KV counters, and form endpoints carry a hidden honeypot field.

## Notes on this public copy

- The contact email in the pages was replaced with `contact@example.com`. Put your own address there before deploying your own instance.
- Android app binaries (`.apk`) are **not** in this repo: they are the apps the site distributes, not part of the website. The download links in `app.html` point at the live site.
- The Math Heroes web build and the unlisted game page are not included; `/abtal/*` redirects to the apps page on the live site.
- There is no environment file, key, token or database id in this repository. `ADMIN_PIN` is a Cloudflare secret; `.dev.vars` is ignored by git.

## Privacy

The tools run in the browser: uploaded files are read locally and never leave the device. The only network calls are the counters, orders, ratings, subscribers and the gold price used by the zakat tool. No third-party scripts, no analytics, no tracking cookies.

## License

MIT — see [LICENSE](LICENSE). © 2026 Ibrahim Al-Karkour.

The MIT license covers the code. The Raqmiyat name, the logo and the app screenshots in `apps/` are brand assets and are not licensed for reuse as your own branding. Vendored libraries keep their own licenses ([THIRD-PARTY.md](THIRD-PARTY.md)).

---

## العربية

كود موقع **[raqmiyat.pages.dev](https://raqmiyat.pages.dev)** — موقع عربي فيه ٣٠ أداة صغيرة تعمل داخل المتصفح، وأدوات تحويل PDF وورد، وصفحة خدمات مع طلب ومتابعة حالة، ولوحة مشترك، ولوحة إدارة صغيرة.

كل ما يعمله الزائر بالأدوات يحدث داخل متصفحه، ولا يُرفع أي ملف إلى أي خادم.

### ما فيه

- **٢٢ أداة يومية** في `tools.html`: صانع QR، منظّف النص العربي، مولّد كلمات المرور، حاسبات الأقساط والزكاة والنسبة المئوية والعمر والفرق بين تاريخين، محوّل التاريخ الهجري والوحدات، رابط واتساب جاهز، تعديل توقيت الترجمة SRT، استخراج الألوان، منشئ السيرة الذاتية، مسجّل الصوت، عدّاد الكلمات، وميزانية 50/30/20 وحلقة هدف الادخار وغيرها.
- **٨ أدوات مستندات** في `pdf.html`: وورد→PDF، نص→PDF، PDF→ورد، دمج، تقسيم، تدوير، ضغط، وعلامة مائية.
- **صفحة خدمات** وطلب عبر `order.html`: كل طلب يأخذ رقماً، والزبون يتابع حالته بالرقم ووسيلة التواصل التي كتبها.
- **لوحة مشترك** في `manage.html`: الاشتراك يعطي رابطاً خاصاً برمز، منه يشوف حالته أو يلغي اشتراكه، بلا حساب ولا كلمة سر.
- **لوحة إدارة** في `admin.html`: الطلبات وحالتها، زيارات ٣٠ يوماً، التقييمات، عدد المشتركين، وتحرير المساحة الإعلانية. محمية برقم سري محفوظ كسرّ على الخادم، وبعد الدخول يُصدر رمزاً موقّعاً صالحاً ١٢ ساعة.
- الواجهة عربية وإنجليزية عبر `i18n.js`، والعربية هي الأصل.

### التقنيات

HTML وCSS وJavaScript عادية، بلا إطار عمل وبلا خطوة بناء. الاستضافة على Cloudflare Pages مع عامل واحد (`_worker.js`) يقدّم الـAPI بجانب الملفات الثابتة. الاشتراكات وعدّادات الحدّ في KV، والطلبات والتقييمات والمشاهدات في D1. المكتبات الخارجية محفوظة داخل المستودع نفسه، فالعمل لا يحتاج CDN.

### التشغيل محلياً

```bash
python3 -m http.server 8080     # معاينة الصفحات والأدوات
```

أو بالنسخة الكاملة مع الـAPI:

```bash
npm install -g wrangler
wrangler kv namespace create SUBS
wrangler d1 create raqmiyat
cp wrangler.toml.example wrangler.toml
echo 'ADMIN_PIN="123456"' > .dev.vars
wrangler pages dev .
```

### النشر

ارفع المستودع إلى GitHub، ثم أنشئ مشروع Cloudflare Pages منه: بلا أمر بناء، ومجلد الإخراج `/`. أضف مساحة KV باسم `SUBS`، وقاعدة D1 باسم `DB`، والسرّ `ADMIN_PIN`، وأعد النشر.

### ملاحظات على هذه النسخة العامة

- إيميل التواصل في الصفحات استُبدل بـ`contact@example.com`؛ ضع بريدك قبل النشر.
- ملفات تطبيقات أندرويد (APK) ليست في المستودع لأنها التطبيقات التي يوزّعها الموقع وليست الموقع نفسه؛ روابط التحميل في `app.html` تشير إلى الموقع المباشر.
- نسخة لعبة أبطال الرياضيات للويب وصفحة اللعبة غير المدرجة غير موجودة هنا.
- لا يوجد في المستودع أي مفتاح أو توكن أو ملف بيئة أو معرّف قاعدة بيانات. رقم لوحة الإدارة سرّ على Cloudflare، وملف `.dev.vars` مستثنى من git.

### الخصوصية

الأدوات تعمل في المتصفح: الملفات تُقرأ محلياً ولا تخرج من الجهاز. الاتصالات الوحيدة هي الطلبات والتقييمات والاشتراك والمشاهدات وسعر الذهب في حاسبة الزكاة. بلا سكربتات خارجية وبلا تحليلات وبلا كوكيز تتبّع.

### الترخيص

MIT — راجع [LICENSE](LICENSE). © ٢٠٢٦ إبراهيم الكركور.

الترخيص يشمل الكود. اسم «رقميات» والشعار ولقطات التطبيقات في `apps/` أصول هوية وليست مرخّصة لإعادة استخدامها كعلامتك. المكتبات المحفوظة تخضع لتراخيصها ([THIRD-PARTY.md](THIRD-PARTY.md)).
