# Asset pipeline

## Форматы

- Модели: glTF 2.0, бинарный `.glb`, сжатие Draco.
- Текстуры: KTX2 / Basis Universal, размер ≤ 1024².
- Окружение: `.hdr` ≤ 1K, только если реально нужен IBL.

## Пути

```
public/
├── models/      # .glb, руками не править
├── textures/    # .ktx2
└── hdri/        # .hdr
```

## Пайплайн

1. Исходник (`.blend`, `.fbx`) хранится вне репозитория или в `assets-src/`.
2. Экспорт в glTF 2.0.
3. Сжатие: `npx gltf-transform optimize <in>.glb <out>.glb --compress draco --texture-compress ktx2`.
4. Проверка: `node .opencode/skills/threejs-conventions/scripts/check-assets.mjs`.
5. Лицензию и источник ассета записать в `public/models/CREDITS.md`.

## Правила

- Не коммитить `.blend`, `.fbx`, `.obj`.
- Не масштабировать модели в коде — масштаб задаётся при экспорте.
- Одна модель — один файл. Не собирать сцену из десяти `.glb`.
- Материалы называть по схеме `frame`, `upholstery`, `legs`, чтобы менять их из кода
  без поиска по индексам.
