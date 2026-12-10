# Цөм — бүрхүүл, нэвтрэлт, өгөгдөлд хандах давхарга

## Зорилго

- Порталын гадна хүрээ: нүүр хуудас, зүүн цэс, толгой, харагдац (view) солих, хаягийн мөрийн төлөв.
- ArcGIS Enterprise-ийн нэвтрэлт (OAuth PKCE), токены амьдралын мөчлөг, эрхийн үечилсэн шалгалт.
- Бүх модулийн дундын өгөгдлийн давхарга: REST хүсэлт, кэш, хүчингүй болгох автобус, бичих туслах ба хамгаалалт, серверийн цаг.
- ArcGIS-ийн үйлчилгээ, давхарга, хүснэгтийн нэрийн нэг эх сурвалж (`src/lib/services/*`, `src/lib/dataCatalog.ts`).

Уншилтын гүн: доорх хүснэгтэд «бүтэн» гэснийг эхнээс дуустал уншсан; «тойм» гэснийг экспорт, гол хэсгээр нь уншсан (дүгнэлт хийхэд дутуу байж болно).

## Файлууд

| Файл | Мөр | Үүрэг |
|---|---|---|
| src/app/layout.tsx | 109 | Үндсэн HTML, бүх модулийн CSS-ийг урьдчилан импортлох, сэдвийн анхны скрипт, `ErrorBoundary` → `LocaleProvider` → `ThemeProvider` (бүтэн) |
| src/app/page.tsx | 48 | `AuthProvider` → `LocaleRemount` → `Root` (зөвхөн клиент талд, хэлний толийг зэрэг татна) (бүтэн) |
| src/app/globals.css | 631 | Өнгө, фонт, хэмжээний токен (гүйлгэсэн) |
| src/app/shell.module.css | 564 | Порталын хүрээний загвар (гүйлгэсэн) |
| src/components/Root.tsx | 422 | Нүүр ↔ портал шийдэх, эрхээр харагдац хайчлах, нэвтрэлтийн дараах орох цэг (бүтэн) |
| src/components/Portal.tsx | 1458 | Порталын бүрхүүл: харагдац солих, хаягийн төлөв, гарах хамгаалалт, шинэчлэх, цэсний тэмдэг, газрын зураг + самбар (бүтэн) |
| src/components/AuthGate.tsx | 607 | Нэвтрэлтийн контекст, эрхийн үечилсэн шалгалт, гарах, мэдэгдлийн цонхнууд (бүтэн) |
| src/components/viewRegistry.tsx | 192 | Харагдацын түлхүүр → модулийн ачаалагч ба зурах функц (бүтэн) |
| src/components/navBadges.ts | 307 | Цэсний тоон тэмдгийн эх сурвалжууд, нийлүүлэлт (бүтэн) |
| src/components/ViewRail.tsx | 349 | Зүүн цэс, бүлэг, тэмдэг, «Гарах» (бүтэн) |
| src/components/Home.tsx | 337 | Нүүр хуудас: сэдвийн цэс, удирдлагын самбар, хязгаарлагдмал хэрэглэгчийн картууд (бүтэн) |
| src/components/Landing.tsx | 66 | Нэвтрээгүй үеийн нээлтийн хуудас (бүтэн) |
| src/components/ErrorBoundary.tsx | 227 | Алдааны хашлага (бүтэн апп / харагдац / хөвөгч / жижиг), chunk-ийн алдаа таних (бүтэн) |
| src/components/ConfirmHost.tsx | 136 | `askConfirm` асуултын цонх ба «Буцаах» мэдэгдэл (бүтэн) |
| src/components/LocaleToggle.tsx | 77 | Хэл солих товч, `hasUnsavedWork` (хиймэл `beforeunload`) (бүтэн) |
| src/components/DocViewer.tsx | 129 | «Баримт бичгийн сан» цонх (бүтэн) |
| src/components/DocLibSide.tsx | 270 | Баримтын бүлэг, PDF оруулах / зөөх / устгах (бүтэн) |
| src/components/EntSignIn.tsx | 54 | Enterprise-д нэр, нууц үгээр нэвтрэх маягт (бүтэн) |
| src/components/EntDocs.tsx | 61 | Enterprise PDF-ийг токентой татаж харуулах (бүтэн) |
| src/components/ReportButton.tsx | 67 | Толгойн «Тайлан» товч (Word татах) (бүтэн) |
| src/components/DocumentTitle.tsx | 25 | Табын гарчгийг хэлээр солих (бүтэн) |
| src/components/SkipLink.tsx | 35 | Гараар удирдах алгасах холбоос (бүтэн) |
| src/components/Icon.tsx | 68 | Дүрсний нэр → lucide дүрс (бүтэн) |
| src/components/HelpPanel.tsx | 312 | Тусламжийн цонх, анхны зөвлөмж (`selbe-help-tip-seen`) (тойм) |
| src/components/ui.tsx | 2434 | Дундын дэлгэцийн хэсгүүд (Section, Stat, Bars, Donut, Series, Trend, Data…), `friendlyError`, `userError` (тойм; алдааны хэсэг 2355–2434 бүтэн) |
| src/components/MultiSelect.tsx | 172 | Олон сонголтын жагсаалт (тойм) |
| src/components/DateRangePill.tsx | 132 | Огнооны мужийн сонгогч (тойм) |
| src/components/ResizableColumns.tsx | 267 | Чирэгддэг гурван багана, өргөнийг `selbe.cols.<id>`-д хадгална (тойм) |
| src/components/ResizableTable.tsx | 294 | Хүснэгтийн баганы өргөн, `selbe.tblw.<түлхүүр>` (тойм) |
| src/components/SplitGrip.tsx | 247 | Хажуугийн самбарын өргөн, `selbe.side.<түлхүүр>` (тойм) |
| src/components/Switch.tsx | 112 | Switch, Toggle, Segmented (тойм) |
| src/lib/services.ts | 21 | `services/*`-ийн нэгдсэн экспорт (бүтэн) |
| src/lib/services/env.ts | 150 | Орчны хувьсагч, үйлчилгээний суурь хаяг, `AUTH`, `HOME` (бүтэн) |
| src/lib/services/layerDef.ts | 174 | `LayerDef` төрөл, `TOPICS`, `OID`, `ZONE_FIELD` (бүтэн) |
| src/lib/services/layers.ts | 1154 | `LAYERS`, `LAYER_BY_ID`, `layerUrl`, бүсийн дүрэм (`zoneCanon`, `zoneWhere`) (бүтэн) |
| src/lib/services/fields.ts | 930 | Хүснэгтийн тогтмол, талбарын зураглал, багцын нэрийн стандарт (бүтэн) |
| src/lib/services/pkg.ts | 331 | Багц ажил ба дэд бүтцийн давхаргын хүснэгт (`PKG_TABLE`, `INFRA_TABLE`) (бүтэн) |
| src/lib/services/views.ts | 518 | `ViewKey`, `VIEWS`, `HOME_SECTIONS`, `NAV_GROUPS` (бүтэн) |
| src/lib/services/roles.ts | 142 | Үүрэг, `ROLE_ACCESS`, супер админы fail-closed дүрэм (бүтэн) |
| src/lib/services/groups.ts | 456 | Каталогийн бүлэг, давхаргын жагсаалтууд (бүтэн) |
| src/lib/services/scene.ts | 597 | 3D меш, ортофото, ХАБЭА-гийн үйлчилгээний зураглал, BIM (бүтэн) |
| src/lib/services/palette.ts, draw.ts | 79, 37 | Өнгө, зурах дараалал (бүтэн) |
| src/lib/dataCatalog.ts | 966 | «Өгөгдлийн каталог»-ийн бичлэгүүд (эх сурвалж → гинж → засагч) (бүтэн) |
| src/lib/authToken.ts | 314 | Токен авах, сэргээх, сешн дууссаныг тодорхойлох, dev токен (бүтэн) |
| src/lib/query.ts | 670 | REST хүсэлтийн цөм, давталт, зэрэгцээний хязгаар, асуулгын туслахууд (бүтэн) |
| src/lib/live.ts | 488 | `cached()` ба дундын ачаалагчид (`loadBudget`, `loadHeadline`…) (бүтэн) |
| src/lib/dataBus.ts | 163 | Кэш хүчингүй болгох автобус (бүтэн) |
| src/lib/metaCache.ts | 177 | Давхаргын мета мэдээллийн кэш (бүтэн) |
| src/lib/sheetCache.ts | 263 | Бөглөх хуудасны мөрийн IndexedDB кэш (бүтэн) |
| src/lib/lazyCache.ts | 30 | Жижиг кэшийн туслах (бүтэн) |
| src/lib/tableWrite.ts | 116 | `applyAll` — хүснэгт рүү бичих нэг цэг (бүтэн) |
| src/lib/writeGuard.ts, who.ts | 41, 45 | Бичих эрхийн шалгалт, одоогийн хэрэглэгч (бүтэн) |
| src/lib/tabLock.ts, lostWrite.ts | 15, 22 | Таб хоорондын түгжээ, «хариу алдагдсан бичилт» таних (бүтэн) |
| src/lib/serverClock.ts | 127 | Серверийн цагийн зөрүү хэмжих (бүтэн) |
| src/lib/signOutCleanup.ts | 38 | Хуудас бодитоор гарах үед л цэвэрлэх (бүтэн) |
| src/lib/auditLog.ts, editTrack.ts | 87, 46 | Өөрчлөлтийн түүх бичих, импортын огнооны тэмдэг засах (бүтэн) |
| src/lib/entInterceptor.ts, entDocs.ts, docLib.ts, docs.ts | — | JS API-ийн хүсэлтийн завсрын давхарга, Enterprise баримт, баримтын сангийн бүлэг (бүтэн) |
| src/lib/urlState.ts, useAsync.ts, navGuard.ts, confirm.ts, buildCheck.ts, buildInfo.ts, homeBoard.ts | — | Хаягийн төлөв, async hook, хадгалаагүй ажлын туг, асуулт, хувилбарын шалгалт, нүүрийн самбарын эрх (бүтэн) |
| src/lib/i18n.tsx, i18nCore.ts, localeKey.ts, theme.tsx, themeKey.ts, format.ts, filter.tsx, agg.ts, codedDomain.ts, csvFile.ts, dateInput.ts, idUnique.ts, useFocusTrap.ts, useSyncRef.ts, portalPresence.ts, silenceOrthoLogs.ts, workflowSources.ts, reportSource.ts | — | Хэл, сэдэв, тоо/огнооны хэлбэр, шүүлт, жижиг туслахууд (бүтэн) |
| src/lib/arcgisFake.mjs | 327 | Тестийн хуурамч ArcGIS (REST `query` / `applyEdits` / мета, SDK `FeatureLayer`, `IdentityManager`) (тойм) |
| next.config.mjs, tsconfig.json, eslint.config.mjs, package.json, .env.example, README.md | — | Статик экспорт, `@/*` → `src/*`, lint, скриптүүд, орчны хувьсагчийн нэрс (бүтэн; нууц утга тэмдэглээгүй) |
| Тестүүд (`*.check.mjs`) | — | «Тест» хэсгийг үз (толгойн тайлбар ба гол шалгалтаар уншсан) |

