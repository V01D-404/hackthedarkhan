# HTD MCP сервер · HTD MCP server

**Төлөв / Status:** MVP, live build only (`src/app/api/mcp/route.live.ts`, `src/app/api/mcp/staff/route.live.ts`). Ажилтны хандалт OAuth 2.1-ээр (2026-12-13) / staff access via OAuth 2.1 added 2026-12-13. Нийтийн plugin болгон бүртгээгүй. Ямар ч нэвтрэх түлхүүр, нууц тохиргоо энэ баримтад байхгүй. / Not registered as a public plugin. No credentials are published here or anywhere in the repository.

## Холбогдох цэг · Endpoint

- `POST <APP_URL>/api/mcp` — MCP Streamable HTTP, stateless (сесс хадгалахгүй), JSON хариу (`enableJsonResponse`).
- `GET` / `DELETE` → `405` (JSON-RPC алдаа). Server-sent stream болон session байхгүй.
- IP тус бүрд минутад 120 хүсэлтийн хязгаар (`rate_limits`). Өөр origin-оос ирсэн browser хүсэлтийг `403`-аар татгалзана (DNS rebinding хамгаалалт). Cookie ашиглахгүй.
- Rate limit per client IP (120/min). Cross-origin browser requests are refused with 403. Cookies are never used for MCP auth.
- `POST <APP_URL>/api/mcp/staff` — **нэвтрэлттэй** цэг: ижил 7 хэрэгсэл, ижил schema, ижил read-only зан төлөв. Хүсэлт бүрд `Authorization: Bearer <token>` шаардана: OAuth access token (энэ resource-д олгосон) эсвэл одоо байгаа `htdmcp_` ажилтны токен. Токенгүй/хүчингүй бол `401` + `WWW-Authenticate: Bearer resource_metadata="<origin>/.well-known/oauth-protected-resource/api/mcp/staff", scope="htd.staff.read"` (хүчингүй токенд `error="invalid_token"`).
- `POST <APP_URL>/api/mcp/staff` — **authenticated** endpoint with the same seven tools and schemas. Every request needs a bearer credential (an OAuth access token issued for this resource, or an existing `htdmcp_` staff token); otherwise `401` with a `WWW-Authenticate` challenge that points to the protected resource metadata. `/api/mcp` stays anonymous for the public tools and still accepts `htdmcp_` tokens for the two staff tools; OAuth access tokens are **not** accepted there (they are bound to `/api/mcp/staff`).

Код / Code: `src/server/mcp/server.ts` (tools), `src/server/mcp/data.ts` (aggregate queries), `src/server/mcp/auth.ts` (staff tokens, shared authority check `staffAuthority`), `src/server/mcp/oauth.ts` (OAuth 2.1), `src/server/mcp/facts.ts` (fixed public facts). SDK: `@modelcontextprotocol/sdk` 1.32.2 (`McpServer.registerTool`, `WebStandardStreamableHTTPServerTransport`).

## Хэрэгслүүд · Tools

Бүх хэрэгсэл `readOnlyHint: true`, `destructiveHint: false`, `idempotentHint: true`, `openWorldHint: false`; `outputSchema` + `structuredContent` ба богино текст (Монгол, дараа нь англи). SQL ажиллуулах, өгөгдөл өөрчлөх хэрэгсэл байхгүй.
All tools are read-only and closed-world, with an output schema, structured content and a short Mongolian-first text. There is no SQL tool and no mutation tool.

