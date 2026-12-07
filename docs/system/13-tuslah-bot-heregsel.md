# AI туслах, agent-proxy, Telegram бот, тест / хэрэгслийн дэд бүтэц, байршуулалт, орчуулга

## Зорилго

- Порталын «AI туслах» цонх: хэрэглэгчийн асуултад ArcGIS-ийн өгөгдлөөс зөвхөн уншиж хариулна (текст, хүснэгт, график, тайлангийн файл).
- `agent-proxy`: хөтөч ба Telegram ботын хүсэлтийг хэлний загвар руу дамжуулах реле. Түлхүүр зөвхөн релед байна; реле ArcGIS-ийн өгөгдөл уншдаггүй (эрхийн хүснэгтээс бусад).
- Telegram бот: ижил туслахыг Telegram-аар, нэг үйлчилгээний дансаар, харагдацын хүрээгээр хязгаарлаж ажиллуулна.
- Тест / хэрэгсэл: `*.check.mjs` шалгууруудыг нэг командаар ажиллуулах, амьд өгөгдөлд бичихийг сүлжээний түвшинд хаах, өгөгдлийн аудит, орчуулгын түлхүүрийн шалгалт.
- Байршуулалт: GitHub Pages (статик экспорт), Cloudflare Worker эсвэл Windows хост дээрх реле, Docker / systemd дээрх бот.

## Файлууд

