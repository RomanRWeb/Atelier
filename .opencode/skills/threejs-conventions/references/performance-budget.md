# Performance budget

Цели для десктопа и среднего Android (Chrome, 4G).

| Метрика | Бюджет | Как мерить |
| --- | --- | --- |
| Вес сцены (все ассеты) | ≤ 2.5 MB | `node scripts/check-assets.mjs` |
| Модель после Draco | ≤ 1.5 MB | размер `.glb` |
| Текстуры | ≤ 1024², KTX2 | `check-assets.mjs` |
| Draw calls | ≤ 80 | `gl.info.render.calls` или `<Stats />` из drei |
| FPS | 60 (пол 30) | DevTools Performance / `<Stats />` |
| DPR | ≤ 1.75 | проп `dpr` у `<Canvas>` |
| LCP | < 2.5 s на 4G | Lighthouse |

## Как проверять draw calls

Временно добавь `<Stats />` из `@react-three/drei` внутрь `<Canvas>` и посмотри
показатель `calls`. Убирай перед коммитом.

## Типичные причины просадки

1. Много отдельных мешей с разными материалами → объединяй геометрию или используй
   `InstancedMesh`.
2. Тени с большой картой и несколькими источниками света.
3. Постобработка (bloom, SSAO) на мобильных.
4. Аллокации в `useFrame` → GC-паузы.
5. Текстуры 4K, которые на экране занимают 300 px.