## Өгөгдлийн эх сурвалж

Бүх хаяг `NEXT_PUBLIC_ENT_DATA` (`ENT_HOSTED` = Enterprise-ийн `…/rest/services/Hosted`) дээр суурилна: `svc(нэр)` = `ENT_HOSTED/<нэр>/FeatureServer` (`src/lib/services/env.ts`). Цөм өөрөө ихэнхийг зөвхөн уншина; бичилт модулиуд дээр (тэдгээрийн тэмдэглэлд). «Унших / бичих» баганад порталын хэмжээнд мэдэгдэж буйг бичив.

### Үйлчилгээ (service)

| ArcGIS-ийн жинхэнэ нэр (service / layer / table) | Порталын дэлгэцийн нэр | Кодын тогтмол | Унших / бичих |
|---|---|---|---|
| Bagts_ajluud (FeatureServer) | Барилгын блок, багц ажил, инженерийн дэд бүтцийн давхаргууд | `BAGTS_AJLUUD`, `INFRA_SVC` | унших; блокийн огноо бичнэ |
| selbe_ET | «Ерөнхий төлөвлөгөө»-ний давхаргууд | `SELBE_ET` | унших |
| HET_design_20261208_view_public | «Хэсэгчилсэн ерөнхий төлөвлөгөө» (шинэчлэгдсэн давхаргууд; 2026-12-08-аас, өмнө нь `HET`) | `HET` | унших |
| Guitsetgel_talbe | Гүйцэтгэл, санхүү, хуваарь, хяналтын хүснэгтүүд | `GUITS` | унших / бичих |
| Gazar_choloololt | «Газар чөлөөлөлт» | `GAZAR_CH` | унших / бичих |
| HAB_kran | «ХАБЭА» — цамхагт кран | `HAB_KRAN` | унших |
| Irgeded_ogoh_ur_ogooj | «Иргэдэд хүрэх үр өгөөж» | `IRGED` | унших |
| SYS_Selbe_Permissions | «Хэрэглэгчийн эрх тохируулах» | `SYS_PERMS` | унших / бичих |
| IoT_example | «Эрсдэлийн загвар» | `IOT_EX` | унших |
| IoT_sensor | «Мэдрэгчийн хяналт» | `IOT_SVC` | унших |
| selbe_public_sanhuu_guitsetgel_hunhuch_gazar_niiigem_eh_uusver | Нийтийн вэбийн хүснэгтүүд (зөвхөн тоо) | `SELBE_PUBLIC` | бичих (автомат синк) |
| material_noots | Материалын нөөц | `NOOTS_SVC` (src/lib/materialNoots.ts) | өөр хэсэг |
| service_4c573791e818494da5736086a2535713 | «Материал баталгаажуулалт» (Survey123) | `CHANAR_MA_SVC` | унших / бичих |
| service_c57fb2dce015439786246f68534ab82d | «Материалын үзлэг шалгалт» (Survey123) | `CHANAR_MIR_SVC` | унших / бичих |
| (орчны хувьсагч `NEXT_PUBLIC_HABEA_LABOR_SVC`) | «ХАБЭА» — ажиллах хүч | `HABEA_SVC.labor` | унших |
| (орчны хувьсагч `NEXT_PUBLIC_HABEA_INCIDENT_SVC`; кодод service_d3a71860374b45bdbfbe5a1650364f0d руу сольдог) | «ХАБЭА» — «Осол, зөрчил» | `HABEA_SVC.incident` | унших |
| (орчны хувьсагч) үзлэгийн 2 маягт | «ХАБЭА» — үзлэг | `HABEA_SVC.uzlegV11`, `HABEA_SVC.uzlegG` | унших |
| service_8214d076994b4ca89262260133d4b411_form | «ХАБЭА» — үзлэг (монгол маягт) | `HABEA_SVC.uzlegGMn` | унших |
| service_b56e0aa028f0441bb49ed6c40e381012 | «ХАБЭА» — захиалагчийн үзлэг | `HABEA_SVC.uzlegZahialagch` | унших |
| service_985b2ec629f5480a8d0e071ef51211b8 | «ХАБЭА» — байгаль орчны үзлэг | `HABEA_SVC.uzEnv` | унших |
| service_50331e94f21e4ebca3ed9971bc6d3a42 | «ХАБЭА» — хүйтний үзлэг | `HABEA_SVC.uzCold` | унших |
| service_53db3f2e7b034167a25851ca62402d44 | «ХАБЭА» — галын үзлэг | `HABEA_SVC.uzFire` | унших |
| service_00dfa6d8bb0f4920bb13364411bb068e | «ХАБЭА» — аюулын үзлэг (давхарга 0; олдворын хүснэгт 1) | `HABEA_SVC.uzHazard`, `HABEA.hazardFindingsUrl` | унших |
| service_4d63bab70b8849abb20eb2b8917b948f | «ХАБЭА» — автокраны үзлэг | `HABEA_SVC.uzAutocrane` | унших |
| service_72a6df0a2e214c10bab574893cf5ca22 | «ХАБЭА» — бетон шахуургын үзлэг | `HABEA_SVC.uzPump` | унших |
| service_0cf2eaedd0374eca8cca2f59cb22b95e | «ХАБЭА» — гондолын үзлэг | `HABEA_SVC.uzGondola` | унших |
| service_c802687a7d1e4cc781a79cfcaf9d7812 | «ХАБЭА» — цамхагт краны үзлэг | `HABEA_SVC.uzTower` | унших |
| HSE_Action / 2 | «Үл нийцлийн арилгалт (Action)» | `HABEA.action`, давхарга `habea:action` | унших / бичих |
| Сэлбэ_ХАБ1015 / 40, 42, 37, 33, 43 | «Талбайн зааварчилгаа», «Сануулах хуудас», «Хариуцлага тооцох», «Сайжруулалт», хог хаягдал | `HABEA.registers`, `HABEA.waste` | унших |
| Ortho_nisleg_1_1_tif, Ortho_nisleg_1_2_tif, Ortho_nisleg_2 (MapServer) | Ортофото суурь | `ORTHO_FLIGHTS`, `IMAGERY` | унших |
| Mesh_nisleg_1_1, Mesh_nisleg_1_2, Mesh_nisleg_2 (SceneServer) | 3D меш | `SCENE`, `MESH_VERSIONS` | унших |
| Mesh_before_1_1, 1_2, 1_3 (SceneServer); selberoad_TILE_1 (VectorTileServer) | «Иргэдэд хүрэх үр өгөөж» — өмнөх байдал | `IRGED_SCENE`, `IRGED_ROAD` | унших |
| «Багц_…_FID…» (BuildingSceneLayer, SceneServer) | BIM горим | `BIM` | унших |
| Esri WorldElevation3D (нийтийн) | 3D өндөршил | `ELEVATION_URL` | унших |