| Файл | Мөр | Үүрэг |
|---|---|---|
| src/lib/agent/client.ts | 459 | Асуултын гогцоо (`ask`, `askLoop`), релений хаягийн жагсаалт, нөөц хост руу шилжих, алдааны мэдэгдэл |
| src/lib/agent/tools.ts | 550 | 4 хэрэгслийн тодорхойлолт ба гүйцэтгэл, `where` шалгалт, хувийн талбарын хаалт, үр дүнгийн хашлага |
| src/lib/agent/registry.ts | 337 | Эх сурвалжийн каталог, харагдацын хүрээгээр шүүх, системийн зааврыг угсрах (`buildSystemPrompt`) |
| src/lib/agent/datasets.ts | 342 | Давхарга биш хүснэгтүүдийн бүртгэл (`ds:*`), анхааруулга, суурь шүүлт |
| src/lib/agent/links.ts | 229 | Эх сурвалж хоорондын холбоос, түлхүүр талбар, «аль нь үнэн эх» гэсэн мөрүүд |
| src/lib/agent/notes.ts | 171 | Ерөнхий анхааруулга, жор (recipe), хариултын хэлбэрийн дүрэм |
| src/lib/agent/overview.ts | 186 | `zone_overview` — нэг бүсийн бүх эх сурвалжийн тойм |
| src/lib/agent/compute.ts | 160 | `compute` хэрэгсэл: барилгын гүйцэтгэл, газар чөлөөлөлт |
| src/lib/agent/screenCompute.ts | 264 | Дэлгэцтэй ижил томьёогоор санхүүгийн нийт дүн ба багцын төлөвлөгөө |
| src/lib/agent/habeaScope.ts | 129 | «ХАБЭА — багцаар харах» эрхийг туслахад мөрдүүлэх шүүлт |
| src/lib/agent/blocks.ts | 115 | Хариултыг догол мөр / жагсаалт / хүснэгт / график / тайлан / төлөвлөгөө блок болгон задлах |
| src/lib/agent/chart.ts | 106 | Графикийн блокийн шалгалт (6 төрөл, цэгийн дээд тоо) |
| src/lib/agent/plan.ts | 23 | Төлөвлөгөөний блокийн задлалт |
| src/lib/agent/report.ts | 110 | Тайлангийн блок: формат, гарчиг, файлын нэр |
| src/lib/agent/reportCells.ts | 180 | Хүснэгтийн нүдний төрөл тодорхойлох |
| src/lib/agent/reportXlsx.ts | 92 | Excel файл үүсгэгч |
| src/lib/agent/reportDocx.ts | 153 | Word файл үүсгэгч |
| src/lib/agent/reportPdf.ts | 224 | PDF файл үүсгэгч |
| src/lib/agent/format.ts | 18 | Тоо, огнооны хэлбэр |
| src/lib/agent/driftLib.ts | 35 | Бүртгэл ба амьд үйлчилгээний зөрүүг тооцох цэвэр функц |
| src/lib/agent/agent.check.mjs | 401 | Амьд: хэрэгслүүд ба бүтэн асуулт-хариултын гогцоо |
| src/lib/agent/drift.check.mjs | 150 | Амьд: бүртгэлтэй эх сурвалж бүр хүрэгдэх, талбар байгаа эсэх |
| src/lib/agent/botImport.check.mjs | 15 | Ботын цөм Node дээр импортлогдох эсэх |
| src/lib/agent/habeaScope.check.mjs | 63 | ХАБЭА-ийн хүрээний шүүлт |
| src/lib/agent/links.check.mjs | 73 | Холбоосын бүрэн бүтэн байдал, системийн зааврын хэмжээний дээд хязгаар |
| src/lib/agent/plan.check.mjs | 67 | Төлөвлөгөөний блок |
| src/lib/agent/privateFields.check.mjs | 79 | Хувийн талбарын хаалт |
| src/lib/agent/relayHost.check.mjs | 29 | Итгэмжлэгдсэн релений хостын жагсаалт |
| src/lib/agent/report.check.mjs | 216 | Тайлангийн блок ба файл үүсгэгчид |
| src/lib/agent/screenCompute.check.mjs | 268 | Санхүүгийн нийт дүн, багцын төлөвлөгөөний томьёо |
| src/lib/agent/where.check.mjs | 127 | `where` шалгалт, шүүлт нэгтгэх |
| src/lib/agent/zoneLocale.check.mjs | 40 | Бүсийн нэрийн хэл |
| src/components/AgentButton.tsx | 50 | Туслахын товч, цонх нээх |
| src/components/AgentChat.tsx | 408 | Харилцааны цонх, түүхийг танах, явцын мөр |
| src/components/AgentMarkdown.tsx | 77 | Блокуудыг зурах |
| src/components/AgentChart.tsx | 58 | Графикийн блок |
| src/components/AgentPlan.tsx | 46 | Төлөвлөгөөний блок |
| src/components/AgentReport.tsx | 103 | Тайлан татах товчнууд |
| src/components/agent.module.css | 414 | Цонхны загвар (гүйлгэж харав) |
| src/components/smoke.ui.check.mjs | 248 | Харагдац / компонент бүрийг сүлжээгүйгээр анхны төлөвт нь зурах шалгуур |
| agent-proxy/server.mjs | 723 | Node реле: нэвтрэлт, хязгаар, төсөв, нийтийн чат |
| agent-proxy/worker.mjs | 539 | Cloudflare Worker реле (ижил дүрэм, KV-тэй) |
| agent-proxy/rateLimit.mjs | 301 | Давтамжийн хязгаар, зэрэг хүсэлт, өдрийн токены төсөв |
| agent-proxy/publicChat.mjs | 159 | Нийтийн вэбийн чат ба админ чатын дүрэм |
| agent-proxy/claudeCode.mjs | 447 | `claude -p` процессоор хариулах арын горим |
| agent-proxy/wrangler.toml | 97 | Worker-ийн тохиргоо (нууцгүй) |
| agent-proxy/.dev.vars.example | 21 | Локал Worker-ийн хувьсагчийн загвар |
| agent-proxy/package.json | 20 | Релений хамаарал, скрипт |
| agent-proxy/README.md | 469 | Релений заавар (гарчгаар харав) |
| agent-proxy/host/install.ps1 | 193 | Windows-ийн Scheduled Task суулгах, туннел сонгох |
| agent-proxy/host/run-relay.ps1 | 63 | Релег дахин асаах гогцоо, лог |
| agent-proxy/host/uninstall.ps1 | 17 | Task устгах |
| tools/telegram-bot.mjs | 654 | Telegram бот: команд, эрх олгох, дараалал, хязгаар |
| tools/telegram-arcgis.mjs | 130 | Ботын ArcGIS токен авах, шинэчлэх |
| tools/telegram-users.mjs | 124 | Зөвшөөрсөн хэрэглэгчийн файл |
| tools/telegram-views.mjs | 17 | Ботын олгож болох харагдацын багц |
| tools/telegram-format.mjs | 190 | Хариултыг Telegram-ийн HTML болгох |
| tools/telegram-*.check.mjs | 131 / 155 / 83 / 49 | Дээрх дөрвөн модулийн шалгуур (толгойгоор харав) |
| tools/test-all.mjs | 154 | Бүх `*.check.mjs`-ийг ажиллуулагч |
| tools/testRun.mjs | 50 | Нэг шалгуурын үр дүнг ангилах цэвэр функц |
| tools/test-users.mjs | 19 | Шалгуурын хэрэглэгчийн үүргийн бэлдэц |
| tools/ts-alias.mjs | 67 | Шалгуурын ачаалагч: орчны хувьсагч, бичилтийн хаалт, токен залгах |
| tools/ts-alias-hooks.mjs | 152 | `@/` зам, CSS стуб, `.tsx` хөрвүүлэлт |
| tools/ui-stub-arcgis.mjs | 33 | `@arcgis/core`-ийн стуб |
| tools/ui-stub-css.mjs | 15 | CSS модулийн стуб |
| tools/ui-stub-next-dynamic.mjs | 42 | `next/dynamic`-ийн стуб |
| tools/liveEnv.mjs | 127 | Enterprise хүрэгдэх эсэхийг нэг удаа шалгах |
| tools/liveFetch.mjs | 142 | Бичих endpoint-ийн хаалт, токеныг POST биед залгах |
| tools/agent-dev.mjs | 22 | Локал реле асаах |
| tools/live-ask.mjs | 48 | Командын мөрөөс нэг асуулт асуух |
| tools/i18n-extract.mjs | 194 | Орчуулгын түлхүүр гаргах / шалгах / цэвэрлэх |
| tools/i18n-keep.txt | 251 | Динамик түлхүүр ба шалгасан динамик цэгийн бүртгэл |
| tools/data-audit.mjs | 84 | Амьд өгөгдлийн аудит (зөвхөн уншина) |
| tools/audit/schema.mjs | 203 | Кодод нэрлэсэн талбар ба амьд мета |
| tools/audit/targets.mjs | 183 | Аудитын зорилтот хаяг, талбарын бүртгэл |
| tools/audit/cross.mjs | 445 | Хүснэгт хоорондын зөрүү (толгой, экспортоор харав) |
| tools/audit/report.mjs | 106 | Аудитын тайлан (Markdown / JSON) |
| tools/envParity.check.mjs | 150 | `NEXT_PUBLIC_*` хувьсагчийн жагсаалт код, жишээ файл, workflow-д ижил эсэх |
| tools/tokenInUrl.check.mjs | 85 | Токен зөвхөн POST биед |
| tools/writeEndpoints.check.mjs | 54 | Бичих endpoint таних ба хаалт |
| tools/devToken.check.mjs | 86 | Хөгжүүлэлтийн токен зөвхөн локал хостод |
| tools/syncAll.check.mjs | 65 | Синк скриптийн токены дамжуулалт |
| tools/publicChat.check.mjs | 116 | Нийтийн чатын дүрэм |
| tools/agentRateLimit.check.mjs, tools/agentWorker.check.mjs | 289 / 410 | Релений хязгаар ба Worker (толгойгоор харав) |
| tools/cssModulePurity.check.mjs, tools/dataAudit.check.mjs, tools/testRun.check.mjs, tools/outVerify.check.mjs | 133 / 106 / 51 / 62 | CSS модулийн цэвэр сонгогч, аудитын цэвэр функц, ажиллуулагч, `out/` шалгалт (толгойгоор харав) |
| tools/outVerify.mjs | — | `next build`-ийн дараах `out/` бүрэн эсэх |
| deploy/telegram-bot/Dockerfile | 53 | Ботын Node 22 дүрс |
| deploy/telegram-bot/docker-compose.yml | 39 | Ботын контейнер, `bot-data` volume |
| deploy/telegram-bot/selbe-bot.service | 37 | systemd нэгж |
| deploy/telegram-bot/.env.example | 56 | Ботын хувьсагчийн нэрс (утгагүй) |
| deploy/telegram-bot/README.md | 174 | Ботын байршуулах заавар |
| .github/workflows/deploy.yml | 148 | `main` руу push → шалгалт → build → GitHub Pages |
| .github/workflows/test.yml | 100 | Бусад салбар, PR → шалгалт → build |
| .github/dependabot.yml | 51 | Хамаарлын долоо хоног тутмын шинэчлэл |
| src/i18n/en.ts | 8556 | Англи толь (түлхүүр = монгол эх текст; бүтцээр харав) |
| src/i18n/enData.ts | 162 | Өгөгдлөөс ирдэг утгын орчуулга |
| src/lib/i18nCore.ts | 219 | `t`, `perLocale`, `setLocale`, `loadLocaleDict` |
| src/lib/i18n.tsx | 42 | React давхарга (`LocaleProvider`, `LocaleRemount`) |
| src/lib/i18nLazy.check.mjs | 145 | Модулийн түвшний `tr` дуудалтыг хориглох шалгуур (толгойгоор харав) |

