# Hack the Darkhan · Хөгжүүлэлтийн гар дамжуулалт

## Бэлэн болсон

- Нүүр, нэвтрэлт, сэргээх болон баталгаажуулах дэлгэцийг эх тарвага, постер, танигдах typography-тай шинэчилсэн. Интерфейс монгол хэлээр ачаалж, хуучин англи хэлний сонголтыг хэрэглэхгүй. Эвентийн нэр, хэрэглэгчийн оруулсан нэр болон зарим хуучин техникийн нэршил хэвээр.
- Шууд бүртгэл нийт болон чиглэлийн багтаамжийг нэг transaction-д шалгана. Асран хамгаалагчийн баталгаажуулалт суудал хадгалахгүй. Амжилттай бүртгэл нэг тасалбар, бүтээгчийн эрх үүсгэнэ. Давтан хүсэлт шинэ тасалбар үүсгэхгүй. Хуучин бүртгэл, аудит хадгалагдсан.
- Hosted account болон эвентийн бүртгэл анхнаасаа хаалттай. Ажилтны эрхэд баталгаажсан имэйл, DB role, серверийн allowlist зэрэг хэрэгтэй. Нэвтрэх буцах замыг нэг газраас шалгана. Hosted outbox нь HTTP-ээр нууц холбоос гаргахгүй.
- Бүтээгчийн дэвтэр, тусламж/ментор/тоног төхөөрөмжийн хувийн хүсэлт, ажилтны хариу ба мэдэгдэл нэмэгдсэн. Камерын QR нь зөвхөн нэвтрүүлэх зам дээр ажиллах зөвшөөрөлтэй. Гар ажиллагаа хэвээр.
- Экспод оруулахад багийн зөвшөөрөл болон зохион байгуулагчийн баталгаа шаардлагатай. Хувийн файлууд, нотолгоо, гадаад холбоос нийтэд гарахгүй. Онооны нийтлэл төслийн зөвшөөрлийг өөрчлөхгүй. Шүүгчийн зөрчил/татгалзал evidence таталтыг хаана.
- Тарвага туслах түгээмэл асуултад локал хариулна. Түлхүүртэй үед зөвхөн урьдчилан тодорхойлсон нийтийн сэдвийг Anthropic руу илгээнэ. Түүхий асуулт болон профайл дамжуулахгүй. Өдөрт хэрэглэгч/нэргүй хүсэлт гаргагчид 10, нийт 100 хүсэлтийг DB дээр хамтад нь тооцож, token хэрэглээг нэгтгэн хадгална.

## Supabase

Зориулалтын төсөл `tctdrgyxyicaembagnzp` · `hack-the-darkhan` · Токио. Дөрвөн Drizzle migration шинэ төсөлд бүртгэгдсэн. `ops/supabase-private.sql` нь application хүснэгтүүд дээр RLS асааж, нийтийн API эрхийг хаадаг. `htd_app` нь хязгаарлагдсан runtime login. Audit хүснэгтэд устгах болон засах эрхгүй.

SQL удирдлагын холболтоор synthetic мөр бичиж, дахин уншаад устгасан. `project-evidence` нь private bucket, 4 MB хязгаар, PNG/JPEG/WebP/PDF төрөлтэй. Workspace-ээс transaction pooler руу TCP хугацаа дууссан. Vercel-ээс DB холболт болон provider дээр файлын upload/download-ийг баталгаажуулаагүй.

Шинэ орчинд database owner-ийн session/direct connection-оор `npm run db:migrate` ажиллуулж, дараа нь RLS/policies-г шалгана. Runtime нь `htd_app` болон transaction pooler ашиглана. DB backup/PITR-г Supabase төлөвлөгөөнөөс шалгаж, restore rehearsal хийнэ. Storage backup, цэвэрлэгээ, хэрэглэгчийн өгөгдөл хадгалах хугацааг тусдаа батална.

## Vercel