### Guitsetgel_talbe-ийн хүснэгтүүд

| ArcGIS-ийн жинхэнэ нэр (service / layer / table) | Порталын дэлгэцийн нэр | Кодын тогтмол | Унших / бичих |
|---|---|---|---|
| Guitsetgel_talbe / 182 | «Төсөл төлөвлөгөө биелэлт» (албан ёсны нийт төсвийн эх) | `CASHFLOW_NEW` | унших / бичих |
| Guitsetgel_talbe / 185 | «Төлбөрийн акт (IPC)» | `HO_IPC` | унших / бичих |
| Guitsetgel_talbe / 238 («ipc») | «Төлбөрийн акт (IPC)» — IPC баримт | `IPC_DOC` | унших / бичих |
| Guitsetgel_talbe / 234 | «Зургийн бүртгэл» («ТЭЗҮ · Ажлын зураг төсөл») | `ZURAG_BURTGEL` | унших / бичих |
| Guitsetgel_talbe / 187 | «Төслийн нийт гүйцэтгэл» — төслийн нэгтгэл | `TUSUL_NEGTGEL` | унших / бичих (`sys_*` талбар) |
| Guitsetgel_talbe / 190 | «Багцын явц» — багцын гүйцэтгэлийн нэгтгэл | `BAGTS_NEGTGEL` | унших |
| Guitsetgel_talbe / 181 | «Зөвшөөрлийн явц» | `URL` (src/lib/zovshoorol.ts) | унших / бичих |
| Guitsetgel_talbe / 183 | «Гүйцэтгэлийн хяналт» | `HYANALT` (src/lib/hyanalt.ts) | унших / бичих |
| Guitsetgel_talbe / 186 | «Хуваарь төлөвлөх» — сарын обьём | `HUVAARI_OBYEM` | унших / бичих |
| Guitsetgel_talbe / 189 | «Нэмэлт ажил батлах» | src/lib/ajilBatlah.ts | унших / бичих |
| Guitsetgel_talbe / 191 | «Гүйцэтгэл бөглөх» — ноорог, илгээлт | src/lib/draftRemote.ts | унших / бичих |
| Guitsetgel_talbe / 192 | «Хуваарь батлах» | src/lib/huvaariBatlah.ts | унших / бичих |
| Guitsetgel_talbe / 193 | Обьём батлах («Гүйцэтгэл бөглөх» дотор) | src/lib/obyemBatlah.ts | унших / бичих |
| Guitsetgel_talbe / 235 («audit») | Өөрчлөлтийн түүх | `SYS_AUDIT` | бичих (нэмэх) |
| Guitsetgel_talbe / 236, 237 | «Гүйцэтгэлийн хяналт» — түүх, нүд | src/lib/hyanaltSplit (histUrl, cellUrl) | унших / бичих |
| Guitsetgel_talbe / 153–180, 194–233 | «Гүйцэтгэл бөглөх» — багц бүрийн бөглөх хуудас | `PKGS` (src/modules/sheet/bagts.pkg.ts) | унших / бичих |
| SYS_Selbe_Permissions / 230 | «Хэрэглэгчийн эрх тохируулах» (эрх, чадвар, баримтын бүлгийн мөр `__sys__:docgroups`) | src/lib/permsRemote.ts:229 | унших / бичих |
| IoT_example / 240 | «Эрсдэлийн загвар» | `ERSDEL_FS` | унших |
| selbe_public_… / 244, 245, 246, 247, 248, 249 | Нийтийн вэб: санхүү, нийгэм, хүн хүч, гүйцэтгэл, газар, эх үүсвэр | `SELBE_PUBLIC.tables` | бичих |

Бөглөх хуудасны дугаар (`PKGS`): b1_9f 153, b1_12f 154, b2_9f 155, b2_12f 156, b31_9f 157, b32_9f 158, b33_9f 159, b41_9f 160, b42_9f 162, b42_12f 164, b51–b54 166–169, b61–b66 170–175, b67 177, b68 178, b71 179, b10 180, b14 194, b161–b168 195–202, b171–b177 203–209, b610 210, b72 211, b8 212, b9 213, b11 214, b12 215, b13 216, b15 217, b18 218, b191–b193 219–221, b201–b209 222–230, suuri 231, zamsuvleh 232, usansan 233.

### Давхаргууд (`LAYERS`, src/lib/services/layers.ts)

| ArcGIS-ийн жинхэнэ нэр (service / layer / table) | Порталын дэлгэцийн нэр | Кодын тогтмол | Унших / бичих |
|---|---|---|---|
| selbe_ET / 99 | «Барилга» | `et:24`, `BUILT_LAYER`; мөн `sb:4` | унших |
| selbe_ET / 100 | «Хот төлөвлөлтийн бүс» | `zone`, `ZONE_LAYER` | унших |
| selbe_ET / 101 | «Эх үүсвэр» (дулаан, ус, цахилгаанаар `torol` шүүлттэй) | `source:eh`, `src:heat`, `src:water`, `src:power`, `SOURCE_FS` | унших |
| selbe_ET / 102 | «Замын тэнхлэг» ба «Авто зам» (нэг давхарга, хоёр бүртгэл) | `et:5`, `road` | унших |
| selbe_ET / 103 | «Гэрлэн дохио» | `gerlen-dohio` | унших |
| selbe_ET / 112 | «LRT/BRT зогсоол» | `et:1` | унших |
| selbe_ET / 113 | «Одоо байгаа зам» | `roadOld` | унших |
| selbe_ET / 114 | «Ногоон байгууламж» | `nogoon` | унших |
| selbe_ET / 115 | «Төлөвлөлтийн талбай» / «Сэлбэ 1 хил» | `BOUNDARY.plan`, `khil1` | унших |
| selbe_ET / 123 | «Усан сан» | `usan-san`, `USAN_SAN` | унших |
| selbe_ET / 124 | «Явган хүний зам» | `et:27`; мөн `sb:3` | унших |
| selbe_ET / 127, 128 | «Автобусны буудал», «Автобусны чиглэл» | `et:2`, `et:6` | унших |
| selbe_ET / 130 | «Зам (талбай)» | `et:29`; мөн `sb:2` | унших |
| selbe_ET / 132 | «Гадна дулаан — цэнхэр шугам» (каталогт нуусан) | `et:11` | унших |
| selbe_ET / 135 | «Гүүрэн байгууламж» | `et:12` | унших |
| selbe_ET / 136 | «Дамбадаржаа дулааны станц» | `bm146` | унших |
| selbe_ET / 138, 139 | «Дугуйн зам — тэнхлэг», «Дугуйн зам» | `dugui:line`, `dugui`; мөн `sb:15` | унших |
| selbe_ET / 142 | «Инженерийн бэлтгэл арга хэмжээ» | `et:15` | унших |
| selbe_ET / 148 | «Хүүхдийн тоглоом» | `tgl` | унших |
| selbe_ET / 144, 146, 140, 117, 118, 109, 111, 120, 122, 134 | «Ерөнхий төлөвлөгөө»-ний 2D давхаргууд | `sb:0`, `sb:1`, `sb:5`, `sb:7`, `sb:8`, `sb:10`, `sb:11`, `sb:13`, `sb:14`, `sb:16` | унших |
| selbe_ET / 133, 137, 121, 119, 110, 108, 147, 116, 149, 129, 145, 140, 143 | 3D дүрслэлийн давхаргууд | src/lib/scene3d.ts | унших |
| Bagts_ajluud / 0 | «Барилгын блок (гүйцэтгэл)» | `mon:building`, `BUILDING`, `BLOCK_LAYER` | унших; дулааны огноо бичнэ |
| Bagts_ajluud / 75–98 | Багц ажлын давхаргууд | `pkg:<n>` (`PKG_TABLE`: 195→82, 201→83, 206→84, 209→85, 214→86, 217→87, 221→88, 198→75, 203→76, 205→77, 210→78, 213→79, 218→80, 222→81, 230→90, 228→92, 232→91, 226→94, 234→95, 235→96, 236→97, 237→98, 243→89, 242→93) | унших |
| Bagts_ajluud / 6–74 | «Инженерийн дэд бүтэц» (дулаан, ус, бохир, цахилгаан, холбоо) | `infra:<n>` (`INFRA_TABLE`) | унших / бичих |
| HET_design_20261208_view_public / 246, 244, 245 | «Автозам (шинэчлэгдсэн)» (`01_zam`), «Шинээр төлөвлөж буй барилга» (`BarilgaAO`), «Бүс (шинэчлэгдсэн)» (`01_buschlel`) | `rd:0`, `rd:1`, `rd:2` | унших |
| Gazar_choloololt / 150 | «Барилга (үнэлгээ)» | `gazar:building`, `GAZAR_BUILDING` | унших |
| Gazar_choloololt / 151 | «Кадастрын нэгж» | `gazar:parcel`, `GAZAR_PARCEL` | унших |
| Gazar_choloololt / 152 | «Газар чөлөөлөлтийн нэгж талбар» | `land:left`, `PARCEL_LEFT` | унших / бичих |
| HAB_kran / 194, 195 | «Цамхагт кран», «Цамхагт краны аюултай бүс» | `habea:crane`, `habea:buffer` | унших |
| ХАБЭА-гийн үйлчилгээ бүрийн / 0 | «Осол, зөрчил» ба үзлэгийн давхаргууд | `habea:osol`, `habea:uzV11`, `habea:uzG`, `habea:uzGmn`, `habea:uzZ`, `habea:uzEnv`, `habea:uzCold`, `habea:uzFire`, `habea:uzHazard`, `habea:uzAutocrane`, `habea:uzPump`, `habea:uzGondola`, `habea:uzTower` | унших |
| IoT_sensor / 12, 13, 14, 15, 16 | Хөрс, усны тоолуур, гэрэл, хог, температур-чийгийн мэдрэгч | `iot:soil_meter`, `iot:water_meter`, `iot:light_sensor`, `iot:waste_sensor`, `iot:temp_humidity` | унших |
| Irgeded_ogoh_ur_ogooj / 217, 218 | «Одоогийн барилга (гэр хороолол)», «Нүхэн жорлон» | `IRGED_BUILT`, `IRGED_TOILET` | унших |