| Tool | Хандалт / Access | Буцаах өгөгдөл / Returns |
|---|---|---|
| `get_event_info` | Нийтийн / public | Тогтмол баримтууд, тус бүр `organizer_selected` / `pending_written_approval` / `planned` төлөвтэй (2027-03-13, 07:00–22:00 Asia/Ulaanbaatar; 31-р сургууль — бичгэн зөвшөөрөл хүлээгдэж байна; 150 сурагч, 20 ментор, 5 шүүгч, ~25 ажилтан, ~200 үндсэн оролцогч; 3 чиглэл; шагнал **төлөвлөгөөт, санхүүжилт баталгаажаагүй**). Бүртгэлийн бодит төлөв: `open` зөвхөн lifecycle `REGISTRATION_OPEN` + form нээлттэй + `HTD_ENROLLMENT` + `approvedEvent` бүгд зөвшөөрсөн үед; DB уншиж чадахгүй бол `unknown` (хэзээ ч `open` биш). |
| `get_registration_guide {role: builder\|mentor}` | Нийтийн | Алхмууд (mn+en), `/event`, `/tutorials` холбоос (`APP_URL` байвал бүтэн URL), бүртгэлийн төлөв. Оролцогчийн өгөгдөлгүй. |
| `get_schedule` | Нийтийн | Зөвхөн нийтэлсэн хөтөлбөр (`darkhan-os-2027`-ийн `schedule_items` + `schedule_published`, эсвэл эвент шууд явагдаж буй үед нийтийн stage feed). Нийтлээгүй бол `{published:false, items:[]}`. Хуучин жишээ хөтөлбөрийг хэзээ ч буцаахгүй. |
| `get_rules` | Нийтийн | `htd-2027-rules-draft`, төлөв `pending_approval`. |
| `get_capacity_summary` | Нийтийн | Зөвхөн нэгтгэл: суудал (нийт, батлагдсан, хянагдаж буй, хүлээлгийн, үлдсэн), баг/хязгаар, менторын суудал/20, батлагдсан сургуулийн тоо ба сургууль тус бүрийн хязгаар. Нэр, сургуулиар задаргаа, id байхгүй. |
| `get_operations_summary` | **Ажилтан / staff** | Үе шат; ирц (ирсэн, гарсан, одоо байгаа); ажлын жагсаалт хийгдсэн/нийт; баг; илгээсэн төсөл; лангуу; шүүлтийн үе бүрийн төлөв ба баталсан үнэлгээний тоо. |
| `get_team_coverage_summary` | **Ажилтан / staff** | Менторгүй баг; менторын ачаалал 0/1/2 (дээд 2); шүүлтийн үе бүрд: илгээсэн төсөл, ≥3 хүчинтэй (түгжсэн, татгалзаагүй) үнэлгээтэй төсөл, дутуу төсөл, татгалзлын тоо. |

**Хэзээ ч буцаахгүй / Never returned:** хүүхдийн нэр, холбоо барих мэдээлэл, асран хамгаалагчийн өгөгдөл, хүсэлтийн хариулт, төслийн агуулга, шүүгч тус бүрийн оноо, токен, hash, нууц тохиргоо. / Child names, contact details, guardian data, application answers, submission content, per-judge scores, tokens, hashes or secrets.

Токенгүй үед ч бүх 7 хэрэгсэл жагсаалтад харагдана; ажилтны хоёр хэрэгслийн тайлбарт «Staff only» гэж бичсэн. Токенгүй/хүчингүй үед тэдгээр нь `isError: true` ба «Нэвтрэх эрх шаардлагатай / Authentication required» буцаана; нийтийн хэрэгслүүд хэвийн ажиллана.

## Ажилтны токен · Staff bearer tokens

- Формат: `Authorization: Bearer htdmcp_<43 base64url тэмдэгт>` (32 санамсаргүй байт). DB-д зөвхөн SHA-256 hex (`os_mcp_tokens.hash`) хадгална; токеныг үүсгэх үед **нэг удаа** харуулна.
- Дуудлага бүрд шалгана: hash таарах, цуцлаагүй, хугацаа дуусаагүй, хэрэглэгч байгаа, имэйл баталгаажсан, идэвхгүй болгоогүй, TOTP идэвхтэй (токен үүссэнээс хойш дахин бүртгээгүй), мөн одоо `darkhan-os-2027`-д organizer эрхтэй эсвэл `os-access`-ийн дагуу зөвшөөрөгдсөн admin/super admin/founder. `last_used_at` шинэчилнэ.
- Удирдлага: `GET/POST/DELETE /api/v2/mcp-tokens` (нэвтэрсэн session, ижил origin, MFA давсан, organizer/admin эрх, Zod, rate limit, `os_audit`: `mcp_token_created` / `mcp_token_revoked`). Хугацаа 1–30 хоног (анхдагч 7), нэг хэрэглэгчид идэвхтэй 5 хүртэл. Цуцлахад зөвхөн өөрийн MFA session хангалттай (эрхээ алдсан ажилтан ч алдагдсан токеноо цуцлах боломжтой).
- UI: `src/features/event/mcp-tokens.tsx` (`McpTokens`) — зохион байгуулагчийн хэсэгт байрлуулна.
- Токеныг чат, репозитор, баримт бичигт бүү хуул. Алдагдсан бол шууд цуцал. / Never paste a token into chats, repositories or documents; revoke immediately if leaked.