Бусад хэсэгт хамаарах, энд зөвхөн толгойг нь харсан хэрэгслүүд: `tools/bagts-gun.mjs`, `bagts-tree.mjs`, `cashflow-import.mjs`, `cashflowMonthPlan.mjs`, `draft-gc.mjs`, `frames-per-day.mjs`, `hyanalt-demo.mjs`, `iot-verify.mjs`, `iot-verify2.mjs`, `iot-watch.mjs`, `ma-works-csv.mjs`, `negtgel-rebuild.mjs`, `negtgel-seed.mjs`, `dem-mesh.py`, `uyr-crf.py`. Бичдэг хэрэгслүүд (`cashflow-import`, `draft-gc`, `frames-per-day`, `hyanalt-demo`, `negtgel-*`) анхдагчаар зөвхөн тоолно; бичихэд тусгай туг (`--write`, `--apply`, `--i-know-this-is-production`) шаардана.

## Өгөгдлийн эх сурвалж

| ArcGIS-ийн жинхэнэ нэр (service / layer / table) | Порталын дэлгэцийн нэр | Кодын тогтмол | Унших / бичих |
|---|---|---|---|
| `SYS_Selbe_Permissions/FeatureServer/230` | «Хэрэглэгчийн эрх» (эрхийн хүснэгт) | релений `ARCGIS_PERMS_URL` | Реле хэрэглэгчийн токеноор уншина |
| Порталын `sharing/rest/community/self` | Нэвтрэлт | релений `ARCGIS_PORTAL` | Реле уншина (хэрэглэгч, байгууллагын дугаар) |
| `Cashflow_0909/0` (Enterprise дээр `Guitsetgel_talbe/182`) | «Төсөл төлөвлөгөө биелэлт» | `CASHFLOW_NEW`, туслахад `ds:cashflow2` | Унших |
| `HO_guitsetgel_arcgis_csv/196` | «Төлбөрийн акт (IPC)» / «Багцын санхүү»-гийн гэрээ, төлбөр | `HO_IPC`, туслахад `ds:ipc` | Унших |
| `selbe_bagts_guitsetgel_negtgel` | Багцын гүйцэтгэлийн нэгтгэл (харагдацын түлхүүр `pkgProg`) | `BAGTS_NEGTGEL`, туслахад `ds:pkg_progress` | Унших |
| ХАБЭА-ийн Survey123 үйлчилгээ (нэр нь `NEXT_PUBLIC_HABEA_LABOR_SVC`) | «ХАБЭА» — өдрийн тайлан | `HABEA.labor`, `ds:habea` | Унших |
| ХАБЭА-ийн ослын үйлчилгээ (нэр нь `NEXT_PUBLIC_HABEA_INCIDENT_SVC`) | «ХАБЭА» — «Осол, зөрчил» | `HABEA.incident`, `habea:osol` | Унших |
| `HAB_KRAN/194`, `HAB_KRAN/195` | «ХАБЭА» — кран, аюултай бүс | `HABEA.crane`, `habea:crane`, `habea:buffer` | Унших |
| `Gazar_choloololt/150`, `Gazar_choloololt/151` | «Газар чөлөөлөлт» — барилга, нэгж талбар | `GAZAR_CH`, `gazar:building`, `gazar:parcel` | Унших (хувийн талбар хаалттай) |
| `Selbe_parcel_20260906` | «Газар чөлөөлөлт» — үлдсэн нэгж талбар | `PARCEL_LEFT`, `land:left` | Унших |
| Төлөвлөлтийн хилийн давхарга | «Ерөнхий төлөвлөгөө» (харагдацын түлхүүр `plan`) | `BOUNDARY.plan`, `ds:boundary` | Унших |
| Бөглөх хуудасны эхний багцын хүснэгт | «Гүйцэтгэл» (харагдацын түлхүүр `guitsetgel`) | `PKGS[0]`, `ds:task_sheet` | Унших |
| Мэдрэгчийн хүснэгтүүд | «IoT» | `SENSORS`, `ds:iot_<түлхүүр>` | Унших |
| Усан сангийн давхарга | Усан сан | `USAN_SAN`, `ds:usan_san` | Унших |

