import { test, expect, type Locator, type Page } from "@playwright/test";

// Explicit params keep the baseline stable if defaults ever change.
const CONFIG_URL = "/?frame=oak&upholstery=graphite";

async function openConfigurator(page: Page) {
  await page.goto(CONFIG_URL);

  // Wait for fonts, then for the model to be mounted: the download button
  // stays disabled until the glTF scene reports readiness.
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await expect(
    page.getByRole("button", { name: "Скачать изображение" }),
  ).toBeEnabled();

  // Let the renderer settle on the loaded model (two frames).
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
}

async function openDesk(page: Page, url: string) {
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  await expect(
    page.getByRole("button", { name: "Скачать изображение" }),
  ).toBeEnabled();
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
}

async function openPlan(page: Page, name: "Размеры" | "Углы" | "Тумба") {
  await page.getByRole("tab", { name }).click();
}

// On phones the fixed action bar covers the bottom of the panel. Center the
// target inside the panel without scrolling the document, and wait for the
// panel expansion transition triggered by scrolling.
async function centerInPanel(locator: Locator) {
  await locator.evaluate((element) => {
    const panel = element.closest("aside");
    if (!panel) return;
    const rect = element.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    panel.scrollTop +=
      rect.top -
      panelRect.top -
      (panel.clientHeight - rect.height) / 2;
  });
}

async function waitForPanelSettled(page: Page) {
  const panel = page.locator("aside").first();
  let last = "";
  await expect
    .poll(
      async () => {
        const box = await panel.boundingBox();
        if (!box) return false;
        const key = `${Math.round(box.y)}:${Math.round(box.height)}`;
        const settled = key === last;
        last = key;
        return settled;
      },
      { timeout: 5_000, intervals: [100, 150] },
    )
    .toBe(true);
}

async function bringIntoView(page: Page, handle: Locator) {
  await centerInPanel(handle);
  await waitForPanelSettled(page);
  await centerInPanel(handle);
  const box = await handle.boundingBox();
  expect(box).not.toBeNull();
  return box!;
}

async function diagramMmPerPx(
  page: Page,
  width: number,
  totalDepth: number,
): Promise<number> {
  const diagram = await page
    .getByRole("img", { name: /Вид сверху/ })
    .boundingBox();
  expect(diagram).not.toBeNull();
  // Same fit as DeskDiagram: VIEW 340×280 minus its paddings.
  const scale = Math.min(236 / width, 184 / totalDepth);
  return 340 / (diagram!.width * scale);
}

function columnCount(panel: Locator) {
  return panel.evaluate((element) => {
    const value = getComputedStyle(element).gridTemplateColumns;
    return value.split(" ").filter(Boolean).length;
  });
}

test("renders the configurator", async ({ page }) => {
  await openConfigurator(page);
  await expect(page).toHaveScreenshot("configurator.png");
});

test("renders the desk configurator", async ({ page }) => {
  await openDesk(page, "/desk?w=1600&d=800&m=oak&s=legs");
  await expect(page).toHaveScreenshot("desk.png");
});

test("renders the L-shaped desk", async ({ page }) => {
  await openDesk(
    page,
    "/desk?wr=1&w=1600&d=800&w2r=700&d2r=700&m=oak&s=legs",
  );
  await expect(page).toHaveScreenshot("desk-l.png");
});

test("renders a rounded desk with panels", async ({ page }) => {
  await openDesk(
    page,
    "/desk?w=1600&d=800&m=oak&s=panel&rn=1&rc=front-left,front-right&ro=120",
  );
  await openPlan(page, "Углы");
  await expect(page).toHaveScreenshot("desk-rounded-panels.png");
});

test("renders an L-shaped desk with an inner fillet", async ({ page }) => {
  await openDesk(
    page,
    "/desk?wr=1&w=1600&d=800&w2r=700&d2r=700&m=oak&s=legs&rn=1&rc=inner-right&ro=60&ri=180",
  );
  await openPlan(page, "Углы");
  await expect(page).toHaveScreenshot("desk-l-inner.png");
});

test("renders the П-shaped desk", async ({ page }) => {
  await openDesk(
    page,
    "/desk?wl=1&wr=1&w=2400&d=800&w2l=600&d2l=600&w2r=700&d2r=700&m=oak&s=legs",
  );
  await expect(page).toHaveScreenshot("desk-p.png");
});

test("renders a left-wing L with an outer fillet and a wing panel", async ({
  page,
}) => {
  await openDesk(
    page,
    "/desk?wl=1&w=1600&d=800&w2l=700&d2l=700&m=oak&s=panel&wpl=1&rn=1&rc=front-left,left-wing-inner,main-front-right&ro=120",
  );
  await openPlan(page, "Углы");
  await expect(page).toHaveScreenshot("desk-l-left-panel.png");
});

test("renders the П-shaped desk with panels and rounding", async ({
  page,
}) => {
  await openDesk(
    page,
    "/desk?wl=1&wr=1&w=2400&d=800&w2l=600&d2l=600&w2r=700&d2r=700&m=oak&s=panel&wpl=1&wpr=1&rn=1&rc=front-left,front-right,inner-left,inner-right&ro=120&ri=180",
  );
  await openPlan(page, "Углы");
  await expect(page).toHaveScreenshot("desk-p-panels.png");
});

test("renders a pedestal under the desk", async ({ page }) => {
  await openDesk(
    page,
    "/desk?w=1600&d=800&m=oak&s=legs&peds=1&p1x=0&p1z=0&p1w=450&p1d=500&p1h=profile",
  );
  await openPlan(page, "Тумба");
  await expect(page).toHaveScreenshot("desk-pedestal.png");
});

test("renders a П desk with a pedestal facing the niche", async ({ page }) => {
  await openDesk(
    page,
    "/desk?wl=1&wr=1&w=2400&d=800&w2l=600&d2l=600&w2r=700&d2r=700&s=panel&peds=1&p1x=850&p1z=400&p1w=450&p1d=500&p1h=knob&pm=walnut",
  );
  await openPlan(page, "Тумба");
  await expect(page).toHaveScreenshot("desk-p-pedestal.png");
});

test("renders a desk whose pedestal replaces nearby legs", async ({ page }) => {
  await openDesk(
    page,
    "/desk?w=1600&d=800&m=oak&s=legs&peds=1&p1x=530&p1z=0&p1w=450&p1d=500&p1h=profile&p1mode=legs",
  );
  await openPlan(page, "Тумба");
  await expect(page).toHaveScreenshot("desk-pedestal-legs.png");
});

test("renders a pedestal joined to the side panel", async ({ page }) => {
  await openDesk(
    page,
    "/desk?w=1600&d=800&m=oak&s=panel&peds=1&p1x=530&p1z=0&p1w=450&p1d=500&p1h=profile&p1mode=panel",
  );
  await openPlan(page, "Тумба");
  await expect(page).toHaveScreenshot("desk-pedestal-panel.png");
});

test("renders a pedestal with a door, a knob and an open shelf", async ({
  page,
}) => {
  await openDesk(
    page,
    "/desk?w=1600&d=800&m=oak&s=legs&peds=1&p1x=0&p1z=0&p1w=450&p1d=500&p1h=knob&p1rows=330:door,330:shelf",
  );
  await openPlan(page, "Тумба");
  await expect(page).toHaveScreenshot("desk-pedestal-shelf.png");
});