### Харагдацын бүртгэл (`VIEWS`, src/lib/services/views.ts ↔ `VIEW_REGISTRY`, src/components/viewRegistry.tsx:130)

| Түлхүүр | Порталын дэлгэцийн нэр | Модуль |
|---|---|---|
| gdash | «Төслийн нийт гүйцэтгэл» | modules/GeneralDash |
| dashboard | «Төслийн дэлгэрэнгүй мэдээлэл» | modules/Dashboard |
| plan | «Ерөнхий төлөвлөгөө» | газрын зураг + самбар (`ViewPanel`), бүртгэлд ороогүй |
| hesegET | «Хэсэгчилсэн ерөнхий төлөвлөгөө» | газрын зураг + `HesegPanel`, бүртгэлд ороогүй |
| pkgFin / pkgProg | «Багцын санхүү» / «Багцын явц» | modules/PkgFin, PkgProg |
| gazar | «Газар чөлөөлөлт» | modules/Gazar |
| analysis | «Тохиромжтой байдлын үнэлгээ» | modules/analysis/Suitability |
| irged | «Иргэдэд хүрэх үр өгөөж» | modules/Irged |
| huvaari | «Хуваарь төлөвлөх» | modules/Huvaari |
| huvaariBatlah / ajilBatlah | «Хуваарь батлах» / «Нэмэлт ажил батлах» | `BatlahHub` дотор HuvaariBatlah, AjilBatlah |
| tailan | «Тайлан» | modules/Tailan |
| tuh | «Багцын хяналт» | modules/Tuh |
| zuragTosol | «ТЭЗҮ · Ажлын зураг төсөл» | modules/ZuragTosol |
| zahiramj / songon / zovshoorolTtb / ashiglalt | «Захирамж төлөвлөх» / «Сонгон шалгаруулалт» / «Зөвшөөрөл оруулах» / «Ашиглалтад оруулах» | modules/UyShatOruulah (zovshoorolTtb нь `ZovRegister`-тэй хамт) |
| dulaan | «Дулаан авах огноо» | modules/DulaanOgnoo |
| tuvshin6 | «6 түвшний хуваарь» | modules/LevelPlan |
| finance / ipc | «Төсөл төлөвлөгөө биелэлт» / «Төлбөрийн акт (IPC)» | modules/Finance (`only="proj"` / `only="ipc"`) |
| habea | «ХАБЭА» | modules/Habea |
| iot / ersdel / dedButets | «Мэдрэгчийн хяналт» / «Эрсдэлийн загвар» / «Инженерийн дэд бүтэц» | modules/Iot, Ersdel, DedButets |
| zovshoorol | «Зөвшөөрлийн явц» | modules/Zovshoorol |
| hyanaltHugatsaa / guitsetgel | «Гүйцэтгэлийн хяналт» / «Гүйцэтгэл бөглөх» | modules/Guitsetgel |
| ma | «Материал баталгаажуулалт» | modules/Ma |
| schem | «Үйл ажиллагааны схем» | modules/Schem |

## Ажиллагаа

### Эхлэх дараалал

1. `src/app/layout.tsx:88` — сэдвийг `localStorage`-оос уншиж тавина, `ErrorBoundary` → `LocaleProvider` → `ThemeProvider`.
2. `src/app/page.tsx:40` — `AuthProvider` → `LocaleRemount` → `Root` (`ssr: false`; хэлний толийг `loadLocaleDict`-ээр зэрэг татна).
3. `src/components/AuthGate.tsx:156` — модуль ачаалагдахад `installEntInterceptor()` (`src/lib/entInterceptor.ts:154`).
4. `AuthProvider`-ын эхний effect (`AuthGate.tsx:173`): `AUTH.appId` хоосон бол төлөв `off`, `registerDevToken`. Үгүй бол OAuth-ийг бүртгэж (`popup: false`, `authorization-code`), `registerIdentity` (`authToken.ts:20`), `checkSignInStatus`, `primeServerCredential` (`authToken.ts:36`), `Portal.load()`, байгууллагын шалгалт (`AUTH.allowedOrgId`), `initRemote` (эрхийн хүснэгт), супер бол `ensureSuperTables`, `roleOf`, `hasAccess` → `signed-in` эсвэл `denied`; `setCurrentUser` (`who.ts:11`).
5. `Root` (`src/components/Root.tsx:95`): хаягаас хүрээг уншина (`scopeFromUrl`, мөр 85: `?all=1`, `?g=`, эсвэл хүчинтэй `?v=`). `resolveAccess` → зөвшөөрсөн харагдац; `clamp` (мөр 145) хүрээг хайчилна. Нэвтрээгүй бол `Landing`, нэвтэрсэн ба хүрээгүй бол `Home`, хүрээтэй бол `Portal` (dynamic).
6. `Portal` (`src/components/Portal.tsx:229`): `MapProvider` → `Booting` → `FilterProvider` → `PortalContent`.

### Чиглүүлэлт (хаягийн мөр)

- Параметр: `v` (харагдац), `all=1` (порталд байгаа), `z` (бүс), `l` (давхарга), `d` (2d бол бичихгүй; 3d / bim), харагдацын өөрийн параметр `tuh`, `pkg`, `fine` (`urlState.ts` `VIEW_PARAMS`).
- `initialView` (`Portal.tsx:295`) — `canonicalViewKey`-ээр хуучин түлхүүрийг залгамжлагч руу; хүчингүй бол `DEFAULT_VIEW` (`gdash`). `clampView` (мөр 315) — эрхгүй бол хүрээний эхний харагдац, мэдэгдлийн тууз.
- Төлөв → хаяг (`Portal.tsx:672`): харагдац солигдоход `push`, бусад өөрчлөлтөд `replace`; өмнөх харагдацын параметрийг `foreignViewParams`-аар цэвэрлэнэ; `selbe-last-view`-д хадгална.
- Хаяг → төлөв (`Portal.tsx:695`, `popstate`): порталын хаяг биш бол нүүр рүү (хадгалаагүй ажил байвал асууна, татгалзвал хаягийг буцааж бичнэ). `Root` мөн `popstate`-ээр хүрээг сэргээнэ (мөр 203).
- `setView` (`Portal.tsx:602`): `confirmLeave` → харагдац, анхны давхарга, сонголт, шүүлтийг цэвэрлэнэ; «Мэдрэгчийн хяналт» руу 3D, «ХАБЭА», «Инженерийн дэд бүтэц», «Хэсэгчилсэн ерөнхий төлөвлөгөө» рүү 2D.
- `isFull` (`standalone`) харагдац `ViewSlot` → `VIEW_REGISTRY`; бусад нь `LayerCatalog` + `MapCanvas` + `ViewPanel` (`ResizableColumns`).
- Нүүрээс орох: `openEntry` (`Root.tsx:179`) — бүх эрхтэй бол сүүлд ажилласан харагдац, бусад бол үүргийн `home`, эс бөгөөс эхний зөвшөөрсөн. Нэвтрээгүй бол `selbe-pending-view`-д хадгалаад нэвтрүүлнэ.