- Туслах ArcGIS-д юу ч бичдэггүй.
- Бичигддэг зүйл: ботын локал файл (`telegram-users.json`, хандалтын төлөвийн файл), релений лог, Worker-ийн KV (хязгаар, төсвийн тоолуур).

## Ажиллагаа

1. **Асуулт (хөтөч)** — `src/components/AgentChat.tsx` → `client.ts` `ask` / `askLoop`. Гогцоо хөтөч дээр ажиллана: дээд тал нь 6 эргэлт, нэг асуулт 360 секунд, нэг релений дуудлага 240 секунд.
2. **Системийн заавар** — `registry.ts` `buildSystemPrompt`: хэрэглэгчийн харагдацын хүрээнд (`AgentScope`) орсон давхарга, хүснэгтийг каталог болгож, ерөнхий анхааруулга, өгөгдлийн холбоос, жорыг (шаардагдах эх сурвалж нь хүрээнд байвал) нэмнэ. Хэмжээний дээд хязгаарыг `links.check.mjs` барина.
3. **Реле рүү** — `client.ts`: `NEXT_PUBLIC_AGENT_API`-ийн таслалтай жагсаалтаас зөв хэлбэртэй ба итгэмжлэгдсэн хосттой хаягийг л авна. 502 / 503 / 504 / 530 дээр `/health`-ыг шалгаж дараагийн хост руу шилжинэ. Толгой: `x-arcgis-token` (хөтөч), `x-bot-secret` ба `x-bot-user` (зөвхөн Node), `x-prompt-sig` (зөвхөн Node).
4. **Реле** — `agent-proxy/server.mjs` эсвэл `worker.mjs`: гарал шалгах → нэвтрэлт шалгах → хязгаар, төсөв → хүсэлтийг цагаан жагсаалтаар цэвэрлэх (`sanitizeChat`) → загвар руу илгээх → хариуг буцаах, төсвийг бодит хэрэглээгээр тааруулах.
5. **Хэрэгсэл** — загвар хэрэгсэл дуудвал хөтөч өөрөө хэрэглэгчийн ArcGIS токеноор гүйцэтгэнэ (`tools.ts` `runTool`):
   - `describe_feature` — талбарын жагсаалт;
   - `query_feature` — статистик / бүлэглэлт эсвэл мөрийн жагсаалт;
   - `zone_overview` — нэг бүсийн тойм (`overview.ts`);
   - `compute` — `building_progress`, `finance_summary`, `pkg_plan`, `land` (`compute.ts`, `screenCompute.ts`).
   Үр дүнг санамсаргүй тэмдэгттэй хашлагад боож (`asToolData`), урт мөрийг тайрч (`capStrings`) буцаана.