test("renders a pedestal with three sections", async ({ page }) => {
  await openDesk(
    page,
    "/desk?w=1600&d=800&m=oak&s=legs&peds=1&p1x=0&p1z=0&p1w=450&p1d=500&p1h=profile&p1rows=220:drawer,220:door,220:shelf",
  );
  await openPlan(page, "Тумба");
  await expect(page).toHaveScreenshot("desk-pedestal-three-rows.png");
});

test("renders a pedestal turned manually", async ({ page }) => {
  await openDesk(
    page,
    "/desk?w=1600&d=800&m=oak&s=legs&peds=1&p1x=0&p1z=0&p1w=450&p1d=500&p1h=profile&p1face=left",
  );
  await openPlan(page, "Тумба");
  await expect(page).toHaveScreenshot("desk-pedestal-turned.png");
});

test("renders a suspended pedestal", async ({ page }) => {
  await openDesk(
    page,
    "/desk?w=1600&d=800&m=oak&s=legs&peds=1&p1x=0&p1z=0&p1w=450&p1d=500&p1h=profile&p1susp=1",
  );
  await openPlan(page, "Тумба");
  await expect(page).toHaveScreenshot("desk-pedestal-suspended.png");
});

test("renders two pedestals with shared walnut fronts", async ({ page }) => {
  await openDesk(
    page,
    "/desk?w=1600&d=800&m=oak&s=legs&peds=2&p1x=0&p1z=0&p1w=450&p1d=500&p1h=profile&p2x=450&p2z=0&p2w=450&p2d=500&p2h=knob&pm=walnut",
  );
  await openPlan(page, "Тумба");
  await expect(page).toHaveScreenshot("desk-pedestal-pair.png");
});

test("renders a desk with a back panel on side panels", async ({ page }) => {
  await openDesk(
    page,
    "/desk?w=1600&d=800&m=oak&s=panel&bp=1&bh=300&bo=200",
  );
  await openPlan(page, "Тумба");
  await expect(page).toHaveScreenshot("desk-back-panel.png");
});

test("builds a print-ready specification and estimate", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-18T12:00:00Z"));
  await page.goto(
    "/desk?w=2400&d=800&m=oak&s=panel&wl=1&w2l=600&d2l=600&wr=1&w2r=700&d2r=700&wpl=1&wpr=1&bp=1&bh=300&bo=200&rn=1&ro=120&ri=180&rc=front-left,front-right,inner-left,inner-right&peds=2&p1x=-220&p1z=-350&p1w=450&p1d=500&p1h=profile&p1rows=330:drawer,330:door&p2x=230&p2z=-350&p2w=450&p2d=500&p2h=knob&p2rows=330:drawer,330:shelf&pm=walnut",
  );
  await page.getByRole("button", { name: "Спецификация и смета" }).click();

  await expect(page).toHaveURL(/\/desk\/spec\?/);
  await expect(
    page.getByRole("heading", {
      name: "Спецификация и предварительная смета",
    }),
  ).toBeVisible();
  await expect(
    page.getByText("П-образный стол · 2400 × 1500 мм (основа 2400 × 800)"),
  ).toBeVisible();
  await expect(page.getByText("Общая стенка с тумбой 2")).toBeVisible();
  await expect(page.getByText("Скругление внешних углов")).toBeVisible();
  await expect(
    page.getByRole("img", { name: /Разметка столешницы/ }),
  ).toBeVisible();
  const specSheet = page.getByRole("article", {
    name: "Спецификация и предварительная смета",
  });
  await expect(
    specSheet.getByText("Ножки", { exact: true }),
  ).toHaveCount(0);
  await expect(
    specSheet.getByText("Боковины и панели крыльев", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "← К конфигуратору" }),
  ).toHaveAttribute("href", /^\/desk\?w=2400&/);
  const footerOverflow = await page
    .locator("article footer")
    .evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(footerOverflow).toBeLessThanOrEqual(0);

  await page.evaluate(() => {
    window.print = () => {
      document.body.dataset.printed = "1";
    };
  });
  await page.getByRole("button", { name: "Печать / Сохранить PDF" }).click();
  await expect(page.locator("body")).toHaveAttribute("data-printed", "1");

  await page.setViewportSize({ width: 703, height: 1000 });
  await page.emulateMedia({ media: "print" });
  await expect(
    page.getByRole("button", { name: "Печать / Сохранить PDF" }),
  ).toBeHidden();
  await expect(page.getByText("Итого предварительно")).toBeVisible();
  await expect(
    page.locator("article footer > span").last(),
  ).toBeHidden();
  await expect(page.locator("html")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await expect(page.locator("body")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(
    page.getByRole("article", {
      name: "Спецификация и предварительная смета",
    }),
  ).toHaveScreenshot("desk-spec.png");
});