## OAuth 2.1 (ажилтны холболт) · OAuth 2.1 for staff access

MCP Authorization spec (2025-06-18 / 2025-11-25)-ийн дагуу. Гадны клиент (Claude, ChatGPT, Inspector, Claude Code) ажилтны хэрэгслийг хувийн токен хуулахгүйгээр, хэрэглэгч өөрөө нэвтэрч зөвшөөрснөөр ашиглана.
Implements the MCP Authorization spec: external clients get staff access after the user signs in and approves; no token copy-paste.

| Зүйл / Item | Утга / Value |
|---|---|
| Protected Resource Metadata (RFC 9728) | `GET /.well-known/oauth-protected-resource/api/mcp/staff` (мөн root `/.well-known/oauth-protected-resource`) |
| Authorization Server Metadata (RFC 8414) | `GET /.well-known/oauth-authorization-server` · issuer = сайтын origin |
| Resource (RFC 8707 audience) | `<origin>/api/mcp/staff` |
| Scope | `htd.staff.read` (ганц, зөвхөн унших / single read-only scope) |
| Authorization endpoint | `GET /api/mcp/oauth/authorize` → зөвшөөрлийн хуудас `/oauth/authorize` |
| Token endpoint | `POST /api/mcp/oauth/token` (`authorization_code`, `refresh_token`) |
| Dynamic Client Registration (RFC 7591) | `POST /api/mcp/oauth/register` |
| Revocation (RFC 7009) | `POST /api/mcp/oauth/revoke` |
| PKCE | `S256` заавал; `plain` татгалзана / S256 required, plain refused |
| Client auth | `none` (public + PKCE), `client_secret_basic`, `client_secret_post` |
| `iss` (RFC 9207) | Хариу бүрд `iss` буцаана / every authorization response carries `iss` |
| Client ID Metadata Documents | Дэмжихгүй (`client_id_metadata_document_supported: false`); DCR ашиглана |

**Дүрэм / Rules**