6. **Харуулах** — `blocks.ts` `parseBlocks` хариултыг блок болгож, `AgentMarkdown.tsx` зурна. «Эх сурвалж» мөрийг нууна. Тайлангийн блокоос `AgentReport.tsx` PDF / Word / Excel / CSV файл үүсгэнэ.
7. **Telegram бот** — `tools/telegram-bot.mjs`: урт хугацааны polling → эрх шалгах → чат бүрийн дараалал → ижил `ask` → `telegram-format.mjs`-ээр HTML болгож хэсэглэн илгээх. Хүснэгт `<pre>`, график зөвхөн тэмдэглэл, тайлан зөвхөн заавар, төлөвлөгөөний блок хасагдана.
8. **Арын горим `claude-code`** — `claudeCode.mjs`: `claude -p`-г хэрэгсэлгүй, тохиргооны эхгүй, сешн хадгалахгүйгээр асааж, хэрэгслийн дуудлагыг текстийн протоколоор (`<tool_call>` + санамсаргүй тэмдэгт) задална. Дараалал, хариуны кэш, орчны хувьсагчийн цагаан жагсаалттай.

## Томьёо ба дүрэм

**Хэрэгслийн хязгаар (`tools.ts`)**
- Мөрийн жагсаалт: анхдагч 10, дээд 40. Бүлэг: дээд 100. Тоймын эх сурвалж: дээд 110. Нэг мөрийн текст: 400 тэмдэгт.
- `whereError`: `;`, `--`, `/*`, тэнцвэргүй хаалт / хашилтыг татгалзана. `andWhere`: суурь шүүлт AND (загварын шүүлт).
- Мета кэш 5 минут. Талбарын нэр таарахгүй бол ойролцоо нэрсийг санал болгоно (`realField`, `nearFields`).

**Хувийн талбар** — хаяг нь `/gazar_choloololt/` агуулбал `PRIVATE_FIELD` хэв: `describe_feature` нуух; `query_feature` гаралт, бүлэглэлт, статистик, эрэмбэ, шүүлтэд орвол татгалзах; `*` → хувийн бус талбарын жагсаалт.

**ХАБЭА-ийн хүрээ (`habeaScope.ts`)**
- Хүрээ `null` → шүүлтгүй. Хоосон массив эсвэл хөтөч дээр хэрэглэгч тодорхойгүй → татгалзана. Багцын жагсаалт → `objectid IN (...)`.
- Өдрийн нэгдсэн тайлан (`ds:habea`) мөрөөр багцад хуваагддаггүй тул багцаар хязгаарлагдсан хэрэглэгчид татгалзана.
- «Осол, зөрчил»: төрөл, багц, огноо гурвуулаа хоосон мөрийг суурь шүүлтээр хасна (`HABEA_INC_BASE_WHERE`).
- Node (бот, `live-ask`) дээр хүрээ `null`: ботын хил нь зөвхөн харагдацын хүрээ.

**Санхүүгийн нийт дүн (`screenCompute.ts`)** — дэлгэцийн функцийг дахин ашиглана: олгосон хувь = гэрээлсэн багцын олголт ÷ «Төсөл төлөвлөгөө биелэлт»-ийн «Гэрээлсэн дүн». Гэрээлсэн дүнг `loadProjectMoney` + `withProjectContract`-оор дарна.

**Багцын төлөвлөгөө (`pkgPlanOf`)** — зөрүү = төлөвлөсөн − гүйцэтгэл; түвшин = `lagLevel`. Биет гүйцэтгэл ба хуваарийн төлөвлөгөө тусдаа талбар; хамрах хүрээ 95%-иас бага бол хуваарийн зөрүү хоосон.

**График (`chart.ts`)** — 6 төрөл, 12 хүртэл цэг; хэмжигч төрөл 0–100-аас гадуур бол татгалзана.

**Түүх (`AgentChat.tsx`)** — 30 мессеж эсвэл 1.5 МБ хэтэрвэл 15 мессеж / 750 КБ болгон танана.

**Реле (`rateLimit.mjs`, `server.mjs`)**
- Минутын хязгаар: хэрэглэгч, IP, нэвтрэлтийн алдаа тус бүрд тусдаа; зэрэг хүсэлт хэрэглэгчид 2, ботод 6.
- Өдрийн токены төсөв: хүсэлтийн өмнө (биеийн байт ÷ 2 + хариуны дээд хэмжээ) нөөцөлж, хариуны дараа бодит хэрэглээгээр тааруулна; кэшээс уншсан токен аравны нэгээр тооцогдоно.
- Хүсэлтийн бие 2 МБ хүртэл; хэрэгсэл 32, мессеж 400 хүртэл; серверийн талын хэрэгсэл хориотой.
- Worker: KV байхгүй бол төсөв хагасална; `/health` үргэлж 200.

**Нийтийн чат (`publicChat.mjs`)** — зөвшөөрөгдсөн гарал (Origin), цаг ба өдрийн хязгаар, тогтмол дүрэм, хэрэглэгчээс ирэх `context` 60000 тэмдэгт хүртэл, зэрэг 2 хүсэлт.

