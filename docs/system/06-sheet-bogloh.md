# Гүйцэтгэл / обьём бөглөх хүснэгт — хүрээ, мөр, ноорог, синк

Эх сурвалжийн нийт хүснэгт: [01-tsom.md](01-tsom.md). Илгээсний дараах хяналт, батлах, архивлах: [07-hyanalt-batlah-guitsetgel.md](07-hyanalt-batlah-guitsetgel.md).

## Зорилго
- «Гүйцэтгэл бөглөх» дэлгэц: багц бүрийн бөглөх хуудсыг (Guitsetgel_talbe / 153–180, 194–233) Excel маягаар харуулж, гүйцэтгэгч компани тухайн өдрийн хийсэн обьём (эсвэл хувь), огноог оруулна.
- Оруулсныг ноорог болгон локал ба Guitsetgel_talbe / 191-д хадгалж, нэг багц дээр олон аккаунт зэрэг бөглөхөд нүд нүдээр нийлүүлнэ.
- «Илгээх» нь ноорогийг илгээлт болгон 191-д бичиж «Гүйцэтгэлийн хяналт» руу оруулна; батлагдсаны дараа хуудасны доод талд бүтэн «хүрээ» (жааз) хуулбар нэмэгдэнэ — энэ бол гүйцэтгэлийн түүх.
- Excel-ийн томьёогоор (`computeAll`) мөрийн жин, төлөвлөгөөт хувь, гүйцэтгэлийн хувь, K = гүйцэтгэл ÷ төлөвлөгөө бодно.

## Файлууд
| Файл | Мөр | Үүрэг |
|---|---|---|
| src/modules/sheet/Sheet.tsx | 13 | `FillNew`-ийг ороосон оролтын цэг |
| src/modules/sheet/FillNew.tsx | 2407 | «Гүйцэтгэл бөглөх» дэлгэц: ачаалах, эрх, нүд засах, огноо, «Дуусгах», «Илгээх» (`publish`), буцаасныг засах, Excel гаргах |
| src/modules/sheet/bagts.pkg.ts | 475 | Багцын бүртгэл (`PKGS`), талбарын нэрийг сервисийн метадатагаас таних (`resolveSchema`), синтетик ганц блок «Ажил» |
| src/modules/sheet/bagts.trees.ts | 325 | Автоматаар үүссэн мөрийн модны зураглал (`TREES`) — `gun` баганагүй үед байрлалаар гүн |
| src/modules/sheet/bagts.bands.ts | 47 | Толгойн 2-р мөрийн цувааны бүлэглэл (`seriesBands`) |
| src/modules/sheet/bagtsSheet.ts | 1851 | Хүрээ унших (`loadRows`, `lastFrame`, `firstFrame`, `priorObyem`), гүн тогтоох, нэмэлтийн горим (`parseInc`, `incCell`), Excel томьёо (`computeAll`), `applyAdds/Deletes/Updates` |
| src/modules/sheet/sheetFrame.ts | 880 | Илгээлтийг хүрээ дээр давхарлах (`overlaySubmission`), oid шилжүүлэх (`mapOldOids`, `moveKeys`), сөрөг нүд, архивын хүрээ угсрах (`buildFrame`, `dayObyem`) |
| src/modules/sheet/sheetRows.ts | 394 | Бөглөх хуудсуудыг урт хэлбэрээр унших (самбар, газрын зураг) — `loadSheetRows`, `sheetBlockKeys`, `sheetDates` |
| src/modules/sheet/ags.ts | 41 | `agsFetch` (arcgisPost), `levelFromNo` (№-өөс гүн) |
| src/modules/sheet/negj.ts | 105 | Ажлын нэрээс хэмжих нэгж таамаглах (`NEGJ_RULES`, `negjOf`) |
| src/modules/sheet/paste.ts | 162 | Excel-ээс олон нүд буулгах цэвэр логик (`parseGrid`, `planPaste`) |
| src/modules/sheet/colWidths.tsx, DatePicker.tsx | 157, 293 | Баганын өргөн, огноо сонгогч (гүйлгэж харсан) |
| src/modules/sheet/sheet.module.css | 1386 | Загвар (гүйлгэж харсан) |
| src/modules/sheet/fill/remain.ts | 13 | Үлдэгдлийн томьёо `remainOf` |
| src/modules/sheet/fill/util.ts | 211 | Формат, «зөвхөн унших» шалтгааны бичвэр (`RO`), `changedKeys`, `nowFillMs` |
| src/modules/sheet/fill/useFlow.ts | 203 | Хяналтын урсгалын төлөв: өнөөдрийн / буцаасан илгээлт, `reviewLock`, бусад өдрийн хяналтад буй нэмэгдэл (`useReviewInc`) |
| src/modules/sheet/fill/useCellEdit.ts | 548 | Нүд засах, асуулт-баталгаа, буулгах урьдчилсан харагдац, дараагийн нүд рүү шилжих |
| src/modules/sheet/fill/draft.ts | 886 | Ноорогийн загвар (`Draft`), `mergeDrafts`, `compactDraft`, баримт (квитанц), локал хадгалалт, inflight |
| src/modules/sheet/fill/useDraftSync.ts | 1947 | Ноорогийн синк: сэргээх, хадгалах дараалал, 3 секундийн уншилт, оролцогч, «Дуусгасан», `pullNow`, `pushReceipts` |
| src/modules/sheet/fill/useRows.ts | 491 | Мөрийн шүүлт, хайлт (`matchKeep`), виртуал цонх, багцын хувь (`usePkgPct`), нэмэгдсэн мөр (`useAddedOids`) |
| src/modules/sheet/fill/useObyem.ts | 400 | Обьём өөрчлөх хүсэлт ба батлах (Guitsetgel_talbe / 193) — толгой, экспорт уншсан |
| src/modules/sheet/fill/FillRows.tsx, toolbar.tsx, notices.tsx, PvCell.tsx, SheetHead.tsx, extraCols.ts, sheetXlsx.ts, useNotice.ts, useWideMode.ts, FillDatePicker.tsx | 558, 562, 117, 104, 128, 194, 299, 43, 35, 61 | Дэлгэцийн хэсгүүд, Excel гаргалт, мэдэгдэл (гүйлгэж харсан) |
| src/lib/sheetShared.ts | 98 | Самбарын уншигчдад хуваалцсан хүрээ уншилт, багцын обьём (`loadPkgObyem`) |
| src/lib/fillStore.ts | 66 | Алсын ноорогийн горим сонгогч: мөр (`draftRowsRemote`) / JSON (`draftRemote`) / хүлээх |
| src/lib/draftRemote.ts | 323 | 191-д JSON ноорог (`dkey`, `payload`, `at`), `expectAt` шалгалт, `draftWriteLocked` |
| src/lib/draftRows.ts | 1363 | 191-д ноорогийг эх хуудасны баганаар мөр мөрөөр кодлох цэвэр логик (`diffRows`, `groupsOf`, `stampRow`, `gcExpired`) — эхний 460 мөр бүтэн, үлдсэнийг экспортоор |
| src/lib/draftRowsRemote.ts | 1148 | Мөрийн горимын уншилт/бичилт (`perfRead`, `perfSave`, `writeDiff`, `perfBeacon`, `gcAllDrafts`) — хэсэгчлэн |
| src/lib/submission.ts | 1754 | Илгээлт (`saveSubmission`, `mergeSubmission`, `readActiveSubmission`, `findNonce`, `companyDeny`) — хэсэгчлэн |
| src/lib/frameRepair.ts | 346 | Хожуу огноотой хүрээнүүдийн хадгалсан хувийг дахин бодох (`refreshStoredProgress`) — толгой, экспорт |
| src/lib/fillGain.ts | 129 | Нэг бөглөлт блок · багц · төсөлд хэдэн хувь нэмэх — толгой |
| src/lib/histGain.ts | 109 | Батлагдсан гүйцэтгэлийн түүх (бодит · нэмэгдсэн · хүрсэн) — толгой |
| src/lib/huvaariObyem.ts | 1324 | Сарын обьёмоос төлөвлөгөөт хувь (`planPctFromMonths`, `monthsOutsideSpan`, `loadPkgPlanCached`) — хэсэгчлэн |
| src/lib/obPlanStrict.ts | 61 | Сарын задаргааг чимээгүй унагалгүй унших (`loadPlanStrict`, `loadPlanSoft`) |
| src/lib/materialAjil.ts | 146 | Ажлын материал талбар `ashiglah_material_ner` — толгой, экспорт |
| tools/draft-gc.mjs | 38 | 191-ийн хугацаа дууссан ноорогийн мөрийг цэвэрлэх хэрэгсэл |
| tools/frames-per-day.mjs | 246 | 2026-11-04-ний нэг удаагийн хөрвүүлэлт: хүрээний `*_obyem`-ийг тухайн өдрийн ажил болгох |