- Redirect URI: зөвхөн `https://…`, эсвэл `http://localhost`, `http://127.0.0.1`, `http://[::1]` (loopback дээр порт чөлөөтэй, RFC 8252). Fragment, user:password, бусад scheme (`javascript:`, `myapp://`) татгалзана. Клиент тус бүрд 1–5 URI. Authorization үед бүртгэлтэй URI-тай яг таарах ёстой. / https only, or http on loopback hosts (any port on loopback); exact match otherwise.
- Бүртгэл: IP тус бүрд цагт 10, нийт цагт 100; идэвхтэй клиент 200 хүртэл (хэтэрвэл `429 temporarily_unavailable`). Ашиглаагүй клиент 24 цагийн дараа хүчингүй болж, дараагийн бүртгэлийн үед устгагдана; ашигласан клиент холболтынхоо хугацаагаар сунгагдана. Клиентийн нэр өөрөө мэдүүлсэн тул зөвшөөрлийн хуудсанд «self-declared» гэж харагдана. / Registration is rate-limited and capped; unused clients expire after 24 h.
- Зөвшөөрлийн хуудас: нэвтэрсэн, имэйл баталгаажсан, **энэ session-д TOTP шалгагдсан**, одоо `mcpStaff` (Darkhan эвентийн organizer grant + MFA, эсвэл founder; зөвхөн admin/super_admin эрхтэй данс **хамаарахгүй** — admin space нь зөвхөн `org.read`/`event.read`/`role.manage`) хэрэглэгч л «Зөвшөөрөх» харна. Portal горимд organizer host (`org.`) дээр зөвшөөрнө; admin host дээр татгалзана. / Admin-only accounts cannot authorise or call protected tools. Клиентийн нэр, код илгээх host, scope, resource, хэрэглэгчийн имэйлийг харуулна. Allow/Deny нь нэг удаагийн, 10 минутын, тухайн хэрэглэгч + session-д холбогдсон request token-оор (CSRF) ба same-origin JSON POST-оор явна. Алдааны хариу RFC 6749 §4.1.2.1-ийн дагуу: буруу клиент/redirect-ийг хэзээ ч redirect хийхгүй; бусад алдаа `error`, `state`, `iss`-тэй буцна. / Consent requires verified email, a TOTP-verified session and current staff authority; the decision uses a single-use, session-bound request token.
- Код: 2 минут, нэг удаа. Буруу verifier код-ыг шатаана. Дахин ашиглавал тэр кодоор олгосон холболтыг бүхэлд нь цуцална. / Codes: 2 min, single use; replay revokes the grant.
- Access token: opaque `htdat_…`, 1 цаг. Refresh token: opaque `htdrt_…`, эргэлттэй (rotation) — хуучин refresh token-г дахин ашиглавал бүх гэр бүлийг (grant) цуцална (reuse detection). Холболт (grant) 30 хоног. Бүх код/токен/secret зөвхөн SHA-256 hash-аар хадгалагдана; харьцуулалт constant-time; лог-д хэзээ ч бичихгүй. / Access 1 h, refresh rotation with reuse detection, grant 30 days; hashes only.
- Audience: токен нь `<origin>/api/mcp/staff`-д холбогдсон; өөр origin эсвэл `/api/mcp` дээр ажиллахгүй. / Tokens are bound to the staff resource URL.
- Эрх дуудлага бүрд дахин шалгагдана: токен, grant, данс (баталгаажсан, идэвхтэй), TOTP grant-аас хойш дахин тохируулаагүй, одоогийн organizer/admin эрх. Эрх хасагдмагц дараагийн дуудлага татгалзана; refresh ч татгалзана. / Authority is re-checked on every call and refresh.
- Аудит (`os_audit`): `mcp_oauth_authorized` (Allow), `mcp_oauth_granted` (токен олгосон), `mcp_oauth_revoked` (хэрэглэгч/клиент цуцалсан), `mcp_oauth_reuse_revoked` (код/refresh дахин ашигласан).
- Хүснэгт / Tables (migration `drizzle/0031_mcp_oauth.sql`, RLS on, public API roles revoked): `os_oauth_clients`, `os_oauth_grants`, `os_oauth_codes`, `os_oauth_tokens`.
- UI: зохион байгуулагчийн «AI холболт (MCP)» хэсэг (`src/features/event/mcp-oauth.tsx`): хоёр хаягийг хуулах, клиент тус бүрийн заавар, өөрийн OAuth холболтын жагсаалт (клиент, үүсгэсэн, сүүлд ашигласан, дуусах) ба цуцлах; доор нь хувийн `htdmcp_` токенууд. API: `GET/DELETE /api/mcp/oauth/grants` (session + MFA + same-origin).

**Portal горим / Portal routing.** OAuth-ийн issuer/resource нь хүсэлтийн host (зөвшөөрөгдсөн portal host бол `https://<host>`), hosted нэг host-той бол `APP_URL`, локал бол хүсэлтийн origin. Portal горимд workspace host дээрх `/login` нь SSO руу шилжиж `next`-ийг алддаг тул эхлээд тухайн host-д (жишээ нь organization.hackthedarkhan.xyz) нэвтэрч, дараа нь клиентээс холбоно. / In portal mode sign in to the workspace host first, then connect.

## Турших · Testing

### Автомат тест / Automated

```bash
psql -h 127.0.0.1 -p 55583 -U agent -d template1 -c 'DROP DATABASE IF EXISTS htd_mcp_test WITH (FORCE)' -c 'CREATE DATABASE htd_mcp_test'
DATABASE_URL=postgres://agent@127.0.0.1:55583/htd_mcp_test HTD_ENROLLMENT=local-test node --import tsx scripts/test-mcp.ts
```

Хоосон локал DB-д migration хийж, зохиомол өгөгдөл үүсгээд SDK Client-ээр (InMemory ба бодит route handler-ээр Streamable HTTP) бүх хэрэгслийг шалгана.

OAuth:

```bash
psql -h 127.0.0.1 -p 55583 -U agent -d template1 -c 'DROP DATABASE IF EXISTS htd_oauth WITH (FORCE)' -c 'CREATE DATABASE htd_oauth'
DATABASE_URL=postgres://agent@127.0.0.1:55583/htd_oauth HTD_ENROLLMENT=local-test node --import tsx scripts/test-oauth.ts
```

`scripts/test-oauth.ts` нь Next route handler-уудыг процесс дотор дуудна: metadata, DCR (буруу redirect татгалзах), MCP SDK client-ийн бүтэн урсгал (401 → discovery → DCR → authorize/consent → PKCE code exchange → tools), буруу verifier, код дахин ашиглах, хугацаа дууссан access token, refresh rotation + reuse detection (зэрэгцээ refresh орно), revocation, audience mismatch, ажилтан бус хэрэглэгч, эрх хасах / TOTP дахин тохируулах, 401 + `WWW-Authenticate`, нийтийн хэрэгсэл өөрчлөгдөөгүй, клиентийн хязгаар ба хугацаа.
`scripts/test-oauth.ts` drives the Next route handlers in-process, including a full MCP SDK client OAuth flow.

### MCP Inspector

UI:

```bash
npx @modelcontextprotocol/inspector
# Transport: Streamable HTTP · URL: http://localhost:3000/api/mcp
# Staff tools: Authentication → header "Authorization" = "Bearer <token>"
```

Inspector UI-г **proxy горимоор** ашиглана (анхдагч). Browser-ээс шууд холбох горим өөр origin-оос ирэх тул `403` авна.
Use the Inspector's default proxy connection; direct browser connections are cross-origin and are refused.

CLI:

```bash
npx @modelcontextprotocol/inspector --cli http://localhost:3000/api/mcp --transport http --method tools/list
npx @modelcontextprotocol/inspector --cli http://localhost:3000/api/mcp --transport http --method tools/call --tool-name get_event_info
npx @modelcontextprotocol/inspector --cli http://localhost:3000/api/mcp --transport http --method tools/call \
  --tool-name get_registration_guide --tool-arg role=builder
# Staff:
npx @modelcontextprotocol/inspector --cli http://localhost:3000/api/mcp --transport http \
  --header "Authorization: Bearer $HTD_MCP_TOKEN" --method tools/call --tool-name get_operations_summary
```

`$HTD_MCP_TOKEN`-ийг shell-ийн түр хувьсагчид хадгална; history, файлд бүү бич.

## Клиент холбох · Connecting clients

> Claude.ai болон ChatGPT-ийн cloud connector нь серверт интернэтээс хүрдэг тул **нийтэд нээлттэй HTTPS deploy** шаардлагатай. Энэ орчинд (локал) тэр холболтыг шалгаагүй; зөвхөн in-process тест ба MCP SDK client-ийн урсгалыг шалгасан. / Claude.ai and ChatGPT cloud connectors need a public HTTPS deployment; that was **not verified here** (only in-process tests with the MCP SDK client).

Холбох хаягийг «AI холболт (MCP)» хэсгээс хуулна. Ажилтны хаяг: `https://<host>/api/mcp/staff`. Нийтийн: `https://<host>/api/mcp`.

### Claude (custom connector, OAuth)

Settings → Connectors → *Add custom connector* → URL `https://<host>/api/mcp/staff`. Advanced settings-ийн OAuth Client ID/Secret-ийг хоосон үлдээнэ (Claude өөрөө DCR-ээр бүртгүүлнэ). *Connect* → HTD-д нэвтэрч TOTP оруулна → зөвшөөрлийн хуудсанд redirect host `claude.ai` эсэхийг шалгаад «Зөвшөөрөх». Бүх 7 хэрэгсэл ажиллана. Нийтийн хэрэгсэл л хэрэгтэй бол `https://<host>/api/mcp` (нэвтрэлтгүй).
Add the staff URL as a custom connector, leave client ID/secret empty, Connect, sign in with TOTP, check the redirect host and Allow.

### ChatGPT (developer mode connector, OAuth)