**Telegram бот**
- Команд: `/start`, `/help`, `/new`; админд `/users`, `/revoke <ID>`. Товч: зөвшөөрөх (бүх харагдац, санхүүгээс бусад), төлөвлөлтийн харагдац, татгалзах.
- Олгох хүрээ = хүссэн багц ∩ админы өөрийн хүрээ (`grantWithin`); цуцлах эрх `canRevoke`.
- Зөвхөн хувийн чат. Минутад 10, өдөрт 150 асуулт (админ өдрийн хязгааргүй); зэрэг 4; чат бүрд дараалал 3; түүх 20.
- Хандалтын хүсэлт: нэг ID цагт 1, нийт цагт 20, хүлээгдэж буй хүсэлт 14 хоног.
- ArcGIS токен: `generateToken` (`client=requestip`), татгалзвал 10 минут, сүлжээний алдаанд 30 секунд хүлээнэ.

**`node tools/test-all.mjs`**
- `src`, `docs`, `tools`-оос бүх `*.check.mjs`-ийг олно. Амьд өгөгдөл шаарддаг 7 файлыг `--live`-гүй бол алгасна (`filters`, `blockProgress`, `monitor`, `analysis/transport`, `agent/agent`, `agent/drift`, `butetsInfra`).
- Ачаалагч: `--experimental-transform-types --import ./tools/ts-alias.mjs --import ./tools/test-users.mjs`. Зэрэг 4 ажил, файл бүрд 180 секунд. Хоосон гаралттай уналтыг нэг удаа давтана.
- Enterprise хүрэгдэхийг нэг удаа шалгаж үр дүнг хүүхэд процессуудад орчны хувьсагчаар дамжуулна. `--require-live` бол амьд шалгуур алгасагдвал унана.
- `tsc`, lint, `i18n:check`-ийг ажиллуулдаггүй — тэдгээр нь тусдаа команд.

**Орчуулга**
- Түлхүүр нь монгол эх текст өөрөө; монгол толь байхгүй. Толинд байхгүй бол эх текст буцна.
- Англи толь (`en.ts` + `enData.ts`) хэл солиход л хойшлуулан ачаалагдана. Хэл солиход хуудас дахин ачаалагдахгүй, дэд мод `generation` түлхүүрээр дахин зурагдана.
- `npm run i18n:check` = `node tools/i18n-extract.mjs`: AST-аар `tr('…')` дуудалтыг цуглуулж, толинд дутуу эсвэл илүүдэл (кодод хэрэглэгдээгүй) түлхүүр байвал гарцын код 1. Динамик `tr(x)`-ийн утгыг `i18n-keep.txt`-д мөрөөр, шалгасан цэгийг `@dyn <файл>  tr(<илэрхийлэл>)` мөрөөр бүртгэнэ. Динамик цэгийн тоо гарцын кодод нөлөөлөхгүй.

**Байршуулалт (`.github/workflows`)**
- `deploy.yml` (`main` руу push): `npm ci` → typecheck → lint → `i18n:check` → `npm test` → `next build` → `out/version.json` → `outVerify` → Pages. Аль нэг шалгалт унавал сайт хөндөгдөхгүй. Pages-д бичих эрх зөвхөн `deploy` ажилд.
- `test.yml` (бусад салбар, гаднын PR): ижил шалгалт + build, юу ч бичих эрхгүй.
- Action бүр commit SHA-аар бэхлэгдсэн. Runner Enterprise-д хүрдэггүй тул амьд шалгуур алгасагдана; `ARCGIS_ADMIN_TOKEN` workflow-д байхгүй.

## Бичих зам ба эрх

- **Туслах** — ArcGIS-д бичих зам байхгүй. Харагдацын хүрээ (`AgentScope`) нь хөтөч талын хязгаар; жинхэнэ хил нь ArcGIS-ийн хуваалцалт (хэрэглэгчийн өөрийн токен).
- **Бот** — нэг үйлчилгээний дансаар уншдаг тул хил нь зөвхөн кодын харагдацын хүрээ. Санхүүгийн харагдацыг (`pkgFin`, `finance`) товчоор олгодоггүй; зөвхөн `TELEGRAM_ALLOWED`-д ил бичсэн админд боломжтой.
- **Реле (хэрэглэгч)** — `ARCGIS_ORG_ID` тохируулаагүй бол 503 (хаалттай унана). Токеныг `community/self`-ээр шалгаж, байгууллагын дугаар тулгаж, эрхийн хүснэгтэд (`SYS_Selbe_Permissions/FeatureServer/230`) итгэмжлэгдсэн мөр байгаа эсэхийг үзнэ. `AGENT_CAP_REQUIRED` асаалттай бол `aiAgent` эрх шаардана. Баталгаажсан токен 5 минут кэшлэгдэнэ.
- **Реле (бот)** — `BOT_SECRET`-ийг хугацаа тогтмол харьцуулалтаар шалгана. `PROMPT_HMAC` заавал биш: толгой ирсэн үед л шалгана.
- **Нууцын урсгал**
  - Загварын түлхүүр, `BOT_SECRET`: зөвхөн релений орчинд (`agent-proxy/.env.local`, Worker-ийн secret). `wrangler.toml`-д нууц байхгүй.
  - Ботын токен, ArcGIS-ийн данс: `deploy/telegram-bot/.env` (gitignore-д). Логт гардаггүй, POST биеэр л явна.
  - `ARCGIS_ADMIN_TOKEN`: зөвхөн `.env.development.local` эсвэл орчноос; шалгуурын үед POST биед залгагдана, GET нь POST болно.
  - Туннелийн токен: `install.ps1` `.env.local`-оос уншиж, Task-ийн аргументад бичдэггүй.
