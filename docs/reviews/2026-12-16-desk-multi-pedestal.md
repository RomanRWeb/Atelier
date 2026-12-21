# Ревью: несколько тумб, вкладки, батчинг и фикс перекраски

- **Дата:** 16 декабря 2026
- **Диапазон ревью:** незакоммиченные изменения после `94d08db`: `git diff -- src e2e/visual.spec.ts package.json AGENTS.md README.md STATUS.md CASE_STUDY.md` и новые файлы `src/lib/desk/pedestalRows.ts`, `src/lib/desk/pedestalRows.test.ts`, `src/lib/desk/pedestalGeometry.ts`, `src/lib/desk/pedestalGeometry.test.ts`
- **Автор ревью:** `reviewer` (read-only субагент, чистый контекст)

---

### Summary

Ревьюились незакоммиченные изменения после `94d08db` (диапазон `git diff -- src e2e/visual.spec.ts package.json AGENTS.md README.md STATUS.md CASE_STUDY.md` и новые `pedestalRows.ts`, `pedestalRows.test.ts`, `pedestalGeometry.ts`, `pedestalGeometry.test.ts`): секции/подвес/ручной разворот, несколько тумб и лимит 2+крылья, стек `parkedPedestals`, новый URL `peds=N&p1x=...`, взаимные зоны/пересечения тумб, общий материал фасадов и батчинг на 4 `InstancedMesh`. Логика валидатора, стека парковки, геометрии и строк в целом корректна и покрыта unit/e2e-тестами; `lint`, `tsc`, `test:unit` (183 теста) и asset-бюджет зелёные, draw calls сокращены до 4 инстанс-батчей, новых `useFrame`-аллокаций нет, disposal геометрий/материалов присутствует. Найдено 5 замечаний: critical — 0, high — 0, medium — 1, low — 4 (все — round-trip URL, пересоздание `InstancedMesh` при смене `material`/`count`, инвариант `setSnapshot` и лишние обновления состояния на no-op).

### Findings

| Severity | Location | Problem | Fix |
| --- | --- | --- | --- |
| medium | `src/lib/desk/url.ts:425-430` | `buildDeskSearch` пишет `p1gap` только при `pedestal.suspended`, а `readPedestal` (`url.ts:141-145`) читает и сохраняет `floorGap` всегда. При этом `setPedestalSuspended(false)` (`src/store/useDeskConfig.ts:526-539`) не сбрасывает `floorGap`: пользователь может в подвесе поставить отступ 300, вернуть напольную установку, перезагрузиться — и получить 200, тогда как до перезагрузки в сторе было 300 (при следующем включении подвеса секции пересчитаются иначе). Round-trip `?peds=1&p1gap=300` без `susp=1` также нестабилен. | Либо писать `gap`, если `floorGap !== PEDESTAL_DIMS.defaultFloorGapMm` независимо от `suspended` (вынести из `if (pedestal.suspended)`), либо сбрасывать `floorGap` к `defaultFloorGapMm` в `setPedestalSuspended(false)` (и в `readPedestal` игнорировать `gap` без `susp=1`). Добавить unit-тест round-trip для обоих случаев. |
| low | `src/lib/desk/url.ts:433-435`, `url.ts:261-264`, `url.ts:342-354` | `parseDeskSnapshot` принимает `pm` даже без тумб (`snapshot.pedestalFacadeMaterial = "walnut"`), но `buildDeskSearch` сериализует `pm` только внутри `if (snapshot.pedestals.length > 0)`, а `isDefault` не учитывает `pedestalFacadeMaterial`. Для `?pm=walnut` (или состояния после удаления последней тумбы с выбранным материалом фасадов) `parseDeskSnapshot(buildDeskSearch(snapshot))` теряет материал и возвращает `null`. | Согласовать стороны: либо читать/учитывать `pm` только при наличии тумб (и тогда обнулять `pedestalFacadeMaterial` при пустом списке в сторe), либо сериализовать `pm` вне блока тумб и включить его в проверку `isDefault`. Покрыть round-trip тестом `pm` без `peds`. |
| low | `src/components/desk/DeskScene.tsx:77-95` | Заявленный фикс пересоздания `InstancedMesh` при смене материала не устраняет само пересоздание: `material` (и `count`) входят в `args` (`useMemo` на строках 77-80), поэтому смена `pedestalMaterial` при выборе материала фасадов или изменение числа инстансов меняет `args`, R3F пересоздаёт `instancedMesh` (и вызывает `dispose()` старого объекта, включая `instanceMatrix`), после чего `useLayoutEffect` (82-93) заново проставляет матрицы. Функционально работает и матрицы не теряются, но на каждый клик по свотчу фасадов аллоцируются новый `InstancedMesh` и GPU-буфер. | Передавать `geometry`/`material` пропсами (`<instancedMesh args={[undefined, undefined, capacity]} geometry={geometry} material={material} ...>`), а `count` менять через `mesh.count`/ref, оставив `args` стабильным (или как минимум убрать `material` из `args` и передать `material={material}`); `useLayoutEffect` оставить для обновления матриц при изменении `matrices`/`count`. |
| low | `src/store/useDeskConfig.ts:594-620` | `setSnapshot` устанавливает `pedestals` напрямую, без `finish`/`getPedestalLimit`/`resolvePedestalList` — в отличие от `addPedestal` (`416-417`) и `finish` (`199-230`). Для URL путь безопасен (`parseDeskSnapshot` уже клампит и резолвит), но как публичный экшен стор может принять снимок с числом тумб больше лимита или с невалидными позициями, нарушая инвариант `pedestals.length <= getPedestalLimit(wings)`. | Прогонять снимок через тот же инвариант: обрезать/парковать лишние тумбы по `getPedestalLimit(snapshot.wings)` или вызывать `finish` после присвоения новых `id`; добавить unit-тест с `setSnapshot` и превышением лимита. |
| low | `src/store/useDeskConfig.ts:169-181`, `useDeskConfig.ts:474-475`, `useDeskConfig.ts:554-593` | `updateActive` всегда возвращает новый массив `pedestals` и новый объект для активной тумбы, даже если апдейтер вернул тот же элемент (`setPedestalHandle` с тем же значением, `setRowKind`/`setRowHeight`/`addRow`/`removeRow` на границах, повторный клик по активной ручке). Это приводит к лишним ререндерам, пересчёту `batches`/`legs` в `DeskScene` и запуску URL-sync эффекта без изменения состояния. | В `updateActive` возвращать `{}` (или исходный `state.pedestals`), если `updater(item) === item`; в `setPedestalHandle` и row-сеттерах сравнивать результат/`Object.keys(patch).length > 0`, как уже сделано в `setPedestalWidth/Depth` (`461-472`). |