## Өгөгдлийн эх сурвалж
| ArcGIS-ийн жинхэнэ нэр (service / layer / table) | Порталын дэлгэцийн нэр | Кодын тогтмол | Унших / бичих |
|---|---|---|---|
| Guitsetgel_talbe / 153–180, 194–233 (багц бүрийн бөглөх хуудас) | «Гүйцэтгэл бөглөх» — багцын хуудас; самбар, газрын зураг ч уншина | `PKGS` (bagts.pkg.ts:39) | унших; архивын хүрээ нэмэх, засах (`applyAdds/Updates/Deletes`) |
| Guitsetgel_talbe / 191 (`Selbe_Guitsetgel_Draft`) | «Гүйцэтгэл бөглөх» — ноорог (`n:<багц>` мөр эсвэл `<багц>` JSON), илгээлт (`sub|<багц>|<өдөр>`, `n:sub:<oid>`) | `tableUrl` (draftRemote.ts), `COL` (draftRows.ts:15) | унших / бичих |
| Guitsetgel_talbe / 183 | «Гүйцэтгэлийн хяналт» | `HYANALT` | илгээхэд мөр нээх (`submitForReview`), түгжээ шалгах |
| Guitsetgel_talbe / 186 | «Хуваарь төлөвлөх» — сарын обьём | `HUVAARI_OBYEM` | унших (төлөвлөгөөт хувь) |
| Guitsetgel_talbe / 193 | «Обьём батлах» («Гүйцэтгэл бөглөх» дотор) | obyemBatlah.ts | унших / бичих (useObyem) |
| Guitsetgel_talbe / 185 | «Төлбөрийн акт (IPC)» | `HO_IPC` | зөвхөн tools/frames-per-day.mjs бичсэн |

## Ажиллагаа