test("hides the default config until shared URL state is applied", async ({
  page,
}) => {
  const jsPattern = /\.js(\?.*)?$/;
  const blockScripts = (route: import("@playwright/test").Route) =>
    route.abort();
  const deskUrl =
    "/desk?w=2400&d=900&m=walnut&s=panel&peds=1&p1x=0&p1z=0&p1w=450&p1d=500";

  await page.route(jsPattern, blockScripts);
  await page.goto(deskUrl, { waitUntil: "domcontentloaded" });
  await expect(page.locator("html")).toHaveAttribute("data-url-pending", "1");
  await expect(page.locator("[data-app-layout]").first()).toHaveCSS(
    "visibility",
    "hidden",
  );
  await expect(page.getByText("Загружаем конфигурацию…")).toBeVisible();

  await page.unroute(jsPattern, blockScripts);
  await page.goto(deskUrl);
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-url-pending",
    "1",
  );
  await expect(page.getByLabel("Ширина", { exact: true })).toHaveValue("2400");
  await expect(
    page.locator('span[aria-live="polite"]').first(),
  ).not.toHaveText(/27\s*500\s*₽/);

  await page.route(jsPattern, blockScripts);
  await page.goto("/?frame=steel&upholstery=ivory", {
    waitUntil: "domcontentloaded",
  });
  await expect(page.locator("html")).toHaveAttribute("data-url-pending", "1");
  await expect(page.locator("[data-app-layout]").first()).toHaveCSS(
    "visibility",
    "hidden",
  );

  await page.unroute(jsPattern, blockScripts);
  await page.goto("/?frame=steel&upholstery=ivory");
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-url-pending",
    "1",
  );
  await expect(page.locator('span[aria-live="polite"]').first()).toHaveText(
    /34\s*200\s*₽/,
  );
  await expect(page.getByRole("button", { name: "Сталь" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("renders pedestal table rows as cards on mobile spec", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(
    "/desk/spec?w=2400&d=800&m=oak&s=panel&wl=1&w2l=600&d2l=600&wr=1&w2r=700&d2r=700&wpl=1&wpr=1&bp=1&bh=300&bo=200&rn=1&ro=120&ri=180&rc=front-left,front-right,inner-left,inner-right&peds=2&p1x=-220&p1z=-350&p1w=450&p1d=500&p1h=profile&p1rows=330:drawer,330:door&p2x=230&p2z=-350&p2w=450&p2d=500&p2h=knob&p2rows=330:drawer,330:shelf&pm=walnut",
  );
  const table = page.locator("article table").first();
  await expect(table).toBeVisible();
  await expect(page.locator("html")).not.toHaveAttribute(
    "data-url-pending",
    "1",
  );
  await expect(table.locator("thead")).toBeHidden();
  const firstRow = table.locator("tbody tr").first();
  await expect(firstRow.locator("td").nth(1)).toHaveAttribute(
    "data-label",
    "Габариты",
  );
  await expect(firstRow.locator("td").nth(2)).toHaveAttribute(
    "data-label",
    "Центр X / Y",
  );
  await expect(firstRow).toContainText("450 × 500");
  await expect(firstRow).toContainText("Профиль");
  await expect(firstRow).toContainText("Орех");
  const overflow = await page.evaluate(() => {
    const wrap = document.querySelector("table")?.parentElement;
    return {
      wrap: wrap ? wrap.scrollWidth - wrap.clientWidth : 0,
      doc:
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    };
  });
  expect(overflow.wrap).toBeLessThanOrEqual(0);
  expect(overflow.doc).toBeLessThanOrEqual(0);
});

test("recolors pedestals when the shared facade material changes", async ({
  page,
}) => {
  await openDesk(
    page,
    "/desk?w=1600&d=800&m=oak&s=legs&peds=2&p1x=0&p1z=0&p1w=450&p1d=500&p1h=profile&p2x=450&p2z=0&p2w=450&p2d=500&p2h=knob",
  );
  await openPlan(page, "Тумба");
  const materials = page.getByRole("group", { name: "Фасады тумб" });
  // Center the swatches from the test itself. Without this, clicking a swatch
  // lets Playwright auto-scroll while the panel expands on the first scroll,
  // so the screenshot can land at slightly different scroll offsets.
  await centerInPanel(materials);
  await waitForPanelSettled(page);
  await centerInPanel(materials);

  await materials.getByRole("button", { name: "Белый" }).click();
  await expect(page).toHaveURL(/pm=white/);
  await page.waitForTimeout(300);
  await expect(page).toHaveScreenshot("desk-pedestal-pair-recolor.png");

  await materials.getByRole("button", { name: "Орех" }).click();
  await expect(page).toHaveURL(/pm=walnut/);
  await page.waitForTimeout(150);
  await expect(page).toHaveScreenshot("desk-pedestal-pair-recolor-walnut.png");
});

test("turns on the rounding mode without preselecting corners", async ({
  page,
}) => {
  await page.goto("/desk?w=1600&d=800&m=oak&s=legs");
  await openPlan(page, "Углы");
  await page.getByLabel("Скругление углов").check();

  await expect(page.getByText(/Режим выбора углов/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Скруглить: Передний правый/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Скруглить: Внутренний/ }),
  ).toHaveCount(0);
  await expect(
    page.locator('[aria-label="Радиус внешних углов"]'),
  ).toBeVisible();
  await expect(page.locator('input[type="range"]')).toHaveCount(1);
});

test("prices rounded corners one by one", async ({ page }) => {
  await page.goto("/desk?w=1600&d=800&m=oak&s=legs");
  const price = page.locator('span[aria-live="polite"]');

  await expect(price).toHaveText(/27\s*500\s*₽/);
  await openPlan(page, "Углы");
  await page.getByLabel("Скругление углов").check();
  await page
    .getByRole("button", { name: /Скруглить: Передний правый/ })
    .click();
  await page
    .getByRole("button", { name: /Скруглить: Передний левый/ })
    .click();

  await expect(price).toHaveText(/29\s*900\s*₽/);
  await expect(page).toHaveURL(/rc=front-right,front-left/);
  await expect(
    page.locator('[aria-label="Радиус внешних углов"]'),
  ).toBeVisible();
});

test("adds the inner fillet to the L shape", async ({ page }) => {
  await page.goto(
    "/desk?wr=1&w=1600&d=800&w2r=700&d2r=700&m=oak&s=legs",
  );
  const price = page.locator('span[aria-live="polite"]');

  await expect(price).toHaveText(/36\s*400\s*₽/);
  await openPlan(page, "Углы");
  await page.getByLabel("Скругление углов").check();
  await page
    .getByRole("button", { name: /Скруглить: Внутренний \(справа\)/ })
    .click();

  await expect(
    page.locator('[aria-label="Радиус внутреннего угла"]'),
  ).toHaveValue("120");
  await expect(price).toHaveText(/38\s*200\s*₽/);
  await expect(page).toHaveURL(/rc=inner-right/);
});

test("resets the selected corners", async ({ page }) => {
  await page.goto("/desk?w=1600&d=800&rn=1&rc=front-left,front-right");
  await openPlan(page, "Углы");
  await expect(
    page.locator('button[aria-label^="Убрать скругление"]'),
  ).toHaveCount(2);

  await page.getByRole("button", { name: "Сбросить выбор" }).click();

  await expect(
    page.locator('button[aria-label^="Убрать скругление"]'),
  ).toHaveCount(0);
  await expect(page.locator('input[type="range"]')).toHaveCount(1);
});


test("switches to the L shape with a wing", async ({ page }) => {
  await page.goto("/desk?w=1600&d=800&m=oak&s=legs");
  await page.getByLabel("Крыло справа").check();

  await expect(page).toHaveURL(/wr=1/);
  await expect(page.locator('input[type="number"]')).toHaveCount(4);
});

test("enables the П-shape with the second wing", async ({ page }) => {
  await page.goto("/desk?wr=1&w=2000&d=800&w2r=700&d2r=700&m=oak&s=legs");
  await page.getByLabel("Крыло слева").check();

  await expect(page).toHaveURL(/wl=1/);
  await expect(page).toHaveURL(/wr=1/);
  await expect(page.locator('input[type="number"]')).toHaveCount(6);
  await expect(page.locator('input[type="number"]').nth(0)).toHaveValue(
    "2400",
  );
});

test("toggles each wing panel of the П-shape", async ({ page }) => {
  await page.goto(
    "/desk?wl=1&wr=1&w=2400&d=800&w2l=600&d2l=600&w2r=700&d2r=700&s=panel",
  );

  await page.getByLabel("Панель левого крыла").check();
  await page.getByLabel("Панель правого крыла").check();

  await expect(page).toHaveURL(/wpl=1/);
  await expect(page).toHaveURL(/wpr=1/);
});

test("clamps invalid L dimensions", async ({ page }) => {
  await page.goto("/desk?wr=1&w=900&d=1000&w2r=1200&d2r=1500");

  const inputs = page.locator('input[type="number"]');
  await expect(inputs.nth(0)).toHaveValue("1800");
  await expect(inputs.nth(1)).toHaveValue("1000");
  await expect(inputs.nth(2)).toHaveValue("1200");
  await expect(inputs.nth(3)).toHaveValue("1000");
  await expect(page).toHaveURL(/w=1800/);
});

test("drags the width handle and steps it with the keyboard", async ({
  page,
}) => {
  await page.goto("/desk?w=1600&d=800&m=oak&s=legs");
  const handle = page.getByRole("slider", { name: "Ширина основы" });
  await expect(handle).toHaveAttribute("aria-valuenow", "1600");
  const box = await bringIntoView(page, handle);
  const mmPerPx = await diagramMmPerPx(page, 1_600, 800);

  const centerX = box!.x + box!.width / 2;
  const centerY = box!.y + box!.height / 2;
  const dragPx = 20;

  await page.mouse.move(centerX, centerY);
  await page.mouse.down();
  await page.mouse.move(centerX + dragPx, centerY, { steps: 8 });
  await page.mouse.up();

  const expectedWidth = Math.round((1_600 + dragPx * mmPerPx) / 10) * 10;
  await expect
    .poll(async () => Number(new URL(page.url()).searchParams.get("w")))
    .toBe(expectedWidth);
  await expect(handle).toHaveAttribute("aria-valuenow", String(expectedWidth));

  await handle.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page).toHaveURL(new RegExp(`w=${expectedWidth - 10}(&|$)`));
  await page.keyboard.press("Shift+ArrowLeft");
  await expect(page).toHaveURL(new RegExp(`w=${expectedWidth - 60}(&|$)`));
});