- **Шалгуурын бичилтийн хаалт** — `ts-alias.mjs` → `liveFetch.mjs` `installWriteGuard`: ArcGIS-ийн бичих endpoint бүрийг 403-аар хааж, аппын хүснэгтүүдийг (230, 183, 191, 192, 193) 499-өөр стуб болгоно. `data-audit.mjs` бичих оролдлогыг тоолж, 0-ээс их бол унана.
- **CLAUDE.md 23, 24-р дүрмийн шалгалт** — хянагдаж буй файл ба түүхээс түлхүүр, токены хэв хайхад олдоогүй. Үндсэн `.env` нэг удаа commit-д орсон боловч зөвхөн `NEXT_PUBLIC_*` хаяг, дугаартай. `NEXT_PUBLIC_AGENT_PROMPT_HMAC` ажиллах кодоос хасагдсан, workflow-д үлдсэн (доорх 12).

## Тест

| Шалгуур | Батлах зүйл |
|---|---|
| src/lib/agent/where.check.mjs | `where`-ийн аюултай тэмдэгт, шүүлт нэгтгэх, юникод угтвар |
| src/lib/agent/privateFields.check.mjs | «Газар чөлөөлөлт»-ийн хувийн талбар бүх замаар хаалттай |
| src/lib/agent/habeaScope.check.mjs | Хүрээ хоосон → татгалзах; багцаар → `objectid IN`; Node → хязгааргүй |
| src/lib/agent/links.check.mjs | Холбоосын id бүртгэлтэй, системийн зааврын хэмжээ хязгаараас бага |
| src/lib/agent/screenCompute.check.mjs | Санхүүгийн нийт дүн, багцын төлөвлөгөөний томьёо (бэлдэц өгөгдлөөр) |
| src/lib/agent/report.check.mjs, plan.check.mjs | Блокийн задлалт, файл үүсгэгч |
| src/lib/agent/relayHost.check.mjs | Итгэмжлэгдээгүй хост руу токен явахгүй |
| src/lib/agent/botImport.check.mjs, zoneLocale.check.mjs | Ботын цөм импортлогдох, бүсийн нэр |
| src/lib/agent/agent.check.mjs (амьд) | Хэрэгсэл бүр ба бүтэн гогцоо |
| src/lib/agent/drift.check.mjs (амьд) | Эх сурвалж хүрэгдэх, талбар байгаа (уналт); бүртгэлгүй давхарга (сануулга); 403 / 499 → алгасах |
| tools/agentRateLimit.check.mjs, agentWorker.check.mjs, publicChat.check.mjs | Релений хязгаар, төсөв, Worker, нийтийн чат |
| tools/telegram-*.check.mjs | Ботын токен, формат, хэрэглэгчийн файл, харагдацын багц |
| tools/envParity.check.mjs | Орчны хувьсагчийн жагсаалт таван газарт ижил |
| tools/tokenInUrl.check.mjs, writeEndpoints.check.mjs, devToken.check.mjs, syncAll.check.mjs | Токены дамжуулалт, бичилтийн хаалт |
| tools/dataAudit.check.mjs, testRun.check.mjs, cssModulePurity.check.mjs, outVerify.check.mjs | Аудит, ажиллуулагч, CSS, `out/` |
| src/lib/i18nLazy.check.mjs | Модулийн түвшинд `tr` дуудаагүй |
| src/components/smoke.ui.check.mjs | Харагдац бүр анхны төлөвт унахгүй зурагдах, заавал байх шошго |

## Олдсон асуудал

