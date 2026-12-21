# Review — планы схемы и тумба

- **Дата:** 2026-12-15
- **Диапазон:** `973a89c..HEAD` (коммит `bf74d9d`)
- **Автор:** `reviewer` (read-only subagent)

> Отчёт сохранён без изменений. Разбор и статус правок — в конце файла.

### Summary

Проверен ревью по `bf74d9d` — переключатель планов схемы (Размеры / Углы / Тумба) и встроенная тумба на трёх ящиках. Общий вывод: базовая архитектура (валидатор, store-хелпер `finish`, URL-сериализация, 3D-геометрия тумбы) выстроена аккуратно, бюджеты по draw calls/ассетам соблюдены, но есть регрессия в определении угла прямоугольной столешницы, а также пробелы в валидаторе скруглений и cleanup drag-состояния. Находок: 1 high, 2 medium, 2 low.

### Findings

| Severity | Location | Problem | Fix |
| --- | --- | --- | --- |
| high | `src/lib/desk/outline.ts:113-119` | Для прямоугольного стола (`left=null, right=null`) в ветке `else` создаётся угол с `id: "main-front-right"` вместо `"front-right"`. Из-за этого `getDeskCornerPoints(rect)` не содержит `front-right`, маркер угла на схеме получает id `main-front-right` и клик по нему отклоняется `isCornerAllowed`, `buildDeskOutline`/`getCornerHighlights` игнорируют `front-right` при скруглении, а `getDeskPanelBoxes` при этом режет боковину по `front-right` — геометрия столешницы, панели и цена расходятся. По статическому разбору это также ломает существующий unit-тест `validatePedestal respects rounded top corners` (ожидает `outside` для `rc=front-right`, но получает острый прямоугольник) и e2e-клик по переднему правому углу. Фрагмент: `points.push({ id: "main-front-right", ... point: [halfW, mainFrontY] })`. | Разделить случай левого крыла и прямоугольника: `} else if (left) { points.push({ id: "main-front-right", group: "outer", point: [halfW, mainFrontY] }); } else { points.push({ id: "front-right", group: "outer", point: [halfW, mainFrontY] }); }`. Добавить unit-тест на ids углов прямоугольника. |
| medium | `src/lib/desk/pedestal.ts:29-36, 51-71, 100-105`; `src/store/useDeskConfig.ts:102-120`; `src/lib/desk/url.ts:228-251`; `src/components/desk/DeskDiagram.tsx:234-241`; `src/components/desk/DeskConfigurator.tsx:228-244` | `PedestalScene` не содержит `innerRadius`, а `getTopPolygonMm` жёстко передаёт `innerRadiusMm: 0`. При этом 3D-геометрия (`DeskScene` → `createDeskTopGeometry`) и схема (`DeskDiagram` → `buildDeskOutline`) используют реальный `innerRadius`. Для L/П-столов с выбранным внутренним углом валидатор проверяет контур без внутренней галтели, тогда как на схеме и в 3D столешница больше (галтель заполняет нишу). В итоге тумбу рядом с внутренним углом схема рисует внутри столешницы, а валидатор отклоняет (`outside`) — рассинхрон валидации, схемы и 3D. | Добавить `innerRadiusMm` в `PedestalScene`, пробрасывать `state.innerRadius` из store/URL/`DeskDiagram`/`DeskConfigurator` и передавать его в `buildDeskOutline` вместо `0`; обновить хелпер `scene()` в тестах и добавить тест на L/П с `inner-left`/`inner-right`. |
| medium | `src/components/desk/DeskDiagram.tsx:243-245, 286-340, 813-830` | Состояние drag (`dragOffset`, `dragPreviewRef`, `dragPreview`) очищается только в `pointerup`/`pointercancel`. Если во время перетаскивания переключить план/выключить тумбу/размонтировать компонент или браузер потеряет pointer capture (`lostpointercapture`), `dragOffset.current` и `dragPreview` остаются ненулевыми: при возврате на вкладку «Тумба» показывается застывший preview вместо позиции из store, а последующий `pointermove` над кнопкой (уже без зажатой кнопки) продолжает двигать тумбу. Также нет проверки основной кнопки (`event.button`) и `preventDefault` на `pointerdown` мешает фокусу с мыши. | Добавить cleanup в `useEffect` при размонтировании и при `plan !== "cabinet"`/`!pedestalEnabled` (сброс refs и `setDragPreview(null)`), обработчик `onLostPointerCapture`, проверку `event.button !== 0` в `pointerdown`; при необходимости слушать `pointerup` на `window`. |
| low | `src/components/desk/DeskConfigurator.tsx:565-589, 617-622` | Вкладки имеют `aria-controls={`plan-panel-${id}`}`, но в DOM рендерится только активная панель с `id={`plan-panel-${plan}`}`. У неактивных вкладок `aria-controls` ссылается на несуществующие элементы, что нарушает связь tab/tabpanel для скринридеров. Кроме того, tabpanel без `tabIndex={0}` недоступен для фокуса с клавиатуры, если внутри нет фокусируемых элементов. | Либо рендерить все три панели с `hidden` и стабильными `id`, либо использовать один стабильный `id` панели и обновлять `aria-labelledby`; добавить `tabIndex={0}` на активную tabpanel. |
| low | `src/lib/desk/pedestal.test.ts`; `src/lib/desk/url.test.ts`; `src/store/useDeskConfig.test.ts`; `e2e/visual.spec.ts:289-356` | Новые состояния покрыты не полностью: нет unit-тестов на препятствия `wing-panels`, на валидацию L/П со скруглёнными (в т.ч. внутренними) углами, на `finish` при смене `support`/крыльев/`rounding`; e2e проверяет только клавиатурное перемещение тумбы, но не pointer-drag (координатная конверсия и pointer capture) и не навигацию по вкладкам стрелками. | Добавить unit-тесты для `getObstacles` с `wingPanelLeft/Right`, для `resolvePedestalPosition` при смене формы/опоры/скругления; e2e-тест drag тумбы мышью (валидный и невалидный сброс) и тест `ArrowRight`/`ArrowLeft` на `role="tab"` с проверкой фокуса. |