### Токены амьдралын мөчлөг (`src/lib/authToken.ts`)

- `authToken()` (мөр 118) — IdentityManager-ийн итгэмжлэлээс токен; dev токен зөвхөн `development` + `appId` хоосон + localhost. `NEXT_PUBLIC_DEV_USER` тавигдсан бол (2026-12-07) порталын итгэмжлэлийг тэр нэрээр бүртгэж, `AuthGate` тэр хэрэглэгчээр нэвтэрсэн төлөвт орж, dev токеноор бичилт нээгдэнэ (`devWriteOpen`).
- `ensureFreshToken(force)` (мөр 235) — дуусахад 90 секундээс бага үлдсэн бол сэргээнэ; зэрэг дуудлага нэг `refreshing`-ийг хуваалцана.
- Хүсэлт 498 / 499 авбал `refreshAfterTokenError` (мөр 263; 30 секундын завсарлага) → нэг удаа дахин илгээнэ (`query.ts`).
- Сэргээлтийн алдааг `classifyRefreshError` сүлжээ / үхсэн / тодорхойгүй гэж ангилна. Үхсэн бол `markDead` (өмнө нь токен харсан, гарч байгаа биш үед) → `sessionDead` → `AuthNotice`-ийн `SessionExpired` цонх («Дахин нэвтрэх», «Дахин шалгах» = `retrySession` мөр 207, «Түр хаах» = `dismissSessionDead` мөр 165, 10 минут чимээгүй).
- Токен зөвхөн POST-ын биед, зөвхөн байгууллагын хаяг (`ORG_BASE`) эсвэл портал руу явна (`query.ts`, `tokenParam` мөр 226).
- Гарах (`AuthGate.tsx:343`): `noteSignOut`, `clearMetaCache`, `armSignOutCleanup` (хуудас бодитоор гарахад `destroyCredentials` + эрхийн `localStorage` түлхүүрүүдийг устгана), `watchNavCancel` (2 секундэд гараагүй бол `cancelSignOut`), `…/oauth2/signout` руу чиглүүлнэ.
- Эрхийн үечилсэн шалгалт (`AuthGate.tsx:269`): хэвийн үед 5 минут, эрхийн хүснэгт уншигдаагүй бол 1 минут, `denied` эсвэл алсын эрх бэлэн биш бол 15 секунд; таб харагдахад нэмэлт шалгана. Эрх хасагдвал `accessLost` → `Root` Portal-ыг устгалгүй хөлдөөж (`frozen`, `Root.tsx:289`) `AccessLost` цонх гаргана.

### Өгөгдөлд хандах давхарга

- `request` / `arcgisPost` (`src/lib/query.ts:290`): зэрэгцээний хязгаар 12 (доод 6), хугацаа 30 секунд; давталт зөвхөн унших хүсэлтэд (хурд хязгаарлалт 4 удаа `400·2^n` мс, сүлжээ 3, HTTP 5xx 2). 200-аар ирсэн `{error}`-ийг `ArcGISError` болгоно. Байгууллагын хариунд `fixImportStamps` (`editTrack.ts:30`).
- Зэрэг ижил унших хүсэлтийг `shared` нэгтгэнэ; түлхүүрт `writeEpoch()` орно (бичилтийн дараах хүсэлт хуучин хариуг авахгүй).
- `queryFeatures` (`query.ts:450`): хуудаслалт, OID дарааллаар дахин эхлүүлэх; «Төсөл төлөвлөгөө биелэлт» (Guitsetgel_talbe / 182)-ийн хийсвэр талбаруудыг 30 секундын кэштэй ангиллаас нөхнө.
- `cached(fn, ttl, reads, keep)` (`src/lib/live.ts:46`): санах ойн кэш, 5 минут (`SESSION_TTL_MS`); `reads`-ээр `dataBus`-д бүртгүүлнэ; `keep` нь зөвхөн бүрэн үр дүнг хадгална.
- `dataBus` (`src/lib/dataBus.ts`): `register` (мөр 54), `invalidate(...түлхүүр)` (мөр 65), `batchInvalidate` (мөр 88), `invalidateAll` (мөр 132), `writeEpoch` (мөр 47), `dataRefreshedAt` (мөр 109), `subscribeData` (мөр 160). Хэл солигдоход бүх кэш хаягдана.
- `useAsync` (`src/lib/useAsync.ts:74`): хуучин өгөгдлийг харуулж байгаад дахин татна, сүлжээ сэргэхэд дахин оролдоно.
- JS API-ийн хүсэлт: `entInterceptor` итгэмжлэлийг 6 секундын дотор урьдчилан авч, мета хариуг `metaCache`-д хадгална (10 минут, дээд 600 бичлэг, хэрэглэгч тус бүрийн түлхүүр); бичилт мета кэшийг цэвэрлэнэ.
- `sheetCache`: IndexedDB `selbe-sheet-frames` (хувилбар 2); тандалтын тэмдэг (тоо, хамгийн бага / их OID, хамгийн сүүлийн засварын огноо, бөглөсөн огноо) таарвал хадгалсан мөрийг буцаана; 24 цагаас хуучныг хэрэглэхгүй.
- Порталын шинэчлэл: толгойн «Шинэчлэх» → `invalidateAll` (`Portal.tsx:561`); таб 5 минутаас удаан нуугдаад буцвал автоматаар (`Portal.tsx:572`), хадгалаагүй ажил байвал хойшлуулж тууз гаргана.
- Порталыг нээхэд ажилладаг автомат синк (`Portal.tsx:447–454`, зөвхөн `signed-in`): нийтийн вэбийн хүснэгт, «Төлбөрийн акт (IPC)» ← «Төсөл төлөвлөгөө биелэлт», гүйцэтгэлийн хувь, «Зургийн бүртгэл» → «Төсөл төлөвлөгөө биелэлт». Логик нь өөр хэсгийн тэмдэглэлд.

### Цэсний тоон тэмдэг (`src/components/navBadges.ts`)

- `SOURCES` (мөр 111): «Нэмэлт ажил батлах», «Хуваарь батлах», «Хуваарь төлөвлөх» (буцаагдсан + саяхан батлагдсан), «Гүйцэтгэл бөглөх» (обьём + хяналт), «Материал баталгаажуулалт», «ХАБЭА».
- `loadNavBadges` (мөр 136): эх сурвалж унавал тэр харагдац `null`; `mergeNavBadges` (мөр 186) өмнөх тоог хэвээр үлдээнэ; `makeBadgeRefresher` (мөр 199) зөвхөн хамгийн сүүлийн дуудлагын хариуг хэрэглэнэ.
- `Portal` 3 минут тутам, өгөгдөл шинэчлэгдэхэд, тэмдэгтэй харагдацаас гарахад дахин тоолно.

## Томьёо ба дүрэм

- Албан ёсны нийт төсөв: `loadBudget` (`live.ts:103`) нь «Төсөл төлөвлөгөө биелэлт» (Guitsetgel_talbe / 182)-ийн төслийн нийт мөрийн урьдчилсан төсөвт өртгийг (`loadProjectBudgetTotal`) авна; олдохгүй бол нийлбэрт орох мөрүүдийн нийлбэр.
- Гэрээний дүн: `contractAmountOf` (`fields.ts:403`) — тайлбар талбар яг «Гэрээлсэн дүн» бол `geree_dun`, эс бөгөөс хоосон.
- Захирамжийн нийт: `orderTotalOf` (`fields.ts:406`) — захирамжийн дугаар зай хасаад хоосон биш бол `ho_dun_zahiramj`.
- Хэмнэлт: `hoSaving` (`fields.ts:289`) = төсвийн нийт − гэрээний нийт.
- Сарын тэнхлэг: `cfMonthAxis` (`fields.ts:492`) — эхлэл `2025-09`, Улаанбаатарын цаг (+8), дээд 120 сар.
- Багцын нэрийн стандарт: `canonPkg` (`fields.ts:684`) → «Багц-N.M»; `sameBagts`, `pkgTextHas`.
- Бүс: `zoneCanon`, `zoneWhere` (`layers.ts:1137`); хуваагдсан бүс D-8 → D-8.1 / D-8.2, B-2.1 → B-2.
- Явцын түвшин: `PROGRESS_LEVELS` 0–25, 25–50, 50–75, 75–101.
- Тооны хэлбэр (`format.ts`): `pct` үргэлж 2 орон, `null` → «—»; `mnt` 0 → «—»; огноо Улаанбаатарын цагаар.
- Серверийн цаг (`serverClock.ts`): `serverNow()` = хөтчийн цаг + хэмжсэн зөрүү; зөрүү 15 минутаас их бол баталгаажуулалт шаардана; хэмжилт 10 минут хүчинтэй, алдаатай бол 60 секундын дараа дахин. Enterprise-ийн хүснэгтэд ±12 цагийн мужид тооллогын асуулгаар хоёр хуваан 1 секундын нарийвчлалтай хайна; нийт 10 секундээс хэтэрвэл хаяна.
- Импортын тэмдэг (`editTrack.ts`): 2026-10-20-ны 00:00–12:00 (UTC) хоорондын засварын огноог импортынх гэж үзэж засна.
- Супер админ (`roles.ts`): кодын жагсаалт (`ROLE_BY_USER`) хоосон; супер эрх эрхийн хүснэгтээс. `BOOTSTRAP_SUPER` зөвхөн хүснэгтэд нэг ч супер байхгүй үед.
- Хувилбарын шалгалт (`buildCheck.ts`): `version.json`-ийг 5 минут тутам уншиж, өөр commit байвал 20 секундын дараа бичих endpoint-ийг 409-өөр хаана.
- Нүүрийн самбар: `boardAllowedFor` (`homeBoard.ts:18`).