Vercel production-ийн орчны хувьсагч өөрчлөх хүсэлтийг автомат хяналт татгалзсан. Одоогийн нийтийн хувилбар хуучин commit дээр байна, health нь HTTP 503 буцаасан. Үйлдлийг дахин хийхээс өмнө production environment өөрчлөхийг owner тусад нь баталгаажуулна.

Runtime тохиргоо `DATABASE_URL`, `APP_URL`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `SUPABASE_STORAGE_BUCKET`, `HTD_STAFF_EMAILS`. `DATABASE_MIGRATION_URL` нь migration ажиллуулах орчинд хэрэгтэй. `HTD_ACCOUNT_CREATION=closed`, `HTD_ENROLLMENT=closed`, `AI_ENABLED=0` эхлэх тохиргоо. `HTD_CONSENT_VERSION`-ийг батлагдсан зөвшөөрлийн бодлого гарсны дараа тохируулна.

Имэйлд `RESEND_API_KEY` болон `EMAIL_FROM`, эсвэл одоогийн SMTP хувьсагчид. Google ашиглах бол `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. AI-г ашиглах бол owner `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` оруулж, хүсвэл `AI_ENABLED=1` болон зохион байгуулагчийн тохиргоог идэвхжүүлнэ. Видео файл `public/media/htd-intro.mp4`-д орсны дараа `NEXT_PUBLIC_HTD_INTRO=1` хэрэглэнэ. Нууц утгыг зөвхөн provider dashboard-аар оруулна.

## Үлдсэн ажил

- Provider хүргэлт, хадгалалтын файл хөдөлгөөн, pooled холболт болон утасны camera-г бодит орчинд шалгах. Malware scan/quarantine болон backup restore баталгаажуулах.
- Guardian-ийн бүрэн e-consent, админд тусгай MFA, account export/deletion ба retention UI. Одоогоор staff-д серверийн allowlist ашиглаж байна.
- Олон нийтэд зөвшөөрөлтэй Q&A болон report/moderation, Teams/Discord тохиргоо. Хувийн хүсэлтийн queue ажиллана.
- Grand Prize, гэрчилгээ, тайзны самбар, суудал, хувцасны хэмжээ, incident бүртгэл, сургуулийн урилга, ивээн тэтгэгчийн өгөгдлийн удирдлага, төсөв ба зардал. Сонгосон нотолгоонд тулгуурласан шүүгчийн AI зөвлөгөө.
- Бүртгэл нээхээс өмнө эзэмшигч эвентийн дүрэм, насны хамгаалалт, асран хамгаалагч, venue, хугацаа, багтаамж болон operational татан авалтыг батална.

## Дахин ажиллуулах

- Локал шалгалт `npm ci`, `npm run typecheck`, `npm run lint`, `npm run build:all`, `npm test`.
- Суулгасан Chromium ашиглах бол `PW_EXECUTABLE_PATH=/usr/bin/chromium npm test`. Live тестүүд дотроо synthetic PGlite ашиглана. Hosted сангийн URL, production mail provider-ийг тестийн орчинд дамжуулахгүй.
- Demo `npm run build:demo` дараа `npm run start:demo`. Эвентийн бэлтгэлд public account болон enrollment gate-ийг хаалттай байлгана.
- Hosted smoke `POST /api/auth/register` → 403, PostgreSQL тохиргоогүй үед `GET /api/health` → 503, `GET /api/admin/outbox` → 404.
- Эхний админ хэрэгтэй бол зөвшөөрсөн орчинд `ADMIN_EMAIL` болон `ADMIN_PASSWORD`-оор нэг удаа bootstrap хийж, дараа нь тэдгээрийг орчноос авна. Hosted эрх ашиглах баталгаажсан имэйлийг `HTD_STAFF_EMAILS`-д оруулна.
- Баталгаажуулалт `typecheck`, `lint`, live/demo build амжилттай. Playwright 77 амжилттай, 1 алгассан. Алгассан нь desktop дээр аль хэдийн хийсэн 360–1920 px хүрээний давтан шалгалт.
- GitHub ажлын салбар `codex/htd-workshop`.