### Checks

- `lint`: не запускался (по условию задачи уже зелёный; shell недоступен)
- `tsc`: не запускался (по условию задачи уже зелёный)
- `unit`: не запускался (по условию 128 зелёных); по статическому анализу находка в `outline.ts` должна ломать тест `validatePedestal respects rounded top corners` и e2e-скругление прямоугольника — стоит перепроверить прогоном
- assets: новых ассетов нет (процедурная геометрия); draw calls с тумбой — ~8 мешей на тумбу, суммарно заведомо < 80; per-frame аллокаций в `useFrame` нет; геометрии и материалы тумбы (`geometry`, `topMaterial`, `pedestalMaterial`, `frameMaterial`) освобождаются в `useEffect` cleanup

### Verdict

`fix-before-merge` — нужно исправить id переднего правого угла прямоугольника (иначе ломается скругление/валидация/схема) и добавить cleanup drag-состояния; остальные замечания можно закрыть следом.

---

## Разбор и статус правок (2026-12-15, вручную)

- **High про угол прямоугольника — ложное срабатывание.** В `getBaseCorners`
  для `!left && !right` есть ранний `return` с корректными id
  (`front-right`, `front-left`), поэтому ветка `else` с
  `main-front-right` для прямоугольника недостижима. Добавлен явный
  unit-тест на ids углов прямоугольника; скругление прямоугольника,
  клики по маркерам и валидатор работают (128 unit и e2e были зелёными).
- **Medium про `innerRadius` — подтверждено и исправлено.** В
  `PedestalScene` добавлен `innerRadiusMm`, он пробрасывается из store,
  URL-парсера, схемы и панели и передаётся в `buildDeskOutline`. Добавлен
  unit-тест на различие полигона с галтелью и без.
- **Medium про drag — подтверждено и исправлено.** Проверка основной
  кнопки, отказ от `preventDefault` (фокус с мыши работает), обработчик
  `onLostPointerCapture`, а сброс drag-состояния при смене плана/тумбы
  сделан через remount по `key` в `DeskConfigurator`.
- **Дополнительный баг, найденный при проверке:** пресет «Справа»
  округлял координату `535 → 540` наружу, из-за чего при опоре
  «Боковина» тумба на 5 мм заходила на боковину (и пресет откатывался в
  центр). Теперь боковые пресеты округляются к центру (`530` / `-530`),
  тесты и эталоны обновлены.
- **Low про вкладки:** все вкладки ссылаются на стабильный
  `id="plan-panel"`, у панели `tabIndex={0}` и видимый фокус; `.planPanel`
  стал обычным блоком, а не `display: contents`.
- **Low про тесты:** добавлены тесты на препятствие `wing-panels`,
  внутренний радиус в полигоне, перенос тумбы при появлении скруглённого
  угла, e2e drag мышью и переключение вкладок стрелками с проверкой фокуса.
- **Проверки:** `lint` — чисто; `tsc` — чисто; unit — 132 теста; e2e в
  Docker — 84 теста; `next build` — успешно.
