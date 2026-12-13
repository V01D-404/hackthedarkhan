# HTD MCP сервер · HTD MCP server

**Төлөв / Status:** MVP, live build only (`src/app/api/mcp/route.live.ts`). Нийтийн plugin болгон бүртгээгүй. Ямар ч нэвтрэх түлхүүр, нууц тохиргоо энэ баримтад байхгүй. / Not registered as a public plugin. No credentials are published here or anywhere in the repository.

## Холбогдох цэг · Endpoint

- `POST <APP_URL>/api/mcp` — MCP Streamable HTTP, stateless (сесс хадгалахгүй), JSON хариу (`enableJsonResponse`).
- `GET` / `DELETE` → `405` (JSON-RPC алдаа). Server-sent stream болон session байхгүй.
- IP тус бүрд минутад 120 хүсэлтийн хязгаар (`rate_limits`). Өөр origin-оос ирсэн browser хүсэлтийг `403`-аар татгалзана (DNS rebinding хамгаалалт). Cookie ашиглахгүй.
- Rate limit per client IP (120/min). Cross-origin browser requests are refused with 403. Cookies are never used for MCP auth.

Код / Code: `src/server/mcp/server.ts` (tools), `src/server/mcp/data.ts` (aggregate queries), `src/server/mcp/auth.ts` (tokens), `src/server/mcp/facts.ts` (fixed public facts). SDK: `@modelcontextprotocol/sdk` 1.32.2 (`McpServer.registerTool`, `WebStandardStreamableHTTPServerTransport`).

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

## Турших · Testing

### Автомат тест / Automated

```bash
psql -h 127.0.0.1 -p 55583 -U agent -d template1 -c 'DROP DATABASE IF EXISTS htd_mcp_test WITH (FORCE)' -c 'CREATE DATABASE htd_mcp_test'
DATABASE_URL=postgres://agent@127.0.0.1:55583/htd_mcp_test HTD_ENROLLMENT=local-test node --import tsx scripts/test-mcp.ts
```

Хоосон локал DB-д migration хийж, зохиомол өгөгдөл үүсгээд SDK Client-ээр (InMemory ба бодит route handler-ээр Streamable HTTP) бүх хэрэгслийг шалгана.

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

### Claude Code

```bash
# Нийтийн хэрэгсэл / public tools only
claude mcp add --transport http htd https://<host>/api/mcp
# Ажилтан / staff (token stays in your local Claude Code config — keep it private)
claude mcp add --transport http htd https://<host>/api/mcp --header "Authorization: Bearer <token>"
```

### Claude Desktop

Settings → Connectors → *Add custom connector* → URL `https://<host>/api/mcp` (нийтийн хэрэгсэл). Custom connector нь bearer header тохируулах боломжгүй тул ажилтны хэрэгслийг Claude Code эсвэл Inspector-оор ашиглана. Хэрэв header шаардлагатай бол локал `mcp-remote` bridge-ийг `claude_desktop_config.json`-д тохируулж болно:

```json
{ "mcpServers": { "htd": { "command": "npx", "args": ["-y", "mcp-remote", "https://<host>/api/mcp", "--header", "Authorization: Bearer ${HTD_MCP_TOKEN}"], "env": { "HTD_MCP_TOKEN": "<token>" } } } }
```

### ChatGPT

Developer mode / custom connector нь зөвхөн **нэвтрэлтгүй (no auth)** эсвэл **OAuth** холболтыг дэмждэг. Энэ сервер OAuth 2.1 хэрэгжүүлээгүй тул ChatGPT-д **зөвхөн нийтийн 5 хэрэгсэл** ажиллана; ажилтны хоёр хэрэгсэл «Authentication required» буцаана. Ажилтны хэрэгслийг Inspector эсвэл Claude Code-оор bearer токентой ашиглана. OAuth 2.1 (MCP authorization spec) хэрэгжүүлэх хүртэл ChatGPT-д ажилтны өгөгдөл нээхгүй.

ChatGPT developer mode / custom connectors support only no-auth or OAuth. Until OAuth 2.1 is implemented, only the public tools work in ChatGPT; staff tools are for Inspector and Claude with a bearer token.

## Хязгаарлалт · Limitations

- Нийтийн plugin/marketplace-д бүртгээгүй; deploy хийгээгүй. Production-д нээхээс өмнө эзэмшигчийн зөвшөөрөл шаардлагатай.
- OAuth 2.1 байхгүй (bearer токен нь MVP-ийн түр арга).
- DB холбогдохгүй үед rate limit алгасаж, хэрэгслүүд `unknown`/алдаа буцаана (нийтийн тогтмол баримт ажиллана).
- `get_registration_guide` нь `/event`, `/tutorials` канон замыг буцаана; `/tutorials` хуудас байршуулсан эсэхийг release бүрд шалгана.