Settings → Apps & Connectors → Advanced → *Developer mode* → *Create* (connector) → MCP server URL `https://<host>/api/mcp/staff`, Authentication **OAuth** → нэвтэрч, TOTP оруулж, redirect host `chatgpt.com` эсэхийг шалгаад «Зөвшөөрөх». Бүх хэрэгсэл read-only тул ChatGPT write confirmation асуухгүй байх ёстой. Нэвтрэлтгүй connector `https://<host>/api/mcp`-д зөвхөн нийтийн 5 хэрэгсэл ажиллана.
Create a developer-mode connector with OAuth authentication pointing at the staff URL.

### MCP Inspector (OAuth)

```bash
npx @modelcontextprotocol/inspector
# Transport: Streamable HTTP · URL: http://localhost:3000/api/mcp/staff
# Open Auth Settings → Quick OAuth Flow (эсвэл Guided OAuth Flow алхам алхмаар) → HTD-д нэвтэрч «Зөвшөөрөх»
```

Inspector нь metadata, DCR, token хүсэлтийг browser-оос шууд илгээдэг тул эдгээр endpoint `Access-Control-Allow-Origin: *`-тэй (cookie ашиглахгүй). MCP хүсэлт өөрөө анхдагч proxy горимоор явна. / Inspector performs discovery/DCR/token calls from the browser (these endpoints allow CORS and use no cookies); keep the default proxy connection for MCP traffic.

### Claude Code

```bash
# OAuth (санал болгох / recommended): дараа нь Claude Code дотор /mcp → htd-staff → Authenticate
claude mcp add --transport http htd-staff https://<host>/api/mcp/staff
# Нийтийн хэрэгсэл / public tools only
claude mcp add --transport http htd https://<host>/api/mcp
# Хувийн токен / personal staff token (token stays in your local Claude Code config — keep it private)
claude mcp add --transport http htd https://<host>/api/mcp --header "Authorization: Bearer <token>"
```

### Claude Desktop

Settings → Connectors → *Add custom connector* → ажилтны хэрэгсэлд `https://<host>/api/mcp/staff` (OAuth, дээрх Claude-ийн алхам), нийтийн хэрэгсэлд `https://<host>/api/mcp`. Хувийн токен ашиглах шаардлагатай бол локал `mcp-remote` bridge-ийг `claude_desktop_config.json`-д тохируулж болно:

```json
{ "mcpServers": { "htd": { "command": "npx", "args": ["-y", "mcp-remote", "https://<host>/api/mcp", "--header", "Authorization: Bearer ${HTD_MCP_TOKEN}"], "env": { "HTD_MCP_TOKEN": "<token>" } } } }
```


## Хязгаарлалт · Limitations

- Нийтийн plugin/marketplace-д бүртгээгүй; deploy хийгээгүй. Production-д нээхээс өмнө эзэмшигчийн зөвшөөрөл шаардлагатай.
- OAuth нь зөвхөн in-process тест ба MCP SDK client-ээр шалгагдсан; Claude.ai / ChatGPT cloud connector-ыг нийтийн HTTPS deploy дээр шалгаагүй. / OAuth verified only in-process; Claude.ai/ChatGPT cloud connectors not yet verified on a public HTTPS deployment.
- Client ID Metadata Documents (SEP-991) дэмжихгүй; DCR нээлттэй боловч хязгаартай. Хэрэв олон IP-ээс бүртгэл дүүргэвэл 24 цаг хүртэл шинэ клиент `429` авч болно. / Open DCR is capped; a distributed flood can block new registrations for up to a day.
- Хувийн `htdmcp_` токен хэвээр (Claude Code, Inspector, `/api/mcp`); OAuth-ийг илүүд үзнэ. / Personal tokens remain; OAuth is preferred.
- `src/features/tutorials/content.ts`-ийн MCP заавар (ChatGPT/Claude Desktop алхам) OAuth-оос өмнөх төлөвийг тайлбарласан хэвээр — шинэчлэх шаардлагатай. / The MCP tutorial content still describes the pre-OAuth state.
- DB холбогдохгүй үед rate limit алгасаж, хэрэгслүүд `unknown`/алдаа буцаана (нийтийн тогтмол баримт ажиллана).
- `get_registration_guide` нь `/event`, `/tutorials` канон замыг буцаана; `/tutorials` хуудас байршуулсан эсэхийг release бүрд шалгана.