test("warns when a width handle is stepped below the shape minimum", async ({
  page,
}) => {
  await openDesk(page, "/desk?wr=1&w=1300&d=800&w2r=700&d2r=700&m=oak&s=legs");
  const handle = page.getByRole("slider", { name: "Ширина основы" });
  await handle.focus();
  await page.keyboard.press("ArrowLeft");

  await expect(page).toHaveURL(/w=1300/);
  await expect(
    page.getByText(/Ширина увеличена до 1300: крыло \+ 600 мм рабочей зоны/),
  ).toBeVisible();
});

test("drags the base depth, wing width and wing depth handles", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await page.goto("/desk?wr=1&w=1600&d=800&w2r=700&d2r=700&m=oak&s=legs");
  const depthHandle = page.getByRole("slider", { name: "Глубина основы" });
  const wingWidthHandle = page.getByRole("slider", {
    name: "Ширина правого крыла",
  });
  const wingDepthHandle = page.getByRole("slider", {
    name: "Глубина правого крыла",
  });

  async function drag(
    handle: Locator,
    deltaX: number,
    deltaY: number,
  ) {
    const box = await bringIntoView(page, handle);
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + deltaX, y + deltaY, { steps: 6 });
    await page.mouse.up();
  }

  const dragPx = 12;

  const depthMmPerPx = await diagramMmPerPx(page, 1_600, 1_500);
  const expectedDepth =
    Math.round((800 + dragPx * depthMmPerPx) / 10) * 10;
  await drag(depthHandle, 0, -dragPx);

  await expect
    .poll(async () => Number(new URL(page.url()).searchParams.get("d")))
    .toBe(expectedDepth);
  await expect(depthHandle).toHaveAttribute(
    "aria-valuenow",
    String(expectedDepth),
  );

  const downMmPerPx = await diagramMmPerPx(page, 1_600, expectedDepth + 700);
  const expectedDownDepth =
    Math.round((expectedDepth - dragPx * downMmPerPx) / 10) * 10;
  await drag(depthHandle, 0, dragPx);

  await expect
    .poll(async () => Number(new URL(page.url()).searchParams.get("d")))
    .toBe(expectedDownDepth);
  await expect(depthHandle).toHaveAttribute(
    "aria-valuenow",
    String(expectedDownDepth),
  );

  const currentDepth = expectedDownDepth;
  const wingWidthMmPerPx = await diagramMmPerPx(
    page,
    1_600,
    currentDepth + 700,
  );
  const expectedWingWidth =
    Math.round((700 + dragPx * wingWidthMmPerPx) / 10) * 10;
  await drag(wingWidthHandle, -dragPx, 0);

  await expect
    .poll(async () => Number(new URL(page.url()).searchParams.get("w2r")))
    .toBe(expectedWingWidth);
  await expect(wingWidthHandle).toHaveAttribute(
    "aria-valuenow",
    String(expectedWingWidth),
  );

  await wingWidthHandle.focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page).toHaveURL(
    new RegExp(`w2r=${expectedWingWidth + 10}(&|$)`),
  );
  await page.keyboard.press("Shift+ArrowRight");
  await expect(page).toHaveURL(
    new RegExp(`w2r=${expectedWingWidth - 40}(&|$)`),
  );

  const wingDepthMmPerPx = await diagramMmPerPx(
    page,
    1_600,
    currentDepth + 700,
  );
  const expectedWingDepth =
    Math.round((700 + dragPx * wingDepthMmPerPx) / 10) * 10;
  await drag(wingDepthHandle, 0, dragPx);

  await expect
    .poll(async () => Number(new URL(page.url()).searchParams.get("d2r")))
    .toBe(expectedWingDepth);
  await expect(wingDepthHandle).toHaveAttribute(
    "aria-valuenow",
    String(expectedWingDepth),
  );

  await wingDepthHandle.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page).toHaveURL(
    new RegExp(`d2r=${expectedWingDepth + 10}(&|$)`),
  );
  await page.keyboard.press("Shift+ArrowUp");
  await expect(page).toHaveURL(
    new RegExp(`d2r=${expectedWingDepth - 40}(&|$)`),
  );

  const finalWingDepth = expectedWingDepth - 40;
  const clampMmPerPx = await diagramMmPerPx(
    page,
    1_600,
    currentDepth + finalWingDepth,
  );
  const maxDepth = Math.min(1_200, 2_000 - finalWingDepth);
  const clampPx =
    Math.ceil((maxDepth - currentDepth) / clampMmPerPx) + 20;
  await drag(depthHandle, 0, -clampPx);

  await expect(page).toHaveURL(new RegExp(`d=${maxDepth}(&|$)`));
  await expect(
    page.getByText(
      maxDepth >= 1_200
        ? new RegExp(`Глубина ограничена: максимум ${maxDepth} мм`)
        : new RegExp(`Глубина уменьшена до ${maxDepth}`),
    ),
  ).toBeVisible();
});

test("adds a wing panel", async ({ page }) => {
  await page.goto(
    "/desk?wr=1&w=1600&d=800&w2r=700&d2r=700&s=panel",
  );
  await page.getByLabel(/Опора крыла/).check();

  await expect(page).toHaveURL(/wpr=1/);
});

test("hides the wing panel option for legs", async ({ page }) => {
  await page.goto(
    "/desk?wr=1&w=1600&d=800&w2r=700&d2r=700&s=legs",
  );

  await expect(page.getByLabel(/Опора крыла/)).toHaveCount(0);
});