## Бичих зам ба эрх

- `applyAll(url, oidField, {adds, updates, deletes}, {cap?})` (`src/lib/tableWrite.ts:59`): серверийн талбарыг (угтвараар) ба «Төсөл төлөвлөгөө биелэлт»-ийн хийсвэр талбарыг хасна; нэг `applyEdits` (`rollbackOnFailure`); мөр бүрийн хариуг тоолж, дутуу бол алдаа; дараа нь `logAudit` (`auditLog.ts:72`, багана бүр нэг мөр, 500-аар). Эрхийг зөвхөн `opts.cap` өгсөн үед `requireCap`-аар шалгана.
- `requireWriter` (`writeGuard.ts:24`): ямар нэг бичих чадвартай (зөвхөн харах чадваруудаас бусад) эсвэл харах биш урсгалын шатанд байгаа хэрэглэгч. `requireSelf` (мөр 37), `requireSuper` (`who.ts:34`), `requireCap` (`who.ts:41`). Хамгаалалт Node, `appId` хоосон, `_setWriteGuards(false)` үед унтарна.
- Dev токен: `isWriteEndpoint` (`authToken.ts:65`) нэрийн жагсаалтаар бичих endpoint-ийг хаана; `allowDevWrite` (мөр 75) тусгай зөвшөөрөл.
- `withTabLock(нэр, fn)` (`tabLock.ts:11`): `navigator.locks`-оор нэг хөтчийн табуудын хооронд дараалуулна (өөр хөтөч, өөр төхөөрөмжид үйлчлэхгүй).
- `isLostWrite(e)` (`lostWrite.ts:11`): хариу нь алдагдсан бичилтийг таних — дуудагч дахин уншиж шалгана.
- Хуучин хувилбарын цонх: `buildCheck`-ийн fetch боолт бичилтийг хаана; `Portal` «Портал шинэчлэгдсэн» тууз гаргана.
- Гарах хамгаалалт: `confirmLeave` (`Portal.tsx:541`) — `planNavBusy`, `finNavDirty`, `navDirtyLabels`, `hasUnsavedWork`; харагдац солих, нүүр рүү буцах, гарах, Back бүгд дамжина.
- Баримт бичгийн сан (`DocLibSide.tsx`): бүлэг засах `docsGroups`, PDF оруулах / зөөх / устгах `docsUpload`; бүлгийн мөр уншигдаагүй бол бүлэг засахыг хаана; Enterprise-ийн сешн шаардана.
- Цөмийн шууд бичилт: өөрчлөлтийн түүх (Guitsetgel_talbe / 235 «audit»), баримт бичгийн сангийн бүлэг (SYS_Selbe_Permissions / 230), Enterprise-ийн PDF item.
- Харагдацын эрх: `Root` (`resolveAccess` → `clamp`) ба `Portal` (мөр 745 effect, `inert`, `ViewLost` цонх) хоёр давхар. «Хэрэглэгчийн эрх тохируулах» ба «Тайлан» товч зөвхөн `isSuper`.

## Тест

| Тест | Батлах зүйл |
|---|---|
| src/lib/query.check.mjs | 200-аар ирэх `{error}` → `ArcGISError`, давталт, токены сэргээлт, хүсэлтийн цөм |
| src/lib/liveKeep.check.mjs | `cached`-ийн `keep` — зөвхөн бүрэн үр дүн кэшлэгдэнэ, зэрэг дуудагч нэг хүсэлт |
| src/lib/dataBus.check.mjs, dataBus.invariant.check.mjs, dataBus.locale.check.mjs | Бичсэн хүснэгтээс уншдаг кэш хаягдана; бичигч бүр `invalidate` дууддаг (статик); хэл солиход кэш хаягдана |
| src/lib/dataCatalog.check.mjs | `LAYERS`-ийн давхарга бүр каталогт байна |
| src/lib/services/entFields.check.mjs, layerUrls.check.mjs, groups.check.mjs, pkgCanon.check.mjs | Талбарын нэр, давхарга бүр Enterprise-ийн хаягтай, каталогийн олонлог, багцын нэрийн стандарт |
| src/lib/metaCache.check.mjs | Мета кэшийн түлхүүр, нэгдсэн завсрын давхарга, серверийн итгэмжлэл |
| src/lib/sheetCache.check.mjs | Тандалтын тэмдэг зөрвөл хуучин мөр буцахгүй, IndexedDB байхгүй үед ажиллана |
| src/lib/tableWrite.check.mjs | Мөр бүрийн хариуг шалгана, «Хадгалагдлаа» гэж худлаа хэлэхгүй |
| src/lib/writeGuard.check.mjs | Бичих эрхийн шалгалт |
| src/lib/serverClock.check.mjs | Цагийн зөрүүний тооцоо |
| src/lib/auditLog.check.mjs, editTrack.check.mjs, lostWrite.check.mjs, signOutCleanup.check.mjs | Түүхийн мөрийн хэлбэр (нэг нүдэнд нэг утга), импортын тэмдэг, алдагдсан бичилт, гарах цэвэрлэгээ |
| src/lib/useAsync.check.mjs, i18nLazy.check.mjs, format.check.mjs, confirm.check.mjs, navGuard.check.mjs, docLib.check.mjs, buildCheck.check.mjs, homeBoard.check.mjs | Тус тусын модулийн зан төлөв |
| src/components/viewRegistry.check.mjs | `VIEWS` ↔ `VIEW_REGISTRY` хоёр талдаа бүрэн |
| src/components/navBadges.check.mjs | Дараалалгүй ирсэн хариу шинэ тоог дарахгүй, «Хуваарь төлөвлөх»-ийн тэмдэг |
| src/components/portalLeave.check.mjs | `confirmLeave` ба Back товчны хамгаалалт |
| src/components/uiGuards.check.mjs, uiGuards2.check.mjs, LocaleToggle.ui.check.mjs, ResizableColumns.ui.check.mjs, SplitGrip.ui.check.mjs | Дэлгэцийн хэсгүүдийн хамгаалалт |
| tools/devToken.check.mjs, tokenInUrl.check.mjs, writeEndpoints.check.mjs, envParity.check.mjs | Dev токен зөвхөн локал dev-д, токен хаягт орохгүй, бичих endpoint-ийн танилт, орчны хувьсагчийн тэнцвэр |

Тестгүй: `src/lib/tabLock.ts`, `src/lib/authToken.ts` (тусдаа check файлгүй; `query.check`, `metaCache.check`, `devToken.check`-ээр шууд бусаар).

## Олдсон асуудал