Проверено и проблем не найдено:
- Валидатор нескольких тумб (`pedestal.ts:515-638`): взаимные проверки `rect`/`frontZone` против других тумб, ног и панелей корректны, касание стен допускается (`gap=0`), перекрытие зон двух тумб не требуется (зона — свободное пространство).
- `parkedPedestals` (`useDeskConfig.ts:188-251`): обратный порядок стека, смена активной вкладки при парковке и восстановление при возврате крыла корректны и покрыты тестами.
- `pedestalRows.ts` и `pedestalGeometry.ts`: распределение высот (шаг 10, минимум 100, лимит 5, 660/720-gap), фасады/полки/ручки/подвес и ориентация матриц в `DeskScene.tsx:327-405` (yaw + цилиндр кнопки) согласованы; disposal `boxGeometry`/`cylinderGeometry`/материалов есть (`DeskScene.tsx:176,189,205,217,225-231`).
- Батчинг: 4 `InstancedMesh` вместо мешей по секциям/тумбам, draw calls в бюджете ≤80, `useFrame` не добавлен.

### Checks

- `lint`: `npm run lint` — успешно, ошибок нет.
- `tsc`: `npx tsc --noEmit` — успешно, ошибок нет.
- `unit`: `npm run test:unit` — 13 файлов, 183 теста, все прошли.
- assets: `node .opencode/skills/threejs-conventions/scripts/check-assets.mjs` — `armchair.glb` 0.28 MB (сцена 2.50 MB, модель 1.50 MB), статус `ok`; новые ассеты не добавлялись. PNG-снапшоты бинарные, детально не разбирались; e2e-сценарии на новые состояния (секции/дверцы/полки, подвес, ручной разворот, пара тумб и перекраска, вкладки, парковка при снятии крыла, drag/keyboard) присутствуют в `e2e/visual.spec.ts`.

### Verdict

`fix-before-merge` — блокирующих багов и нарушений бюджетов нет, но medium-баг round-trip `p1gap` у напольной тумбы (потеря пользовательского отступа после перезагрузки) и low-несогласованность `pm`/пересоздание `InstancedMesh` стоит поправить до мержа.