### 1. Ачаалах
1. `fillSchema` (bagts.pkg.ts:482) → `resolveSchema` (272): сервисийн талбаруудаас блок = `F<цуваа>_<блок>_` угтвартай гүйцэтгэл + төлөвлөгөө хос; `_obyem`, `geree_ehleh/duusah`, `bodit_ehleh/duusah`, `gun`, `des_dugaar`. Блокгүй хуудсанд синтетик ганц блок «Ажил» (`SYNTHETIC_BLOCK`, 253): гүйцэтгэл = `ажил_гүйцэтгэл`, обьём = `obyem_sum`. Кэшийн түлхүүр `|fill`, `|synthetic`.
2. `loadRows` (bagtsSheet.ts:727): `latestWhere` — хамгийн сүүлийн `buglusun_ognoo` өдрийн мөрүүд (`dayFilter`, 116); `lastFrame` (143) тэр өдрийн хамгийн сүүлийн бүтэн хүрээг таслан авна. Хүрээ богино бол `firstFrame` (215), `nullFragmentFits` (578, `NULL_MERGE_SLACK = 2`), өмнөх хүрээний урт (`prevFrameLen`)-аар шалгаж, тасарсан бол өмнөх өдөр рүү буцна (`truncated` буцаана — «Илгээх» хаагдана).
3. Гүн: `gun` багана → эс бөгөөс `TREES` (байрлалаар) → эс бөгөөс суурь хүрээтэй тулгаж (`alignInsertions` 513, `depthsFromMap` 538, `treeMapOk` 556).
4. Хуримтлал: 2026-11-04-өөс хүрээний `*_obyem` нь ЗӨВХӨН тэр өдрийн ажил. Санах ойд хуримтлал = `priorObyem` (321; өмнөх өдөр бүрийн сүүлийн бүтэн хүрээний нийлбэр, мөрийн түлхүүр `des_dugaar` «код N #k» эсвэл «№ ¦ Ажил #k»; 5 минутын кэш + `priorSig`: тоо / дээд oid / дээд EditDate) + өнөөдрийнх. `obyemDay`, `obyemBase` тусад нь хадгална.
5. FillNew: `readActiveSubmission` (submission.ts:1008) өнөөдрийн илгээлтийг уншиж `overlaySubmission` (sheetFrame.ts:522)-ээр давхарлана; буцаасан илгээлтийг засах үед (`resumeReturned`, FillNew.tsx:1238) тэр илгээлтийн өдрөөр давхарлана; тасарсан илгээлтийн `inflight` (draft.ts:859) байвал `findNonce` (submission.ts:1071)-ээр хайж баримт сэргээнэ.
6. Төлөвлөгөөт хувь: `loadPlanSoft` (obPlanStrict.ts:60) + `loadPkgPlanCached` (huvaariObyem.ts:813) → `planPctFromMonths` (422). Уншилт унавал «failed» — бичигч замд `loadPlanStrict` юу ч бичихгүй зогсоно.
7. Ноорог сэргээх: `useDraftSync` (useDraftSync.ts:86) — локал (`selbe-fillnew-draft:<багц>`) ба алсын (191) ноорогийг `mergeDrafts` (draft.ts:483)-ээр нийлүүлнэ; алсын уншилт 15 секундэд ирэхгүй бол локалаар эхэлж, дараа нь экспоненциал (60 секунд хүртэл) дахин оролдоно.

### 2. Тооцоолох
- `computeAll(rows, sc, …, "inc", synthetic)` (bagtsSheet.ts:1491) — «Томьёо ба дүрэм» хэсгийг үз. Нүдний `pending` нэмэгдлийг `incCell` (1226) хуримтлал дээр нэмнэ.
- `remainOf` (fill/remain.ts) — үлдэгдэл; `useReviewInc` (useFlow.ts) бусад өдрийн хяналтад буй нэмэгдлийг тооцно.

### 3. Харуулах
- `useRowFilter`, `useVirtualWindow` (useRows.ts:94, 256) — эцэг/дэд бүлгийн шүүлт, хуваарийн дагуу шүүлт, эвхэлт, хайлт, виртуал гүйлгэлт.
- Шар туг `actOver` — хуримтлал мөрийн Обьёмоос хэтэрсэн (мэдээллийн туг; дүрэм 8-аар алдаа биш).
- `notices.tsx` — хяналтын түгжээ, буцаасан, тасарсан хүрээ зэрэг мэдэгдэл.

### 4. Бичих
1. Нүд засах: `useCellEdit.commitInner` — обьёмын горимд «%» хориотой, `1,250` маягийн хоёрдмол таслалаас татгалзана, сөрөг / бууралт / обьём хэтрэх / хувь горимд асуулт-баталгаа. Буулгалт: `planPaste` (paste.ts:122, дээд 5000 нүд) → урьдчилсан харагдац → батлах.
2. Огноо: `commitDate` (FillNew.tsx:1174) — «Дуусах < Эхлэх», 5-аас дээш жилийн зай, сарын задаргааны мужаас гадуур (`monthsOutsideSpan`) бол анхааруулна.
3. Ноорог хадгалах: өөрчлөлт бүр → `writeDraftLS` (draft.ts:841) + алсын дараалал (debounce `REMOTE_DEBOUNCE_MS`, дээд `REMOTE_CAP_MS`) → `flush` (useDraftSync.ts:1603): `at` унших → бүтэн унших → `mergeDrafts` → `compactDraft` → `saveRemoteDraft(expectAt)`; зөрчил бол 300 мс-ийн дараа дахин, 5 удаа унавал алдаа. 3 секунд тутам уншина (нүд нээлттэй бол хойшлуулна).
4. «Дуусгах» (`readyIssue` 1420, `toggleDone` useDraftSync.ts:583) — оролцогч бүр өөрийн хэсгээ дууссан гэж тэмдэглэнэ (`marks`).
5. «Илгээх» — `publish` (FillNew.tsx:1448):
   `pullNow` (өөрчлөгдсөн бол зогсоно) → `loadRows` шинээр → `readActiveSubmission` → inflight шалгах → «өөр хэрэглэгч илгээсэн» (`act.at > staged.at`) → архивлалтын тэмдэг (`probeArchivedFrame` / `cleanupTruncatedFrame` / `resolveMark`) → тасарсан хүрээ бол татгалзах → `buildOidMap` / `moveKeys` (хуучирсан oid) → хуучин abs нүдийг inc болгох → `mergeSubmission` (submission.ts:596) → сөрөг нүд шалгах (`overlaySubmission`) → `saveInflight` → `saveSubmission(expectAt)` (1173) → баримт, ноорог цэвэрлэх → `pushReceipts` (6 удаа хүртэл) → `submitForReview` (hyanaltSubmit.ts:326) → дахин зурах.
6. «Дахин илгээх» (`resendAsIs`, 1983), Ctrl+S — зөвхөн ноорог хадгална.
7. Батлагдсаны дараах архивын хүрээ: `buildFrame` (sheetFrame.ts:765) → `assertFrameLength` (905) → `applyAdds` (bagtsSheet.ts:1798). Дуудагч нь хяналтын архивлалт — [07-hyanalt-batlah-guitsetgel.md](07-hyanalt-batlah-guitsetgel.md).

## Томьёо ба дүрэм

### Excel томьёо (`computeAll`, bagtsSheet.ts:1491)
- H (мөнгөн дүн) = Обьём × нэгж үнэ; бүлгийн мөрд хүүхдийн ΣH.
- C = H ÷ H(эцэг); D (хувийн жин) = H ÷ H(үе шатны үндэс); E = C × J (бүлэгт C × ΣE).
- Төлөвлөгөөт хувь: сарын задаргаа байвал `planPctFromMonths`, эс бөгөөс `planAt` (1039) — эхлэх, дуусах огнооны хооронд шугаман (`saneDate`). Бүлэгт D жинтэй дундаж.
- I (төлөвлөгөө), J (гүйцэтгэл) = блокуудын дундаж (хоосон блок = 0, `nBld`-д хуваана). Синтетик ганц блокт J = `actAgg[0]`.
- K = J ÷ I; I = 0 бол K = 0.
- `actAgg = min(act, 1)` (`clamp1`, 1074) — дээш нэгтгэхэд; `actOver = overVolume(cum, vol)` (1071): cum > vol × (1 + 1e-4) БА cum − vol > 0.0005 (`OVER_TOL`, `VOL_HALF_UNIT`).
- Хэмжигдээгүй гүйцэтгэл = 0% (дүрэм 7) — дундажлалд хоосон блок 0-оор орно.

### Нэмэлтийн горим «inc» (2026-09-25-аас)
- `pending` нүдний мөр: `"15"` (обьём), `"%10"` (хувь), `"15 %10"`; `parseInc` (1163) / `fmtInc` (1191) / `sumInc` (1201) / `negInc` (1210).
- `incCell` (1226): обьём = max(0, суурь + n + p × Обьём), гүйцэтгэл = обьём ÷ Обьём; Обьёмгүй мөрд хувь = act + p. `neg` туг ба түүхий утга хадгална.
- Хуучин «abs» (`cellObyem` 1130 / `cellPct` 1124, `"%50"`) — зөвхөн хуучин ноорог, илгээлтэд; хуучин нүд `=` угтвартай.

### Өдрийн обьём
- `dayObyem(cum, base)` (sheetFrame.ts:717) = round6(cum − base); цэвэрлэсэн нүд → −base.
- `frameBase` (728) / `obyemPrior`: нэг өдөр хоёр дахь удаа бичихэд суурь нь ЗӨВХӨН өмнөх өдрүүдийн хуримтлал.

### Обьёмын илүүдэл (2026-12-08)
- Хэрэглэгчийн дүрэм: төлөвлөсөн 100, бөглөсөн 120 бол өгөгдөлд 100 + илүүдэл 20. Илүүдэл «Төлбөрийн акт (IPC)»-ийн гүйцэтгэлийн үнэд ОРНО.
- Багана: блоктой хуудсанд `f<цуваа>_<блок>_obyem_iluu` (10 хүснэгт, 121 блок), блокгүй хуудсанд мөрийн `obyem_iluu` (54 хүснэгт; 2026-12-08-нд нэмэгдсэн). Багана байхгүй блокт салгахгүй, хуучин ёсоор. `resolveSchema` → `Schema.iluu`.
- Бичих: `buildFrame` → `splitIluu(cum, base, vol)` (sheetFrame.ts) — өдрийн ажлыг мөрийн «Обьём»-д багтсан хэсэг (`obyem`) ба давсан хэсэг (`obyem_iluu`) болгон салгана; хоёрын нийлбэр = `dayObyem`. Бууруулсан засвар эхлээд илүүдлээс хасагдана. Илүүдэл 0 бол хоосон нүд. `obyem_sum` = блокийн `obyem` баганад бичсэн утгуудын нийлбэр.
- Унших: `obWithIluu` (bagtsSheet.ts) — `priorObyem`, `loadRows` хоёрыг нэмж хуримтлал болгоно; `loadRows`-д обьёмын багана хүссэн бол илүүдлийн багана автоматаар татагдана. Иймээс санах ойн хуримтлал, хувь, шар туг `actOver`, IPC урьдын адил бүх бөглөсөн обьёмоор.
- Харуулах: «Гүйцэтгэл бөглөх»-ийн нүдэнд хэтэрсэн үед «Илүүдэл N» (хуримтлал − мөрийн «Обьём»).
- Хязгаар: 2026-12-08-аас өмнөх жаазуудын давсан хэсэг `obyem` баганадаа хэвээр (шилжүүлээгүй) — нийлбэр зөв, зөвхөн салгалт байхгүй. `frameRepair.carrySameDay` (хойш огноотой, ижил өдрийн жааз) нэмэлтийг `obyem`-д нэмдэг — нийлбэр зөв, салгалт ойролцоо.

### Үлдэгдэл
- `remainOf` = Обьём − архив − хяналтад − ноорог; Обьём ≤ 0 бол null (null ≠ 0).

### Архивын хүрээ (`buildFrame`, sheetFrame.ts:765)
- Бүх талбарыг хуулж эхэлнэ; блок бүрт гүйцэтгэл = `actAgg`, төлөвлөгөө, обьём = `dayObyem`, огноо (бүлгийн нэгтгэсэн огноо → null).
- Бодит эхэлсэн огноо автомат: ажил > 0 болсон анхны өдөр (өмнө нь 0 байсан); бодит дууссан: хуримтлал ≥ Обьём × (1 − 1e-9) болсон өдөр.
- Мөнгөн дүн = H; C, D жин зөвхөн хоосон бол; `des_dugaar` дутуу бол нэмнэ; `gun` = гүн; `шинэчлэгдсэн_огноо` зөвхөн эхний мөрд; `buglusun_ognoo` = fillMs бүх мөрд.

### Илгээлтийн давхарлалт (`overlaySubmission`, sheetFrame.ts:522)
- Блокыг нэрээр тулгана (`alignBlocks` 469); oid-ыг мөрийн түлхүүр + давталтын дугаараар (`rowOccOf` 177 → [oid, k, n]) шинэ хүрээ рүү шилжүүлнэ (`mapOldOids` 208, `moveKeys` 298).
- Шинэ мөрийг эцэгтэй нь (`insertAdds` 92, `parentOf`) байрлуулна; байрлуулж чадаагүй (`unmoved`) бол батлахыг хориглоно; сөрөг болсон нүд `negKeys` (`describeNegCells` 359).
- `staleSubmissionKeys` (658), `laterAsOf` (500) — хуучирсан түлхүүр, огноо.

### Ноорогийн нийлүүлэлт (`mergeDrafts`, draft.ts:483)
- Нүд бүрээр шинэ нь ялна (`byAt`); устгалын tombstone `del` (`DEL_TTL_MS` 7 хоног); баримт `rcpt` [түлхүүр, агшин, илгээсэн утга, илгээсэн агшин] → `rcptApply` (166) илгээсэн хэсгийг хасна; `hold`, `tgt`, `marks` [нэр, 1/0, дараалал, агшин], `asOfAt`, `datesB`, `frameSeenAt`, `bld`.
- Локал TTL 3 хоног (`LOCAL_DRAFT_TTL_MS` 377), алсын ноорог хугацаагүй; JSON горимд хэмжээний дээд 80 000 тэмдэгт, мөрийн горимд хязгааргүй.
- Цаг: HLC маягийн `stamp` (useDraftSync.ts:186) — серверийн цагаар (`serverNow`).

### Мөрийн горим (191, 2026-10-26)
- Ноорог = мөр бүр нэг ажил/огноо (`mur_turul`: `tolgoi`, `ajil`, `barimt`, `oroltsogch`, `ustgal`, …), баганын нэр эх хуудасных (draftRows.ts:15).
- Баганын бүлэг (`groupsOf`, 148) = нийлүүлэлтийн нэгж: гүйцэтгэлд [обьём, гүйцэтгэл, нийт], [эхлэх], [дуусах], [баримт], [төлөв].
- `diffRows` (294) зөвхөн өөрчлөгдсөн бүлгийг илгээнэ; хүсээгүй мөрийг хоосолно; хоосон мөр 7 хоногоос хуучин бол устгана (`GC_MAX` 2000). Давхардсан мөр — `mergeDupes` (244), бага OBJECTID үлдэнэ.
- `rowsReady()` — 191-д шаардлагатай 42 багана бүрэн бол «rows», эс бөгөөс «blob» (JSON).

### Эрх ба төлөв
- unrestricted = нэвтрэлт унтраалттай эсвэл супер хэрэглэгч; захирал — зөвхөн харна; `bagtsScope`, `isViewOnly(company)`.
- `permPerf` = `scopeHas(bagtsFor(user,'company'), group)`; `reviewLock` (өөр өдрийн илгээлт хяналтад) → `canPerf = false`.
- Хяналт: 7 шат (`STAGE_ORDER`: company + 6 хянах шат `REVIEW_STAGES`, hyanalt.ts:136–139).
- Илгээлтийн төлөв: ноорог → илгээлт (191) → хяналт (183) → батлагдсан → архивын хүрээ; буцаавал гүйцэтгэгч засаж дахин илгээнэ.

### «Үлдэгдлийг бүрэн бөглөх» ба бөглөсөн горим (2026-12-08)

- Обьёмын нүд нээлттэй, үлдэгдэл (Обьём − архив − хяналтад) > 0 үед оролтын доор «Үлдэгдлийг бүрэн бөглөх» товч гарна. Дарахад систем үлдэгдлийг бүтэн нарийвчлалаар нэмэлт болгон бичнэ (`useCellEdit.remainFill` → `commit`) — хуримтлал мөрийн «Обьём»-той тэнцэнэ.
- Бөглөсөн горим жааз бичихэд өгөгдөлд хадгалагдана (`sheetFrame.fillModeOf`, багана `f<цуваа>_<блок>_boglosn_gorim`): тэр өдрийн бөглөлтөөр хуримтлал = «Обьём» бол `buren`, бусад бөглөлт `garaar`; тэр өдөр бөглөөгүй нүдэнд өмнөх утга хэвээр. Нүдэнд «✓ бүрэн» / «✎ гараар» тэмдэг хадгалсан утгаар гарна.
- Багана: блоктой 10 хүснэгтэд блок бүрийн `f<цуваа>_<блок>_boglosn_gorim` (121 блок), блокгүй 54 хүснэгтэд мөрийн `boglosn_gorim` (2026-12-09-нд нэмэгдсэн). 64 хүснэгт бүгдэд горим хадгалагдана.
- Обьёмоос давж бөглөхийг хориглоогүй (CLAUDE.md 8) — давсан хэсэг «Илүүдэл» болно.

## Бичих зам ба эрх
| Юу | Хаана | Хамгаалалт |
|---|---|---|
| Локал ноорог | localStorage `selbe-fillnew-draft:<багц>`, `selbe-fillnew-inflight:<багц>` | — |
| Алсын ноорог (JSON) | 191, `dkey = <багц>` (`saveRemoteDraft`) | `draftWriteLocked` (нэвтэрсэн эсэх), `expectAt` + бичсэний дараа шалгалт |
| Алсын ноорог (мөр) | 191, `dkey = n:<багц>` (`perfSave`, draftRowsRemote.ts:817) | ЗӨВХӨН `draftWriteLocked`; `expectAt`-ыг fillStore.ts:62 тусдаа `perfReadAt`-аар шалгана |
| Хуудас хаагдахад | `perfBeacon` (844) — keepalive, зөвхөн өөрийн сүүлийн нүд, 56 000 байт хүртэл | `draftWriteLocked` |
| Илгээлт | 191, `sub|<багц>|<өдөр>` (`saveSubmission`, submission.ts:1173) | нэвтэрсэн нэр = payload.user, `companyDeny(group)`, `reviewLockDeny`, `expectAt`, хэмжээ |
| Хяналтын мөр | 183 (`submitForReview`) | 07-д |
| Архивын хүрээ | багцын хуудас (`applyAdds` 500-аар, `rollbackOnFailure: true`) | `requireWriter()` (writeGuard.ts:24) |
| Обьём өөрчлөх | 193 (useObyem) | `obyemEdit` / `obyemApprove` capability, `obyemScope` |
| Цэвэрлэгээ | `gcAllDrafts` (draftRowsRemote.ts:871) ← tools/draft-gc.mjs | `--write`-гүй бол зөвхөн тоолно |
| Excel гаргалт | хөтөч | зөвхөн unrestricted |

Бүх «эрх» дэлгэц ба хөтөч дээр шалгагдана; сервер талд зөвхөн ArcGIS токены эрх.

## Тест
| Файл | Юуг батална |
|---|---|
| src/modules/sheet/draft.check.mjs | Ноорогийн бүтэн байдал: `mergeDrafts`, баримт, tombstone, TTL |
| src/modules/sheet/shareDraft.check.mjs | Нэг багц дээр олон аккаунт зэрэг бөглөх (279 шалгалт): нүдний нийлүүлэлт, «Дуусгасан», оролцогч |
| src/modules/sheet/fill/fillRows.check.mjs | 191-ийн мөрийн горим хуурамч Enterprise дээр (`draftRows.fake.mjs`): нэмэлт, сөрөг, хувь, `%0`, огноо, null ≠ 0 |
| src/lib/draftRows.check.mjs | `perfToRows` ↔ `perfFromRows` эргэлт, баганын нэр, бүлгийн агшин |
| src/lib/draftRemote.check.mjs | JSON ноорогийн `expectAt`, давхардал устгах |
| src/lib/submission.check.mjs | Илгээлтийн хадгалалт, нийлүүлэлт, `findNonce`, эвдэрсэн илгээлт устахгүй |
| src/modules/sheet/sheetFrame.check.mjs | oid шилжилт, давхарлалт, сөрөг нүд, `buildFrame` |
| src/modules/sheet/frame.check.mjs | Архивын хүрээ таслах дүрэм (500-аар бичих үеийн хагас хүрээ) |
| src/modules/sheet/perDay.check.mjs | Хүрээ зөвхөн тухайн өдрийн ажлыг хадгална: `priorObyem`, `dayObyem`, цэвэрлэсэн нүд −base |
| src/modules/sheet/obyem.check.mjs, pct.check.mjs | Обьём ↔ хувь горимын нүдний дүрэм |
| src/modules/sheet/blokgui.check.mjs | Блокгүй (синтетик) багцын гэрээ |
| src/modules/sheet/gun.check.mjs | `gun` ба `TREES`-ийн нийцэл (амьд өгөгдөл) |
| src/modules/sheet/paste.check.mjs, negj.check.mjs | Буулгалт; нэгжийн хамралт (амьд) |
| src/modules/sheet/cellEdit.ui.check.mjs, fillNotices.ui.check.mjs, fillExtras.check.mjs | Нүдний асуулт-баталгаа, мэдэгдэл, `remainOf` |
| src/modules/sheet/sheet.xlsx.check.mjs, sheetRows.check.mjs | Excel гаргалт; урт хэлбэрийн уншилт (`bagts` = `pkg.group`) |
| src/modules/sheet/iluu.check.mjs | Обьёмын илүүдэл: баганыг таних, `splitIluu`, жаазанд салгаж бичих, уншихдаа буцааж нэмэх, IPC бүх обьёмоор |
| src/lib/frameRepair.check.mjs, histGain.check.mjs | Бөглөсөн өдрөөр архивлах; түүхийн өсөлт |

`useRows.ts`-ийн хайлт (`normQuery`, `matchKeep`)-д тест алга.

## Олдсон асуудал
1. ~~ЗАСАГДСАН 2026-12-09~~ `src/modules/sheet/fill/useRows.ts:67` — `normQuery`-д `.replace(/s+/g, " ")` буруу (латин «s» үсгийг зайгаар солиод, илүү зайг нэгтгэдэггүй); `.replace(/\s+/g, " ")` байх ёстой. Үр дагавар: «Гүйцэтгэл бөглөх»-ийн хайлтад давхар зайтай нэр таарахгүй, «s»-тэй латин хайлт гажина — итгэл: баттай.
2. ~~ЗАСАГДСАН 2026-12-09~~ `src/lib/draftRowsRemote.ts:818` — мөрийн горимын ноорог бичих `perfSave` зөвхөн `draftWriteLocked` (нэвтэрсэн эсэх) шалгадаг; ижил файлын хуваарийн ноорогт 2026-11-20-нд `planWriteDenied` (453) нэмсэн шиг тухайн багцын гүйцэтгэгчийн эрх (`companyDeny(group)` эсвэл `permPerf`) шалгах ёстой. Одоо зөвхөн харах эрхтэй хэрэглэгч функцийг шууд дуудаж аль ч багцын «Гүйцэтгэл бөглөх» ноорогийг хоосолж чадна — итгэл: баттай (кодын хувьд), нөлөө — магадгүй.
3. ~~ЗАСАГДСАН 2026-12-09~~ `src/modules/sheet/sheetFrame.ts:824` — `a[sc.act[b]] = c[i].actAgg[b]` нь 1-ээр хязгаарласан утга (`clamp1`, bagtsSheet.ts:1074) бичдэг, харин 818–823-ын тайлбар «1-ээс давсан утга түүхийгээрээ үлдэх ёстой» гэнэ. Обьёмгүй, хувиар бөглөдөг мөрд архивын хүрээнд 100%-иас дээш бодит хувь алдагдана; `c[i].act[b]` бичих эсвэл тайлбарыг засах ёстой — итгэл: магадгүй (аль нь зорилго болохыг шалгах).
4. ~~ЗАСАГДСАН 2026-12-09~~ `tools/frames-per-day.mjs:24`, `:48` — амьд хүснэгтэд (`applyEdits`, Guitsetgel_talbe / 185 «Төлбөрийн акт (IPC)» ба бөглөх хуудсууд) AGOL-ийн нийтийн түлхүүр (`AGOL_SELBE_PUBLIC_KEY`)-ээр, нөөцлөлгүй бичдэг — дүрэм 22, 24 зөрчинө; хэрэглэгчийн өгсөн токеноор, эхлээд `../Selbe_db-tezu-backups/` руу нөөцөлж бичих ёстой. Мөн `E:/Selbe_db/.env.development.local` гэсэн үнэмлэхүй зам — итгэл: баттай.
5. ~~ЗАСАГДСАН 2026-12-09~~ `src/modules/sheet/FillNew.tsx:1357–1359` — буцаасан илгээлтийг засаж байх үед өөр хүн илгээвэл «таны дэлгэц шинэчлэгдлээ» гэж мэдэгддэг ч `rows`-ийг шинэчлэлгүй `return` хийдэг (зөвхөн `reloadHy`). «Хяналтын мэдээлэл шинэчлэгдлээ» гэх эсвэл мөрийг шинэчлэх ёстой — итгэл: магадгүй.
6. ~~ЗАСАГДСАН 2026-12-09~~ `src/modules/sheet/FillNew.tsx:1585` — `pullNow` нь `'fail'` (алсын ноорог уншиж чадаагүй) буцаавал илгээлт үргэлжилнэ; зөвхөн `'changed'` үед зогсдог. Хамтран бөглөгчийн сүүлийн нүд илгээлтэд орохгүй үлдэж болно; `'fail'` үед ч анхааруулж зогсох ёстой — итгэл: магадгүй (`act.at > staged.at` шалгалт хэсэгчлэн хамгаална).
7. ~~ШИЙДВЭРЭЭР ХЭВЭЭР 2026-12-09~~ `src/lib/fillStore.ts:62–67` — мөрийн горимд `expectAt`-ыг `perfReadAt` → `perfSave` гэсэн хоёр тусдаа хүсэлтээр шалгадаг (атом биш); хооронд өөр бичигч орж болно. `writeDiff` зөвхөн өөрчлөгдсөн бүлгийг илгээдэг тул хохирол нэг бүлгээр хязгаарлагдана — итгэл: магадгүй, бага.
8. ~~ЗАСАГДСАН 2026-12-09~~ `src/modules/sheet/fill/draft.ts:360` — локал ноорогийн түлхүүр `selbe-fillnew-draft:<багц>` хэрэглэгчийг агуулдаггүй; нэг компьютер дээр өөр аккаунтаар нэвтэрвэл өмнөх хэрэглэгчийн ноорог шинэ хэрэглэгчийн ноорогтой нийлнэ (`by`/`mine` хэсэгчлэн ялгана). Түлхүүрт хэрэглэгч нэмэх ёстой — итгэл: магадгүй.
9. ~~ЗАСАГДСАН 2026-12-09~~ `src/modules/sheet/sheetFrame.ts:6` — тайлбарт «4 шатны хяналт» буруу; одоо 7 шат (`STAGE_ORDER`, hyanalt.ts:136) — итгэл: баттай (зөвхөн тайлбар).
10. ~~ЗАСАГДСАН 2026-12-09~~ `src/modules/sheet/bagts.trees.ts:278` — «Bagts_10 — 850 мөр» тайлбар `b63` (280)-ийн дээр байна; `b10` (324)-ийн дээр байх ёстой — итгэл: баттай (зөвхөн тайлбар).
11. ~~ЗАСАГДСАН 2026-12-09~~ `src/modules/sheet/bagtsSheet.ts:1827–1833` — `applyAdds` амжилттай мөрийн objectId-ыг `written`-д `bad` шалгахаас ӨМНӨ нэмдэг; `rollbackOnFailure: true` үед сервер буцаасан (rollback) мөрийн oid `written`-д үлдэж, дуудагч байхгүй oid-ыг цэвэрлэх гэж оролдож болно; `bad` шалгасны дараа нэмэх ёстой — итгэл: магадгүй, бага.

## Засварын түүх
- 2026-12-07 — src/modules/UyShatOruulah.tsx, uyShat.module.css — «Сонгон шалгаруулалт», «Зөвшөөрөл оруулах»: бөглөдөг багана «Оруулсан явц, %», системийн бодсон багана «Тооцсон явц» гэж ялгасан (урьд «Явц, %» / «Явц»); хүснэгтийн доор 64px зай — «Туслах» товч сүүлийн мөрийг халхлахгүй.
- 2026-12-07 — src/modules/DulaanOgnoo.tsx — огнооны оролт хөтчийн хэлээр («mm/dd/yyyy») харагддаг `type="date"`-ээс порталын нийтлэг «YYYY-MM-DD» бичвэрийн оролт руу шилжсэн.
- 2026-12-08 — src/modules/sheet/bagts.pkg.ts, bagtsSheet.ts, sheetFrame.ts, fill/FillRows.tsx, iluu.check.mjs, src/i18n/en.ts — обьёмын илүүдэл: мөрийн «Обьём»-оос давсан хэсэг `…_obyem_iluu` баганад тусдаа хадгалагдаж, уншихдаа буцааж нэмэгдэнэ; «Гүйцэтгэл бөглөх»-д «Илүүдэл N» харагдана.
- 2026-12-08 — src/modules/sheet/bagts.pkg.ts, sheetFrame.ts, fill/useCellEdit.ts, fill/FillRows.tsx, FillNew.tsx, iluu.check.mjs — «Үлдэгдлийг бүрэн бөглөх» товч; бөглөсөн горим (`buren` / `garaar`) жааз бичихэд `…_boglosn_gorim` баганад хадгалагдана. Мөн milestone-ийн 12 багана `Schema.f.ms` / `f.bms`-д танигдана (тайлбар: 05-huvaari.md).
- 2026-12-08 — src/modules/sheet/fill/FillRows.tsx, sheet.module.css — обьёмын нүдний товч «✓ Бүрэн +<хэмжээ>» (нарийн нүдэнд багтана; бүтэн нэр ба тайлбар tooltip-д), «Илүүдэл +<хэмжээ>», «✓ бүрэн» ногоон / «✎ гараар» саарал — загвар нь CSS ангид (`fillFull`, `modeFull`, `modeManual`, `cellSub`).
- 2026-12-09 — амьд өгөгдөл — блокгүй 54 хүснэгтэд `boglosn_gorim` (текст, 10) багана нэмэгдсэн; код 54/54-т танина. Тайлбарын «Хязгаар» мөр шинэчлэгдсэн.
- 2026-12-09 — src/lib/draftRowsRemote.ts — №2: «Гүйцэтгэл бөглөх» ноорогт зөвхөн тэр багцад урсгалын аль нэг шатанд томилогдсон, «Зөвхөн харна» биш хүн бичнэ (`perfWriteDenied`); бусдын ноорог зөвхөн хөтчид үлдэнэ.
- 2026-12-09 — src/modules/sheet/sheetFrame.ts — №3: архивт 1-ээр хязгаарласан хувь бичих нь зорилго; тайлбарыг кодтой тааруулав (ажиллагаа өөрчлөгдөөгүй).
- 2026-12-09 — src/modules/sheet/FillNew.tsx — №5: буцаасан илгээлтийг засах үед өөр хүн илгээвэл «… илгээв — хяналтын мэдээлэл шинэчлэгдлээ, таны засвар хэвээр» гэж үнэнээр мэдэгдэнэ.
- 2026-12-09 — src/modules/sheet/FillNew.tsx — №6: илгээхийн өмнө хамтран бөглөгчийн ноорог уншигдаагүй бол асууна; «Үргэлжлүүлэх» дарвал л илгээнэ.
- 2026-12-09 — шийдвэр — №7: ArcGIS хүснэгт «уншаад бичих»-ийг нэг үйлдлээр хийх боломжгүй; одоогийн шалгалт ба зөвхөн өөрчлөгдсөн бүлгийг бичих дүрэм хэвээр. Код өөрчлөгдөөгүй.
- 2026-12-09 — src/modules/sheet/fill/draft.ts — №8: хөтчийн ноорогийн түлхүүрт хэрэглэгч орсон (`selbe-fillnew-draft:<хэрэглэгч>:<багц>`); хуучин түлхүүрийн илгээгдээгүй ноорог л шилжинэ, бусад нь устна.
- 2026-12-09 — src/modules/sheet/bagtsSheet.ts — №11: мөр нэмэхэд сервер буцаасан мөрийн дугаар «бичигдсэн» жагсаалтад орохгүй (алдааг эхэлж шалгана).
- 2026-12-09 — src/modules/sheet/fill/useRows.ts — №1: «Гүйцэтгэл бөглөх»-ийн хайлт давхар зайг нэгтгэнэ, латин «s»-ийг гажуулахгүй.
- 2026-12-09 — tools/frames-per-day.mjs — №4: админ токеноор (`ARCGIS_ADMIN_TOKEN`, репогийн `.env.development.local`) бичнэ; бичихийн өмнө хөндөх хүснэгтүүдийг `../Selbe_db-tezu-backups/` руу нөөцөлнө; үнэмлэхүй зам хасагдсан.
- 2026-12-09 — src/modules/sheet/sheetFrame.ts — №9: «7 шатны хяналт», ноорог хүснэгт Guitsetgel_talbe / 191.
- 2026-12-09 — src/modules/sheet/bagts.trees.ts — №10: «Bagts_10 — 850 мөр» тайлбарыг `b10`-ийн дээр шилжүүлэв.