1. `src/lib/agent/datasets.ts:78` — системийн зааврын текст «`FIN_PKG_ALIAS`: «Багц 8» → зургийн «Багц 8.2»» гэж буруу; `src/lib/pkgAlias.ts:24-28`-д хөрвүүлэх дүрэм хоосон болсон тул «хөрвүүлэлтгүй, нэр ижил» гэж байх ёстой — итгэл: баттай.
2. `tools/telegram-bot.mjs:397-407` — зөвшөөрөх товч одоо байгаа хэрэглэгчийн бичлэгийг шалгалгүй дарж бичдэг нь буруу (хязгаартай админ хуучин товчоор өргөн эрхтэй хэрэглэгчийг нарийсгана); `canRevoke`-тэй ижил дүрмээр шалгадаг байх ёстой — итгэл: баттай.
3. `tools/telegram-bot.mjs:351-353` — админд очих мэдэгдэл үргэлж «БҮХ өгөгдөлд (санхүүгээс бусад)» гэдэг нь буруу; олгогдох хүрээ админы өөрийн хүрээгээр хязгаарлагддагийг хэлэх ёстой — итгэл: баттай.
4. `agent-proxy/server.mjs:515-519` — нийтийн чатын `api` арын горимд `K.effort` дамждаггүй нь буруу (зөвхөн 513-р мөрийн `claude-code` горимд хүчинтэй); хоёр горимд ижил дамжих ёстой — итгэл: баттай.
5. `agent-proxy/wrangler.toml:55` — тайлбар «Бот (`BOT_SECRET`) чөлөөт» буруу; `worker.mjs:377-378`, `server.mjs:431`-д бот `x-bot-user`-ээр төсөвлөгддөг тул тайлбар түүнтэй таарах ёстой — итгэл: баттай.
6. `deploy/telegram-bot/README.md:27` — «Node 24+» буруу; `Dockerfile`, `selbe-bot.service`, `package.json`-ийн `engines` (22.9-ээс 23 хүртэл)-тэй ижил Node 22 байх ёстой — итгэл: баттай.
7. `src/lib/agent/tools.ts:538-541` — `compute`-ийн `land` төрөлд «Гүйцэтгэлийг тооцоолж байна…» гардаг нь буруу; газар чөлөөлөлтийн өөрийн явцын мөр байх ёстой — итгэл: баттай.
8. `src/lib/agent/datasets.ts:324` — мэдрэгчийн анхааруулгад гүний утга тоогоор хатуу бичигдсэн нь буруу; ижил файлын `WASTE_BIN_DEPTH_MM` тогтмолоос авах ёстой — итгэл: баттай.
9. `src/lib/agent/agent.check.mjs` (4c хэсэг) — амьд өгөгдлийн тогтмол тоог (блокийн тоо, багцын тоо) яг тэнцүүгээр шалгадаг нь буруу; бүтэц, төрлийг шалгадаг байх ёстой (CLAUDE.md 15-р дүрэм) — итгэл: баттай.
10. `agent-proxy/server.mjs:467` — админ чатын нууц (`PUBLIC_ADMIN_SECRET`) заавал биш, тохируулаагүй бол зөвхөн Origin толгойгоор хамгаалагдана; хөтөч биш дуудагч Origin-ийг хуурамчаар өгч чадах тул нууц заавал байх ёстой — итгэл: магадгүй (тохиргооноос хамаарна).
11. `agent-proxy/worker.mjs:325` — `/public-chat`, `/public-admin` зам байхгүй (404); нийтийн чат зөвхөн `server.mjs` хост дээр ажиллана. Хоёр релед ижил байх ёстой эсэх нь зориудын шийдвэр байж болно — итгэл: магадгүй.
12. `.github/workflows/deploy.yml:55`, `.github/workflows/test.yml:46` — `NEXT_PUBLIC_AGENT_PROMPT_HMAC` дамжсаар байгаа нь буруу; ажиллах код үүнийг уншихаа больсон (`envParity.check.mjs`-д «хасагдахаар хүлээгдэж буй» гэж бүртгэлтэй) тул хоёр workflow-оос хасагдах ёстой — итгэл: баттай.
13. `src/lib/agent/datasets.ts:239,261` — `ds:ipc`, `ds:cashflow2` зөвхөн `pkgFin` харагдацаар нээгддэг; «Төлбөрийн акт (IPC)» эсвэл санхүүгийн бүртгэлийн харагдацтай боловч `pkgFin`-гүй хэрэглэгч туслахаар асууж чадахгүй — итгэл: магадгүй.
14. `src/lib/agent/compute.ts:57-81`, `src/lib/agent/screenCompute.ts:197-212` — `building_progress` ба `pkg_plan` нь санхүүгийн хүрээг шаардалгүйгээр санхүүгийн өгөгдлөөс үүссэн утга (хувь) буцаана; санхүүгийн хүрээг шаардах эсвэл тэр хэсгийг хасах ёстой — итгэл: магадгүй.
15. `src/lib/agent/links.ts:65-107` — түлхүүр ба «үнэн эх»-ийн мөрүүд хүрээнээс үл хамааран зааварт ордог тул санхүүгийн хүрээгүй хэрэглэгчийн зааварт `ds:cashflow2`, `ds:ipc` нэр гарна (өгөгдөл биш, бүтэц); хүрээгээр шүүгдэх ёстой — итгэл: магадгүй.
16. `src/components/smoke.ui.check.mjs` (`AgentChat`-ийн алгасах шалтгаан) — «WebSocket / EventSource реле шаарддаг» гэсэн нь буруу; туслах `fetch`-ээр ажилладаг — итгэл: баттай (тайлбарын алдаа).
17. `tools/test-users.mjs:9-19`, `agent-proxy/server.mjs:167`, `agent-proxy/worker.mjs:109` — жинхэнэ порталын хэрэглэгчийн нэр репод хатуу бичигдсэн (нууц биш); тохиргооноос авдаг байх ёстой эсэхийг шийдэх — итгэл: магадгүй.

## Засварын түүх

- 2026-12-07 — tools/audit/cross.mjs (`negtgel190`) — «Багцын явц» (`Guitsetgel_talbe` / 190)-ын хувь, обьёмыг системийн томьёогоор (`snapshotNegtgelFrom` → блокийн төсвөөр жигнэнэ) тулгадаг болсон; урьд блокийн тоогоор өөрөө бодож «Багц-1», «Багц-2», «Багц-4.2»-т худал зөрүү гаргадаг байв.