1. ~~ШИЙДВЭРЭЭР ХЭВЭЭР 2026-12-09~~ `src/components/Root.tsx:283`, `:400`, `:411` — `docsAllowed={!!access}` буруу: хэрэглэгчийн `Access.docs` тугийг огт уншихгүй тул `docs: false` үүрэгтэй (жишээ: `ROLE_ACCESS.guitsetgegch`, `src/lib/services/roles.ts:76`) хэрэглэгчид ч «Баримт бичгийн сан» нээгдэнэ. `docsAllowed={!!access?.docs}` (нэвтрэлт унтраалттай үед `true`) байх ёстой — итгэл: баттай (код), зориуд эсэх магадгүй.
2. ~~ЗАСАГДСАН 2026-12-07~~ `src/lib/live.ts:121` — захирамжийн нийтэд `r[CF.orderNo] != null` шүүлт буруу: тайлбар нь «`orderTotalOf`-тай ижил дүрэм» гэсэн ч `orderTotalOf` (`src/lib/services/fields.ts:406`) зай хасаад хоосон биш байхыг шаарддаг; хоосон мөр эсвэл зайтай дугаартай мөр нийлбэрт орно. `String(r[CF.orderNo] ?? '').trim()` шалгалт (эсвэл `orderTotalOf`-ыг шууд) байх ёстой — итгэл: баттай (дүрмийн зөрүү), өгөгдөлд нөлөөлөх эсэх магадгүй.
3. ~~ЗАСАГДСАН 2026-12-09~~ `src/lib/dataCatalog.ts:508`, `:511` — «хүснэгт рүү бичихгүй», «порталаас засахгүй» буруу: «Төслийн нэгтгэл гүйцэтгэл» (Guitsetgel_talbe / 187) нь `TUSUL_NEGTGEL.sysWrite: true` (`fields.ts:481`) бөгөөд `negtgelAuto.ts:783`, `negtgelEdit.ts:516`, `negtgelMirror.ts:179–209` бичдэг. Каталогийн тайлбар бодит бичигчийг заах ёстой; `fields.ts:436`-ийн `readOnly: true` мөн `sysWrite`-тай зөрчилтэй — итгэл: баттай.
4. ~~ЗАСАГДСАН 2026-12-09~~ `src/lib/dataCatalog.ts:502`, `:504`, `:511` — эх Excel-ийг иш татсан («Excel V3 (261007)», «Excel-ээс нийтэлсэн хүснэгт») буруу, CLAUDE.md-ийн 6-р дүрэм; системийн хүснэгт, томьёог заах ёстой. `:595` — «ТТБ-ийн 4 унтраалга» товчлол буруу (3-р дүрэм), «Төсөл төлөвлөгөө биелэлт»-ийн гэж бүтнээр байх ёстой — итгэл: баттай.
5. ~~ЗАСАГДСАН 2026-12-09~~ `src/lib/dataCatalog.ts:835` — «Super админ (кодын хатуу жагсаалт)» буруу: `ROLE_BY_USER` хоосон, супер эрх SYS_Selbe_Permissions / 230-аас ирдэг (`roles.ts`). «Эрхийн хүснэгтийн супер админ» байх ёстой — итгэл: баттай.
6. ~~ЗАСАГДСАН 2026-12-09~~ `src/lib/dataCatalog.ts:389`, `:419`, `:686` — «Selbe_Guitsetgel_Draft» хуучин нэр буруу, Guitsetgel_talbe / 191 байх ёстой. `:863` — «SELBE_ALL_DATA_last_0917 руу шилжсэн» буруу, мөн мөрийн дээрх `:862` selbe_ET гэж бичсэнтэй зөрчилтэй; selbe_ET байх ёстой — итгэл: баттай.
7. ~~ЗАСАГДСАН 2026-12-09~~ `src/lib/tableWrite.ts:75`, `:100` — эрхийг зөвхөн `opts.cap` өгсөн үед шалгадаг нь буруу (fail-open): `butetsEdit.ts:280–702`, `parcelEdit.ts:345`, `negtgelEdit.ts:516`, `negtgelAuto.ts:783`, `negtgelMirror.ts:179–209`, `hoSync/sync.ts:129–169`, `projectPlanSync.ts:177`, `publicSync/sync.ts:225`, `zuragPlanSync.ts:44` cap-гүй дууддаг. `applyAll` нь cap эсвэл илэрхий «системийн бичилт» тугийг заавал шаардах ёстой — итгэл: магадгүй (дуудагчид өөрсдөө өмнө нь шалгадаг эсэхийг тэдгээр хэсгийн тэмдэглэлээс баталгаажуулна).
8. ~~ШИЙДВЭРЭЭР ХЭВЭЭР 2026-12-09~~ `src/components/Portal.tsx:447–454` — автомат синкүүд `signed-in` ямар ч хэрэглэгчийн порталыг нээхэд ажиллаж, 7-р асуудлын cap-гүй замаар бичдэг; харах эрхтэй хэрэглэгчийн токеноор бичилт оролдоно. Бичих эрхтэй хэрэглэгчээр хязгаарлах ёстой — итгэл: магадгүй (синкийн доторх шалгалтыг уншаагүй).
9. ~~ШИЙДВЭРЭЭР ХЭВЭЭР 2026-12-09~~ `src/lib/services/layers.ts:621` ба `:875` — `et:5` «Замын тэнхлэг», `road` «Авто зам» хоёулаа selbe_ET / 102-г заана: нэг давхарга хоёр нэр, хоёр хэмжээний дүрэмтэй. Нэг бүртгэл байх ёстой — итгэл: магадгүй.
10. ~~ЗАСАГДСАН 2026-12-09~~ `src/lib/serverClock.ts:51`, `:78–88` — бүх хүснэгт Enterprise дээр тул хэмжилт үргэлж хоёр хуваах хайлтаар (ойролцоогоор 27 дараалсан хүсэлт) явж, 10 секундээс хэтэрвэл чимээгүй хаягдана; удаан сүлжээнд `serverNow()` хөтчийн цаг болно. Алдааг дуудагчид мэдэгдэх эсвэл хүсэлтийн тоог цөөлөх ёстой — итгэл: магадгүй.
11. ~~ЗАСАГДСАН 2026-12-09~~ `src/lib/auditLog.ts:74` — түүхийн цагт `Date.now()` (хөтчийн цаг) буруу, `serverNow()` байх ёстой (хөтчийн цаг буруу тохируулагдсан бол түүхийн дараалал эвдэрнэ) — итгэл: магадгүй.
12. ~~ЗАСАГДСАН 2026-12-09~~ `src/components/AuthGate.tsx:347–357` — гарахад зөвхөн `localStorage`-ийн эрхийн түлхүүрүүдийг устгадаг; `selbe-sheet-frames` IndexedDB (`src/lib/sheetCache.ts:127`, түлхүүрт хэрэглэгч ороогүй) дискэнд үлдэнэ. Гарахад IndexedDB-г мөн цэвэрлэх ёстой — итгэл: магадгүй (кэшийг хэрэглэхийн өмнө сүлжээний тандалт шаарддаг тул нөлөө бага).
13. ~~ШИЙДВЭРЭЭР ХЭВЭЭР 2026-12-09~~ `src/lib/services/env.ts:62–63` — ослын үйлчилгээний нэрийг кодонд хатуу `.replace(…)`-аар сольдог нь мөн файлын `:43–46`-ийн «үйлчилгээний нэр код дотор байх ёсгүй, fallback байхгүй» дүрэмтэй зөрчилтэй; орчны хувьсагчийг өөрийг нь засах ёстой. Мөн `:57–58`, `:68–79`-д үйлчилгээний дугаар хатуу бичигдсэн — итгэл: баттай (зөрчил).
14. ~~ЗАСАГДСАН 2026-12-09~~ `src/lib/authToken.ts:64` — dev токены бичилтийн хориг нэрийн жагсаалт (deny-list) тул жагсаалтад байхгүй шинэ бичих endpoint нээлттэй үлдэнэ; зөвшөөрөгдсөн унших endpoint-ийн жагсаалт (allow-list) байх ёстой — итгэл: магадгүй (зөвхөн локал dev).
15. ~~ЗАСАГДСАН 2026-12-09~~ `src/components/Portal.tsx:70` — `NO_REPORT`-д `qaqc`, `chanar` гэсэн `ViewKey`-д байхгүй түлхүүр үлдсэн (үхсэн утга); хасах ёстой. Мөн `:448`, `:450`-ийн тайлбарт «HO», «ТТБ» товчлол — итгэл: баттай (нөлөө бага).
16. ~~ШИЙДВЭРЭЭР ХЭВЭЭР 2026-12-09~~ `src/lib/services/roles.ts:85–91` — `zahiral` үүргийн харагдацад «Төлбөрийн акт (IPC)», «Хуваарь төлөвлөх», «Хуваарь батлах», «Нэмэлт ажил батлах», «Дулаан авах огноо», «Гүйцэтгэлийн хяналт», «Материал баталгаажуулалт» байхгүй; удирдлагын үүрэгт зориуд хассан эсэх тодорхойгүй — итгэл: магадгүй.
17. ~~ЗАСАГДСАН 2026-12-09~~ `src/lib/csvFile.ts:35–38` — файлын нэрийн огноо хөтчийн орон нутгийн цагаар; `format.ts`-ийн адил Улаанбаатарын цаг (+8) байх ёстой — итгэл: магадгүй (нөлөө бага).
18. ~~ШИЙДВЭРЭЭР ХЭВЭЭР 2026-12-09~~ `src/app/layout.tsx:93` — Content-Security-Policy зөвхөн `object-src`, `base-uri`, `form-action`; `script-src`, `connect-src` байхгүй (тайлбарт «туршсаны дараа нэмнэ» гэсэн хэвээр) — итгэл: баттай (дутуу хамгаалалт, алдаа биш).

