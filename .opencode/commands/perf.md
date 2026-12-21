---
description: Проверить performance-бюджеты и вес ассетов
---

Проверь бюджеты проекта по чеклисту из скилла `threejs-conventions`.

1. `npm run build` — покажи First Load JS из вывода.
2. `node .opencode/skills/threejs-conventions/scripts/check-assets.mjs public`
3. Grep по `configurator/src` на нарушения: инлайн-хеши цветов, аллокации внутри
   `useFrame`, отсутствие `dispose`, динамические тени на мобильных.

Верни таблицу «бюджет / факт / статус». Ничего не чини без подтверждения.