test("switches plans and shows only the active block", async ({ page }) => {
  await page.goto("/desk?w=1600&d=800&m=oak&s=legs");

  await expect(
    page.getByRole("tab", { name: "Размеры" }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(page.locator('input[type="number"]')).toHaveCount(2);
  await expect(page.getByLabel("Скругление углов")).toHaveCount(0);

  await page.getByRole("tab", { name: "Размеры" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(
    page.getByRole("tab", { name: "Углы" }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tab", { name: "Углы" })).toBeFocused();

  await expect(page.getByLabel("Скругление углов")).toBeVisible();
  await expect(page.locator('input[type="number"]')).toHaveCount(0);

  await openPlan(page, "Тумба");
  await expect(
    page.getByRole("button", { name: "Добавить тумбу" }),
  ).toBeVisible();
  await expect(page.getByLabel("Скругление углов")).toHaveCount(0);
});

test("adds the first pedestal on a shallow tabletop", async ({ page }) => {
  await openDesk(page, "/desk?w=800&d=500&m=oak&s=legs");
  await openPlan(page, "Тумба");
  await page.getByRole("button", { name: "Добавить тумбу" }).click();

  await expect(page).toHaveURL(/peds=1/);
  await expect(page.getByRole("tab", { name: "Тумба 1" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByLabel("Глубина тумбы")).toHaveValue("450");
  await expect(
    page.getByText(/Свободного места|Не удалось подобрать/),
  ).toHaveCount(0);
});

test("adds a pedestal with presets, handles and shared facade material", async ({
  page,
}) => {
  await page.goto("/desk?w=1600&d=800&m=oak&s=legs");
  const price = page.locator('span[aria-live="polite"]');
  await openPlan(page, "Тумба");
  await page.getByRole("button", { name: "Добавить тумбу" }).click();

  await expect(page).toHaveURL(/peds=1/);
  await expect(page).toHaveURL(/p1x=0/);
  await expect(price).toHaveText(/43\s*100\s*₽/);
  await expect(
    page.getByRole("button", { name: /Тумба 1: 450 на 500/ }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Слева" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Справа" })).toBeDisabled();

  await page.getByRole("button", { name: "Убирать рядом" }).click();
  await expect(page).toHaveURL(/p1mode=legs/);
  await page.getByRole("button", { name: "Слева" }).click();
  await expect(page).toHaveURL(/p1x=-530/);

  await page.getByRole("button", { name: "Кнопка" }).click();
  await expect(page).toHaveURL(/p1h=knob/);

  await page
    .getByRole("group", { name: "Фасады тумб" })
    .getByRole("button", { name: "Орех" })
    .click();
  await expect(page).toHaveURL(/pm=walnut/);
  await expect(price).toHaveText(/44\s*300\s*₽/);
});

test("adds pedestals up to the shape limit and switches tabs", async ({
  page,
}) => {
  await page.goto("/desk?w=1600&d=800&m=oak&s=legs");
  const price = page.locator('span[aria-live="polite"]');
  await openPlan(page, "Тумба");
  const add = page.getByRole("button", { name: "Добавить тумбу" });
  const firstTab = page.getByRole("tab", { name: "Тумба 1" });
  const secondTab = page.getByRole("tab", { name: "Тумба 2" });

  await expect(firstTab).toHaveCount(0);
  await add.click();
  await expect(firstTab).toHaveAttribute("aria-selected", "true");

  await add.click();
  await expect(secondTab).toHaveAttribute("aria-selected", "true");
  await expect(page).toHaveURL(/peds=2/);
  await expect(add).toBeDisabled();
  await expect(price).toHaveText(/58\s*600\s*₽/);

  await page.getByRole("button", { name: "Кнопка" }).click();
  await expect(page).toHaveURL(/p2h=knob/);

  await firstTab.click();
  await expect(firstTab).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("button", { name: "Профиль" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await firstTab.focus();
  await page.keyboard.press("ArrowRight");
  await expect(secondTab).toHaveAttribute("aria-selected", "true");
  await expect(secondTab).toBeFocused();

  await page
    .getByRole("group", { name: "Фасады тумб" })
    .getByRole("button", { name: "Орех" })
    .click();
  await expect(page).toHaveURL(/pm=walnut/);
  await expect(price).toHaveText(/61\s*000\s*₽/);

  await page.getByRole("button", { name: "Удалить тумбу 2" }).click();
  await expect(page).toHaveURL(/peds=1/);
  await expect(secondTab).toHaveCount(0);
  await expect(firstTab).toHaveAttribute("aria-selected", "true");
  await expect(firstTab).toBeFocused();
  await expect(price).toHaveText(/44\s*300\s*₽/);
});

test("undoes the last removed pedestal with its sections", async ({
  page,
}) => {
  await openDesk(
    page,
    "/desk?w=1600&d=800&m=oak&s=legs&peds=2&p1x=0&p1z=0&p1w=450&p1d=500&p1h=profile&p2x=450&p2z=0&p2w=450&p2d=500&p2h=knob&pm=walnut",
  );
  await openPlan(page, "Тумба");
  await page.getByRole("tab", { name: "Тумба 2" }).click();
  await page.getByLabel("Формат секции 2").selectOption("door");
  await expect(page).toHaveURL(/p2rows=330:drawer,330:door/);

  await page.getByRole("button", { name: "Удалить тумбу 2" }).click();
  await expect(page).toHaveURL(/peds=1/);
  await expect(page.getByText("Тумба 2 удалена")).toBeVisible();

  await page.getByRole("button", { name: "Отменить" }).click();
  await expect(page).toHaveURL(/peds=2/);
  await expect(page).toHaveURL(/p2rows=330:drawer,330:door/);
  const restoredTab = page.getByRole("tab", { name: "Тумба 2" });
  await expect(restoredTab).toHaveAttribute("aria-selected", "true");
  await expect(restoredTab).toBeFocused();
  await expect(page.getByLabel("Формат секции 2")).toHaveValue("door");
  await expect(page.getByText("Тумба 2 удалена")).toHaveCount(0);
});

test("activates a pedestal by clicking it on the diagram", async ({ page }) => {
  await page.goto(
    "/desk?w=1600&d=800&m=oak&s=legs&peds=2&p1x=0&p1z=0&p1w=450&p1d=500&p1h=profile&p2x=450&p2z=0&p2w=450&p2d=500&p2h=knob",
  );
  await openPlan(page, "Тумба");

  await page
    .getByRole("button", { name: /Тумба 2: 450 на 500/ })
    .click();
  await expect(page.getByRole("tab", { name: "Тумба 2" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(page.getByRole("button", { name: "Кнопка" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("parks a pedestal when a wing is removed and restores it on return", async ({
  page,
}) => {
  await page.goto("/desk?wr=1&w=1600&d=800&m=oak&s=legs");
  await openPlan(page, "Тумба");
  const add = page.getByRole("button", { name: "Добавить тумбу" });

  await add.click();
  await add.click();
  await add.click();
  await expect(page).toHaveURL(/peds=3/);

  await openPlan(page, "Размеры");
  await page.getByLabel("Крыло справа").uncheck();
  await openPlan(page, "Тумба");
  await expect(page).toHaveURL(/peds=2/);
  await expect(page.getByRole("tab", { name: "Тумба 3" })).toHaveCount(0);

  await openPlan(page, "Размеры");
  await page.getByLabel("Крыло справа").check();
  await openPlan(page, "Тумба");
  await expect(page).toHaveURL(/peds=3/);
  await expect(page.getByRole("tab", { name: "Тумба 3" })).toBeVisible();
});

test("edits pedestal sections and formats", async ({ page }) => {
  await page.goto(
    "/desk?w=1600&d=800&m=oak&s=legs&peds=1&p1x=0&p1z=0&p1w=450&p1d=500&p1h=profile",
  );
  const price = page.locator('span[aria-live="polite"]');
  await openPlan(page, "Тумба");

  await expect(page.getByLabel("Формат секции 1")).toHaveValue("drawer");
  await expect(page.getByLabel("Высота секции 1, мм")).toHaveValue("330");
  await expect(page.getByLabel("Высота секции 2, мм")).toHaveValue("330");

  await page.getByLabel("Формат секции 2").selectOption("door");
  await expect(page).toHaveURL(/p1rows=330:drawer,330:door/);
  await expect(price).toHaveText(/42\s*700\s*₽/);

  await page.getByLabel("Формат секции 2").selectOption("shelf");
  await expect(price).toHaveText(/38\s*200\s*₽/);

  const firstHeight = page.getByLabel("Высота секции 1, мм");
  await firstHeight.fill("400");
  await firstHeight.blur();
  await expect(page.getByLabel("Высота секции 2, мм")).toHaveValue("260");
  await expect(page).toHaveURL(/p1rows=400:drawer,260:shelf/);
  await expect(page.getByText("Итого 660 мм")).toBeVisible();

  await page.getByRole("button", { name: "+ Добавить секцию" }).click();
  await expect(page.getByLabel("Формат секции 3")).toBeVisible();
  await expect(page.getByText("Итого 660 мм")).toBeVisible();

  await page.getByRole("button", { name: "Удалить секцию 3" }).click();
  await expect(page.getByLabel("Формат секции 3")).toHaveCount(0);
});

test("switches a pedestal to a suspended mount", async ({ page }) => {
  await page.goto(
    "/desk?w=1600&d=800&m=oak&s=legs&peds=1&p1x=0&p1z=0&p1w=450&p1d=500",
  );
  const price = page.locator('span[aria-live="polite"]');
  await openPlan(page, "Тумба");
  await expect(price).toHaveText(/43\s*100\s*₽/);

  await page.getByRole("button", { name: "Подвесная" }).click();
  await expect(page).toHaveURL(/p1susp=1/);
  await expect(page.getByLabel("Отступ от пола, мм")).toHaveValue("200");
  await expect(page.getByLabel("Высота секции 1, мм")).toHaveValue("260");
  await expect(page.getByLabel("Высота секции 2, мм")).toHaveValue("260");
  await expect(price).toHaveText(/43\s*500\s*₽/);
  await expect(
    page.getByRole("button", { name: "Убирать рядом" }),
  ).toBeDisabled();

  const gap = page.getByLabel("Отступ от пола, мм");
  await gap.fill("300");
  await gap.blur();
  await expect(page).toHaveURL(/p1gap=300/);
  await expect(page.getByLabel("Высота секции 1, мм")).toHaveValue("210");
  await expect(page.getByLabel("Высота секции 2, мм")).toHaveValue("210");
  await expect(price).toHaveText(/42\s*600\s*₽/);
});

test("cycles the manual facing through 360 degrees", async ({ page }) => {
  await page.goto(
    "/desk?w=1600&d=800&m=oak&s=legs&peds=1&p1x=0&p1z=0&p1w=450&p1d=500&p1face=left",
  );
  await openPlan(page, "Тумба");
  const angle = page.getByLabel("Поворот фасадов, градусы");
  await expect(angle).toHaveValue("270");

  await angle.press("ArrowUp");
  await expect(angle).toHaveValue("0");
  await expect(page).toHaveURL(/p1face=front/);

  await angle.press("ArrowDown");
  await expect(angle).toHaveValue("270");
  await expect(page).toHaveURL(/p1face=left/);

  await angle.fill("360");
  await expect(angle).toHaveValue("0");
  await expect(page).toHaveURL(/p1face=front/);

  await angle.fill("-90");
  await expect(angle).toHaveValue("270");
  await expect(page).toHaveURL(/p1face=left/);
});

test("rejects placing the pedestal in front of a leg", async ({ page }) => {
  await page.goto(
    "/desk?w=1600&d=800&m=oak&s=legs&peds=1&p1x=0&p1z=0&p1w=450&p1d=500",
  );
  await openPlan(page, "Тумба");
  const handle = page.getByRole("button", { name: /Тумба 1: 450 на 500/ });
  const box = await bringIntoView(page, handle);

  const dx = (box.width / 450) * 540;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2, {
    steps: 6,
  });
  await page.mouse.up();

  await expect(page).toHaveURL(/p1x=0/);
  await expect(page).toHaveURL(/p1z=0/);
});

test("moves the pedestal with the keyboard", async ({ page }) => {
  await page.goto(
    "/desk?w=1600&d=800&m=oak&s=legs&peds=1&p1x=540&p1z=0&p1w=450&p1d=500&p1mode=legs",
  );
  await openPlan(page, "Тумба");
  const handle = page.getByRole("button", { name: /Тумба 1: 450 на 500/ });
  await handle.focus();

  await handle.press("ArrowLeft");
  await expect(page).toHaveURL(/p1x=530/);
  await expect(handle).toHaveAttribute("aria-label", /X 1330, Y 400/);

  await handle.press("ArrowUp");
  await expect(page).toHaveURL(/p1z=-10/);
  await expect(handle).toHaveAttribute("aria-label", /X 1330, Y 390/);

  await handle.press("Shift+ArrowLeft");
  await expect(page).toHaveURL(/p1x=480/);
});

test("magnetizes the pedestal center to the cursor", async ({ page }) => {
  await openDesk(
    page,
    "/desk?w=1600&d=800&m=oak&s=legs&peds=1&p1x=0&p1z=0&p1w=450&p1d=500&p1h=profile",
  );
  await openPlan(page, "Тумба");
  const handle = page.getByRole("button", { name: /Тумба 1: 450 на 500/ });
  const box = await bringIntoView(page, handle);

  const centerX = box.x + box.width / 2;
  const centerY = box.y + box.height / 2;
  const shift = (box.width / 450) * 100;

  await page.mouse.move(box.x + 2, centerY);
  await page.mouse.down();
  await page.mouse.move(centerX + shift, centerY, { steps: 6 });
  await page.mouse.up();

  await expect
    .poll(async () => {
      const x = Number(new URL(page.url()).searchParams.get("p1x"));
      return Math.abs(x - 100);
    })
    .toBeLessThanOrEqual(10);
  await expect(page).toHaveURL(/p1z=0/);
});

test("clamps a dragged pedestal to the tabletop and side panel", async ({
  page,
}) => {
  await openDesk(
    page,
    "/desk?w=1600&d=800&m=oak&s=panel&peds=1&p1x=0&p1z=0&p1w=450&p1d=500&p1h=profile&p1mode=panel",
  );
  await openPlan(page, "Тумба");
  const handle = page.getByRole("button", { name: /Тумба 1: 450 на 500/ });
  const box = await bringIntoView(page, handle);
  const diagram = await page
    .getByRole("img", { name: /Вид сверху/ })
    .boundingBox();
  expect(diagram).not.toBeNull();

  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(diagram!.x + diagram!.width - 2, box.y + box.height / 2, {
    steps: 8,
  });
  await page.mouse.up();

  await expect(page).toHaveURL(/p1x=540/);
  await expect(page).toHaveURL(/p1z=0/);
  await expect(
    page.getByText(/пристыкована к правой боковине/),
  ).toBeVisible();
});

test("drags the pedestal on the cabinet plan", async ({ page }) => {
  await openDesk(
    page,
    "/desk?w=1600&d=800&m=oak&s=legs&peds=1&p1x=540&p1z=0&p1w=450&p1d=500&p1mode=legs",
  );
  await openPlan(page, "Тумба");
  const handle = page.getByRole("button", { name: /Тумба 1: 450 на 500/ });
  const before = await bringIntoView(page, handle);

  await page.mouse.move(
    before.x + before.width / 2,
    before.y + before.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    before.x + before.width / 2 - 90,
    before.y + before.height / 2,
    { steps: 6 },
  );
  await page.mouse.up();

  const after = await handle.boundingBox();
  expect(after!.x).toBeLessThan(before.x - 15);
  await expect(page).not.toHaveURL(/p1x=540/);
});

test("turns the pedestal drawers into the П niche", async ({ page }) => {
  await page.goto(
    "/desk?wl=1&wr=1&w=2400&d=800&w2l=600&d2l=600&w2r=700&d2r=700&s=panel&peds=1&p1x=850&p1z=400&p1w=450&p1d=500",
  );
  await expect(
    page.getByRole("slider", { name: "Ширина основы" }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("slider", { name: "Ширина левого крыла" }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("slider", { name: "Глубина левого крыла" }),
  ).toHaveCount(1);
  await openPlan(page, "Тумба");

  await expect(page.getByText(/фасады влево, в нишу/)).toBeVisible();
  await expect(page).toHaveURL(/p1x=850/);
});

test("warns when the pedestal does not fit", async ({ page }) => {
  await page.goto(
    "/desk?w=600&d=500&m=oak&s=legs&peds=1&p1x=0&p1z=0&p1w=450&p1d=500",
  );
  await openPlan(page, "Тумба");

  await expect(
    page.getByText(/Тумба выходит за край столешницы/),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Справа" })).toBeDisabled();
});

test("removes legs near the pedestal in merge mode", async ({ page }) => {
  await page.goto(
    "/desk?w=1600&d=800&m=oak&s=legs&peds=1&p1x=400&p1z=0&p1w=450&p1d=500",
  );
  await openPlan(page, "Тумба");
  await page.getByRole("button", { name: "Убирать рядом" }).click();

  await expect(page).toHaveURL(/p1mode=legs/);
  await expect(page.getByText(/осталось 2 из 4/)).toBeVisible();

  await page.getByRole("button", { name: "Оставить" }).click();
  await expect(page).not.toHaveURL(/p1mode/);
});

test("snaps the pedestal to the side panel in merge mode", async ({ page }) => {
  await page.goto(
    "/desk?w=1600&d=800&m=oak&s=panel&peds=1&p1x=530&p1z=0&p1w=450&p1d=500",
  );
  await openPlan(page, "Тумба");
  await page.getByRole("button", { name: "Совмещать" }).click();

  await expect(page).toHaveURL(/p1mode=panel/);
  await expect(page).toHaveURL(/p1x=540/);
  await expect(page.getByText(/пристыкована к правой боковине/)).toBeVisible();

  await page.getByRole("button", { name: "Отдельно" }).click();
  await expect(page).not.toHaveURL(/p1mode/);
  await expect(page).toHaveURL(/p1x=530/);
});

test("shows clamping hints inline on wide screens", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/desk?w=1600&d=800&m=oak&s=legs");
  const width = page.getByLabel("Ширина", { exact: true });

  await width.fill("500");
  await width.blur();
  await expect(page).toHaveURL(/w=800/);
  await expect(
    page.getByText(/Ширина увеличена до 800: минимум 800 мм/),
  ).toBeVisible();

  await width.fill("800");
  await width.blur();
  await page.getByLabel("Крыло справа").check();
  await expect(page).toHaveURL(/wr=1/);
  await expect(page).toHaveURL(/w=1300/);
  await expect(
    page.getByText(/Ширина увеличена до 1300: крыло \+ 600 мм рабочей зоны/),
  ).toBeVisible();
});

test("shows queued clamp notifications on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/desk?w=1600&d=800&m=oak&s=legs");
  const width = page.getByLabel("Ширина", { exact: true });

  await width.fill("500");
  await width.blur();
  await expect(
    page.getByText(/Ширина увеличена до 800: минимум 800 мм/),
  ).toBeVisible();
  const close = page.getByRole("button", { name: "Закрыть уведомление" });
  await expect(close).toBeVisible();
  await close.click();
  await expect(
    page.getByText(/Ширина увеличена до 800: минимум 800 мм/),
  ).toHaveCount(0);
});

test("pins the action bar and shrinks the scene on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDesk(page, "/desk?w=1600&d=800&m=oak&s=legs");
  const share = page.getByRole("button", { name: "Скопировать ссылку" });
  await expect(share).toBeVisible();
  const actionBar = share.locator("xpath=..");
  await expect(actionBar).toHaveCSS("position", "fixed");
  const specButton = page.getByRole("button", {
    name: "Спецификация и смета",
  });
  await expect(specButton).toBeVisible();
  await specButton.focus();
  const focusObscured = await specButton.evaluate((element) => {
    const rect = element.getBoundingClientRect();
    const top = document.elementFromPoint(
      rect.x + rect.width / 2,
      rect.y + rect.height / 2,
    );
    return top !== element && !element.contains(top);
  });
  expect(focusObscured).toBe(false);

  const canvas = page.locator("canvas").first();
  await expect
    .poll(async () => (await canvas.boundingBox())?.height ?? 0)
    .toBeGreaterThan(250);
  const beforeCanvas = await canvas.boundingBox();
  expect(beforeCanvas).not.toBeNull();
  const panel = page.locator("aside").first();
  const beforePanel = await panel.boundingBox();
  expect(beforePanel).not.toBeNull();

  await panel.evaluate((element) => {
    element.scrollTo({ top: 600 });
  });
  await expect
    .poll(async () => (await panel.boundingBox())?.y ?? 0)
    .toBeLessThan((beforePanel?.y ?? 0) - 40);
  const afterCanvas = await canvas.boundingBox();
  expect(afterCanvas?.width).toBeCloseTo(beforeCanvas!.width, 1);
  expect(afterCanvas?.height).toBeCloseTo(beforeCanvas!.height, 1);
  await expect(share).toBeVisible();

  await panel.evaluate((element) => {
    element.scrollTo({ top: 0 });
  });
  await expect
    .poll(async () => (await panel.boundingBox())?.y ?? 0)
    .toBeGreaterThan(beforePanel!.y - 5);
  const restoredCanvas = await canvas.boundingBox();
  expect(restoredCanvas?.width).toBeCloseTo(beforeCanvas!.width, 1);
  expect(restoredCanvas?.height).toBeCloseTo(beforeCanvas!.height, 1);
});

test("keeps the tablet panel expanded on scroll when its content fits", async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await openDesk(page, "/desk?w=1600&d=800&m=oak&s=legs");
  const panel = page.locator("aside").first();
  const before = await panel.boundingBox();
  expect(before).not.toBeNull();

  await page.mouse.move(700, 800);
  await page.mouse.wheel(0, 220);
  await expect
    .poll(async () => (await panel.boundingBox())?.y ?? 1024)
    .toBeLessThan((before?.y ?? 1024) - 100);

  await page.waitForTimeout(450);
  const expanded = await panel.boundingBox();
  expect(expanded?.y ?? 1024).toBeLessThan((before?.y ?? 1024) - 100);

  await page.getByRole("button", { name: "Орех", exact: true }).click();
  await expect(page).toHaveURL(/m=walnut/);
});

test("does not replay screenshot captures after switching products", async ({
  page,
}) => {
  await openConfigurator(page);
  const downloads: string[] = [];
  page.on("download", (download) => {
    downloads.push(download.suggestedFilename());
  });

  await page.getByRole("button", { name: "Скачать изображение" }).click();
  await expect(
    page.getByRole("button", { name: "Изображение сохранено" }),
  ).toBeVisible();
  expect(downloads).toEqual(["atelier-19-oak-graphite.png"]);

  await page.getByRole("link", { name: "Стол", exact: true }).click();
  await expect(page).toHaveURL(/\/desk$/);
  const deskDownload = page.getByRole("button", {
    name: "Скачать изображение",
  });
  await expect(deskDownload).toBeEnabled();
  await page.waitForTimeout(1200);
  expect(downloads).toEqual(["atelier-19-oak-graphite.png"]);
});

test("shows a shared-wall hint for joined pedestals", async ({ page }) => {
  await page.goto(
    "/desk?w=1600&d=800&m=oak&s=legs&peds=2&p1x=0&p1z=0&p1w=450&p1d=500&p1h=profile&p2x=450&p2z=0&p2w=450&p2d=500&p2h=profile",
  );
  await openPlan(page, "Тумба");
  await expect(
    page.getByText(/Соединена с Тумба 2 — общая боковая стенка/),
  ).toBeVisible();

  await page.getByRole("tab", { name: "Тумба 2" }).click();
  await expect(
    page.getByText(/Соединена с Тумба 1 — общая боковая стенка/),
  ).toBeVisible();

  const depth = page.getByLabel("Глубина тумбы");
  await depth.fill("550");
  await depth.blur();
  await expect(page.getByText(/общая боковая стенка/)).toHaveCount(0);
});

test("adds a back panel only on side-panel supports", async ({ page }) => {
  await page.goto("/desk?w=1600&d=800&m=oak&s=panel");
  const price = page.locator('span[aria-live="polite"]');
  await expect(price).toHaveText(/32\s*000\s*₽/);

  const backPanel = page.getByLabel("Задник", { exact: true });
  await expect(backPanel).toBeVisible();
  await backPanel.check();
  await expect(page).toHaveURL(/bp=1/);
  await expect(price).toHaveText(/36\s*500\s*₽/);
  await expect(page.getByLabel("Высота задника, мм")).toHaveValue("250");
  await expect(page.getByLabel("Отступ от столешницы, мм")).toHaveValue("0");

  const height = page.getByLabel("Высота задника, мм");
  await height.fill("300");
  await height.blur();
  await expect(page).toHaveURL(/bh=300/);

  const offset = page.getByLabel("Отступ от столешницы, мм");
  await offset.fill("500");
  await offset.blur();
  await expect(offset).toHaveValue("420");
  await expect(page).toHaveURL(/bo=420/);
  await expect(
    page.getByText(/высота задника \+ отступ ≤ 720 мм/),
  ).toBeVisible();

  await offset.fill("");
  await expect(page).toHaveURL(/bo=420/);
  await offset.blur();
  await expect(offset).toHaveValue("420");
  await expect(page).toHaveURL(/bo=420/);

  await page.getByRole("button", { name: "Ножки" }).click();
  await expect(page.getByLabel("Задник", { exact: true })).toHaveCount(0);
  await expect(price).toHaveText(/27\s*500\s*₽/);
  await expect(page).not.toHaveURL(/bp=1/);

  await page.getByRole("button", { name: "Боковина" }).click();
  await expect(page.getByLabel("Задник", { exact: true })).toBeChecked();
  await expect(page.getByLabel("Высота задника, мм")).toHaveValue("300");
  await expect(page.getByLabel("Отступ от столешницы, мм")).toHaveValue("420");
  await expect(price).toHaveText(/36\s*500\s*₽/);
});

test("clamps a rectangle width to 800 mm", async ({ page }) => {
  await page.goto("/desk?w=500&d=700&m=oak&s=legs");

  await expect(page.locator('input[type="number"]').nth(0)).toHaveValue("800");
  await expect(page).toHaveURL(/w=800/);
});

test("quantizes desk dimensions to the step and keeps price in sync", async ({
  page,
}) => {
  await openDesk(page, "/desk?w=1600&d=800&m=oak&s=legs");
  const width = page.getByLabel("Ширина", { exact: true });
  await width.fill("1234");
  await width.blur();

  await expect(page).toHaveURL(/w=1230/);
  await expect(width).toHaveValue("1230");
  const deskPrice = page.locator('span[aria-live="polite"]');
  const priceText = (await deskPrice.innerText()).trim();

  await page.getByRole("button", { name: "Спецификация и смета" }).click();
  await expect(page).toHaveURL(/\/desk\/spec\?.*w=1230/);
  await expect(
    page.locator("table tfoot tr").last().locator("td").last(),
  ).toContainText(priceText);
});

test("keeps touch targets and UI text sizes comfortable on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openDesk(
    page,
    "/desk?w=1600&d=800&m=oak&s=panel&peds=1&p1x=0&p1z=0&p1w=450&p1d=500&rn=1&rc=front-left",
  );

  const fonts = await page.evaluate(() => {
    const size = (selector: string) => {
      const el = document.querySelector(selector);
      return el ? parseFloat(getComputedStyle(el).fontSize) : 0;
    };
    return {
      planTab: size('[role="tab"][class*="planTab"]'),
      field: size('label[class*="field"]'),
      input: size('input[aria-label="Ширина"]'),
      priceNote: size('[class*="priceNote"]'),
      dimLabel: size('svg text[class*="dimLabel"]'),
      areaLabel: size('svg text[class*="areaLabel"]'),
      segment: size('button[class*="segment"]'),
    };
  });
  expect(fonts.planTab).toBeGreaterThanOrEqual(13);
  expect(fonts.field).toBeGreaterThanOrEqual(12);
  expect(fonts.input).toBeGreaterThanOrEqual(13);
  expect(fonts.priceNote).toBeGreaterThanOrEqual(12);
  expect(fonts.dimLabel).toBeGreaterThanOrEqual(12);
  expect(fonts.areaLabel).toBeGreaterThanOrEqual(12);
  expect(fonts.segment).toBeGreaterThanOrEqual(13);

  await openPlan(page, "Тумба");
  async function collectSmallTargets() {
    return page.evaluate(() => {
      const selector =
        'a[href], button, input:not([type="hidden"]):not([type="checkbox"]), select, textarea, [role="tab"], [role="slider"], label[class*="checkRow"]';
      const items: Array<{ label: string; width: number; height: number }> =
        [];
      for (const el of document.querySelectorAll<HTMLElement>(selector)) {
        const style = getComputedStyle(el);
        if (
          style.display === "none" ||
          style.visibility === "hidden" ||
          el.closest('[aria-hidden="true"]')
        ) {
          continue;
        }
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (rect.width < 43.5 || rect.height < 43.5) {
          items.push({
            label:
              el.getAttribute("aria-label") ??
              el.textContent?.trim().replace(/\s+/g, " ").slice(0, 30) ??
              "",
            width: Math.round(rect.width),
            height: Math.round(rect.height),
          });
        }
      }
      return items;
    });
  }
  expect(await collectSmallTargets()).toEqual([]);

  await page.getByRole("button", { name: "Удалить тумбу 1" }).click();
  await expect(page.getByRole("button", { name: "Отменить" })).toBeVisible();
  expect(await collectSmallTargets()).toEqual([]);
});

test.describe("responsive layout", () => {
  test("moves the panel to the side at 1024", async ({ page }) => {
    await page.goto(CONFIG_URL);
    const aside = page.locator("aside").first();
    const inner = aside.locator(":scope > div").first();

    await page.setViewportSize({ width: 1023, height: 900 });
    await expect(inner).toHaveCSS("display", "grid");
    await expect(aside).toHaveCSS("border-left-width", "0px");

    await page.setViewportSize({ width: 1024, height: 900 });
    await expect(inner).toHaveCSS("display", "contents");
    await expect(aside).toHaveCSS("border-left-width", "1px");
  });

  test("uses one panel column below 640", async ({ page }) => {
    await page.goto(CONFIG_URL);
    const aside = page.locator("aside").first();
    const inner = aside.locator(":scope > div").first();

    await page.setViewportSize({ width: 639, height: 900 });
    await expect.poll(() => columnCount(inner)).toBe(1);

    await page.setViewportSize({ width: 640, height: 900 });
    await expect.poll(() => columnCount(inner)).toBe(2);
  });
});