## Засварын түүх

- 2026-12-08 — src/lib/services/env.ts, layers.ts, src/lib/hesegChange.ts, planOverlap.ts, hesegNeed.ts, planOverlapZones.ts, src/components/HesegChange.tsx — «Хэсэгчилсэн ерөнхий төлөвлөгөө»-ний шинэчлэгдсэн давхаргууд хуучин `HET`-ээс `HET_design_20261208_view_public` руу шилжив: «Шинээр төлөвлөж буй барилга» = `BarilgaAO` (244), «Автозам (шинэчлэгдсэн)» = `01_zam` (246), «Бүс (шинэчлэгдсэн)» = `01_buschlel` (245; төрөл `bus_type`, 15 өнгө). Шинэ өгөгдөлд байхгүй дугуйн зам, явган зам, ногоон байгууламжийн 8 давхарга ба харьцуулалт, давхцлын «Дугуйн зам», «Явган зам», «Ногоон байгууламж» мөр хасагдсан. Хэрэгцээний трассын коридор зөвхөн автозам. Шинэ давхаргууд Web Mercator-т хадгалагдсан тул `SHAPE__Area`-аар талбай харуулахгүй (газрын м² биш).
- 2026-12-07 — src/lib/authToken.ts (`isPortalUrl`) — нэвтрэлт унтраалттай dev горимд dev токентой бол порталын хаягийг тохиргооноос авна; порталын PDF, item токентой уншигдана (tezu-bonu салаанаас авсан засвар).
- 2026-12-07 — src/lib/authToken.ts (`devUser`, `devWriteOpen`, `registerDevToken`), src/components/AuthGate.tsx, src/lib/query.ts — `.env.development.local`-ийн `NEXT_PUBLIC_DEV_USER` тавигдсан үед локал dev сервер (development · нэвтрэлт унтраалттай · localhost) тэр хэрэглэгчээр нэвтэрсэн мэт ажиллаж (`status: signed-in`), dev токеноор бичилт нээгдэнэ (хадгалах, илгээх, батлах, автомат синк). Тавиагүй бол урьдын адил зөвхөн уншина; production-д нөлөөгүй.
- 2026-12-07 — src/components/Root.tsx, src/lib/auditParity.check.mjs — «Санамж» (Ctrl + Shift + R) цонх хуудас ачаалах бүрт биш, нэг хөтөч дээр хувилбар бүрт нэг удаа гарна (localStorage `selbe:cacheNotice` = `buildLabel()`).
- 2026-12-07 — src/components/Icon.tsx, src/lib/services/views.ts — зүүн цэсний 32 цэс бүр өөр дүрстэй болсон (урьд «file» 5, «calendar» 3, «coins» 2, «calendarCheck» 2 удаа давтагдсан).
- 2026-12-07 — src/components/FitText.tsx (шинэ), src/components/ui.tsx (`Stat`) — урт тоо картдаа багтахгүй бол үсгийн хэмжээг багтах хүртэл багасгана (тасрахгүй, хоёр мөр болохгүй).
- 2026-12-07 — src/components/ui.tsx (`axisTicks`, `Series` `valLift`), src/components/ui.module.css (`.trendScroll`) — графикийн тэнхлэгийн огнооны шошго давхцахгүй; хоёр шугамын ойрхон тоо давхцахгүй; гүйдэг графикийн эхний шошго тасрахгүй.
- 2026-12-07 — src/components/EntSignIn.tsx, entSignIn.module.css — геопорталын нэвтрэх талбаруудын өмнө юунд зориулсныг хэлсэн тайлбар мөр.
- 2026-12-07 · `src/lib/live.ts` · №2: захирамжийн нийтэд зөвхөн хоосон биш (зай хассан) захирамжийн дугаартай мөр орно — `orderTotalOf`-тай нэг дүрэм.
- 2026-12-09 — шийдвэр — №1: «Баримт бичгийн сан» нэвтэрсэн БҮХ хэрэглэгчид нээлттэй нь 2026-10-23-ны зориуд хийсэн зохиомж (`roleTypes.ts`-ийн тайлбар, `roleTypes.check`) — хэвээр. Код өөрчлөгдөөгүй.
- 2026-12-09 — src/lib/tableWrite.ts ба бүх дуудагч (butetsEdit, parcelEdit, negtgelEdit — эрхээр; hoSync, projectPlanSync, publicSync, negtgelAuto, negtgelMirror — «системийн бичилт») — №7: хүснэгтэд бичих бүрт засах эрх эсвэл «системийн бичилт» гэсэн тэмдэг заавал; аль нь ч алга бол сүлжээнд залгахаас өмнө зогсоно.
- 2026-12-09 — шийдвэр — №8: автомат синкүүд эрхээ өөрсдөө шалгадаг: «Төсөл төлөвлөгөө биелэлт»-ийн санхүүгийн синк мөнгө засах / IPC эрхтэй хүнд, «Зургийн бүртгэл»-ийн синк «Зураг засах» эрхтэй хүнд; нийтийн вэб ба «Нэгтгэл гүйцэтгэл»-ийн шинэчлэлт нэвтэрсэн дурын хүнд (2026-12-07 хэрэглэгчийн шийдвэр). Код өөрчлөгдөөгүй.
- 2026-12-09 — src/lib/authToken.ts, src/lib/query.ts — №14: dev токены хориг зөвшөөрөгдсөн унших төгсгөлийн жагсаалтаар (`isDevReadEndpoint`); жагсаалтад ороогүй шинэ төгсгөл dev токеноор хаалттай.
- 2026-12-09 — src/lib/sheetCache.ts, src/components/AuthGate.tsx — №12: гарахад бөглөх хуудасны жаазын IndexedDB (`selbe-sheet-frames`) бүхэлдээ устна (`clearFrameDb`).
- 2026-12-09 — src/lib/serverClock.ts — №10: серверийн цагийг эхлээд хөтчийн цагийн ±2 минутад хайна (~10 хүсэлт); тэнд биш бол ±12 цагаар.
- 2026-12-09 — src/lib/auditLog.ts — №11: өөрчлөлтийн түүхийн цаг серверийн цагаар (`serverNow`).
- 2026-12-09 — src/lib/csvFile.ts — №17: татах файлын нэрийн огноо Улаанбаатарын өдрөөр.
- 2026-12-09 — шийдвэр — №9: «Замын тэнхлэг» ба «Авто зам» хоёр өөр зурагт өөр тэмдэгтээр харагддаг тул бүртгэл хоёулаа үлдэнэ; эрсдэлийн шинжилгээнд нэг давхарга гэж тоологдоно (04-1).
- 2026-12-09 — src/lib/dataCatalog.ts — №3–6: «Төслийн нэгтгэл гүйцэтгэл»-ийг систем автоматаар бичнэ гэж; Excel-ийн иш хасаж «Төсөл төлөвлөгөө биелэлт» гэж; супер админ = эрхийн хүснэгтийн супер админ; хуучин нэрийг Guitsetgel_talbe / 191, selbe_ET болгов.
- 2026-12-09 — src/components/Portal.tsx — №15: «Тайлан» товчгүй жагсаалтаас байхгүй `qaqc`, `chanar` түлхүүрийг хасав; тайлбарын товчлолыг бүтэн нэрээр бичив.
- 2026-12-09 — — — №13: ослын үйлчилгээний нэрийн солилт хэвээр — орчны хувьсагчийн утга GitHub-ийн тохиргоонд байгаа; тэнд солигдох хүртэл солилтыг хасвал «ХАБЭА»-ийн ослын хуудас уншигдахгүй болно.
- 2026-12-09 — — — №16: «Захирал» үүрэг тайлан, самбар харна; төлөвлөх, батлах, бөглөх дэлгэцүүд үүргийн ажилд хамаарахгүй тул зориуд хассан гэж үзэв.
- 2026-12-09 — — — №18: `script-src`, `connect-src` нэмэх нь ArcGIS-ийн ачааллыг таслах эрсдэлтэй; бодит орчинд туршилтгүйгээр нэмэхгүй.
- 2026-12-10 — src/components/Home.tsx, src/components/home.module.css — нүүр хуудасны толгой: «СЭЛБЭ Ухаалаг хот» нэг мөрөнд (`brandName`), толгой шахагдахгүй (`flex: none`). Урьд гурван мөр болж 56px толгойноос дээш, доош тасардаг байв.
