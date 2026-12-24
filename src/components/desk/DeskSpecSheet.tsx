"use client";

import {
  Fragment,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from "react";
import { formatPrice } from "@/lib/format";
import { buildDeskSpec, type DeskSpecification } from "@/lib/desk/spec";
import { parseDeskSnapshot } from "@/lib/desk/url";
import { SpecDiagram } from "./SpecDiagram";
import styles from "./DeskSpecSheet.module.css";

type PreparedSpec = {
  spec: DeskSpecification;
  dateLabel: string;
  configUrl: string;
};

const quantityFormatter = new Intl.NumberFormat("ru-RU", {
  maximumFractionDigits: 4,
});

function formatQuantity(value: number): string {
  return quantityFormatter.format(value);
}

const subscribeNoop = () => () => {};
const getSearch = () => window.location.search;
const getServerSearch = () => null;

export function DeskSpecSheet() {
  const search = useSyncExternalStore(
    subscribeNoop,
    getSearch,
    getServerSearch,
  );

  useEffect(() => {
    document.documentElement.removeAttribute("data-url-pending");
  }, []);

  const prepared = useMemo<PreparedSpec | null>(() => {
    if (search === null) return null;

    const snapshot = parseDeskSnapshot(search);
    const spec = buildDeskSpec(snapshot);
    const dateLabel = new Intl.DateTimeFormat("ru-RU", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date());

    return {
      spec,
      dateLabel,
      configUrl: `${window.location.origin}/desk${spec.query}`,
    };
  }, [search]);

  if (!prepared) {
    return (
      <main className={styles.screen}>
        <div className={styles.toolbar}>
          <a href="/desk" className={styles.backLink}>
            ← К конфигуратору
          </a>
          <div className={styles.toolbarActions}>
            <span className={styles.toolbarHint}>
              A4 · печать или «Сохранить как PDF»
            </span>
            <button type="button" className={styles.printButton} disabled>
              Печать / Сохранить PDF
            </button>
          </div>
        </div>
        <div className={styles.loading}>Готовим спецификацию…</div>
      </main>
    );
  }

  const { spec, dateLabel, configUrl } = prepared;
  const dimensions =
    spec.summary.find((row) => row.label === "Габариты")?.value ?? "";
  const hasPanelLegend = spec.drawing.panelBoxes.some(
    (item) => item.kind === "side" || item.kind === "wing",
  );
  const hasBackPanelLegend = spec.drawing.panelBoxes.some(
    (item) => item.kind === "back",
  );
  const hasLegs = spec.drawing.legs.length > 0;

  return (
    <main className={styles.screen}>
      <div className={styles.toolbar}>
        <a href={`/desk${spec.query}`} className={styles.backLink}>
          ← К конфигуратору
        </a>
        <div className={styles.toolbarActions}>
          <span className={styles.toolbarHint}>
            A4 · печать или «Сохранить как PDF»
          </span>
          <button
            type="button"
            className={styles.printButton}
            onClick={() => window.print()}
          >
            Печать / Сохранить PDF
          </button>
        </div>
      </div>

      <article
        className={styles.sheet}
        aria-label="Спецификация и предварительная смета"
      >
        <header className={styles.docHeader}>
          <div>
            <p className={styles.brand}>Atelier 19</p>
            <h1 className={styles.docTitle}>
              Спецификация и предварительная смета
            </h1>
            <p className={styles.docSubtitle}>
              {spec.shapeLabel} · {dimensions}
            </p>
          </div>
          <dl className={styles.docMeta}>
            <div>
              <dt>Код</dt>
              <dd>{spec.code}</dd>
            </div>
            <div>
              <dt>Дата</dt>
              <dd>{dateLabel}</dd>
            </div>
          </dl>
        </header>
        <p className={styles.configLink}>
          <span>Ссылка на конфигурацию</span>
          <span className={styles.configUrl}>{configUrl}</span>
        </p>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Конфигурация</h2>
          <dl className={styles.summaryGrid}>
            {spec.summary.map((row) => (
              <div className={styles.summaryItem} key={row.label}>
                <dt>{row.label}</dt>
                <dd>{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <h2 className={styles.sectionTitle}>Разметка столешницы</h2>
            <span className={styles.sectionHint}>
              Вид сверху · размеры в мм
            </span>
          </div>
          <div className={styles.diagramFrame}>
            <SpecDiagram drawing={spec.drawing} />
            <ul className={styles.legend}>
              <li>
                <span
                  className={`${styles.legendMark} ${styles.legendMarkTop}`}
                />
                Столешница
              </li>
              {hasPanelLegend ? (
                <li>
                  <span
                    className={`${styles.legendMark} ${styles.legendMarkPanel}`}
                  />
                  Боковины и панели крыльев
                </li>
              ) : null}
              {hasBackPanelLegend ? (
                <li>
                  <span
                    className={`${styles.legendMark} ${styles.legendMarkBack}`}
                  />
                  Задник
                </li>
              ) : null}
              {hasLegs ? (
                <li>
                  <span
                    className={`${styles.legendMark} ${styles.legendMarkLeg}`}
                  />
                  Ножки
                </li>
              ) : null}
              {spec.pedestals.length > 0 ? (
                <>
                  <li>
                    <span
                      className={`${styles.legendMark} ${styles.legendMarkPedestal}`}
                    />
                    Тумба (номер в круге)
                  </li>
                  <li>
                    <span className={styles.legendArrow}>→</span>
                    Направление фасадов
                  </li>
                </>
              ) : null}
              {spec.drawing.corners.length > 0 ? (
                <li>R — радиус скругления, мм</li>
              ) : null}
            </ul>
          </div>
        </section>

        <div className={styles.composition}>
          {spec.composition.map((section) => (
            <section className={styles.compositionCard} key={section.id}>
              <h3>{section.title}</h3>
              <dl className={styles.pairList}>
                {section.rows.map((row) => (
                  <div key={row.label}>
                    <dt>{row.label}</dt>
                    <dd>{row.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>

        {spec.pedestals.length > 0 ? (
          <section className={styles.section}>
            <h2 className={styles.sectionTitle}>Тумбы</h2>
            <div className={`${styles.tableWrap} ${styles.tableWrapCards}`}>
              <table className={styles.pedestalTable}>
                <thead>
                  <tr>
                    <th>№</th>
                    <th>Габариты, мм</th>
                    <th>Центр X / Y, мм</th>
                    <th>Направление фасадов</th>
                    <th>Установка</th>
                    <th>Секции</th>
                    <th>Ручка / материал фасада</th>
                    <th>Примечание</th>
                  </tr>
                </thead>
                <tbody>
                  {spec.pedestals.map((pedestal) => (
                    <tr key={pedestal.index}>
                      <td data-label="Тумба">
                        <span className={styles.cellValue}>
                          {pedestal.index}
                        </span>
                      </td>
                      <td data-label="Габариты">
                        <span className={styles.cellValue}>
                          {pedestal.width} × {pedestal.depth}
                        </span>
                      </td>
                      <td data-label="Центр X / Y">
                        <span className={styles.cellValue}>
                          {pedestal.centerFromLeft} /{" "}
                          {pedestal.centerFromBack}
                        </span>
                      </td>
                      <td data-label="Направление фасадов">
                        <span className={styles.cellValue}>
                          {pedestal.facingLabel}
                          {pedestal.manualFacing ? " · вручную" : ""}
                        </span>
                      </td>
                      <td data-label="Установка">
                        <span className={styles.cellValue}>
                          {pedestal.mountingLabel}
                        </span>
                      </td>
                      <td data-label="Секции">
                        <span className={styles.cellValue}>
                          {pedestal.rowsSummary}
                        </span>
                      </td>
                      <td data-label="Ручка / материал">
                        <span className={styles.cellValue}>
                          <span>{pedestal.handleLabel}</span>
                          <span className={styles.itemDetail}>
                            {pedestal.facadeMaterialLabel}
                          </span>
                        </span>
                      </td>
                      <td data-label="Примечание">
                        <span className={styles.cellValue}>
                          {pedestal.note ?? "—"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Смета</h2>
          <div className={styles.tableWrap}>
            <table className={styles.estimateTable}>
              <thead>
                <tr>
                  <th>Позиция</th>
                  <th className={styles.numCol}>Кол-во</th>
                  <th>Ед.</th>
                  <th className={styles.numCol}>Цена</th>
                  <th className={styles.numCol}>Сумма</th>
                </tr>
              </thead>
              <tbody>
                {spec.estimate.groups.map((group) => (
                  <Fragment key={group.id}>
                    <tr className={styles.groupRow}>
                      <td colSpan={4}>{group.title}</td>
                      <td className={styles.numCell}>
                        {formatPrice(group.subtotal)}
                      </td>
                    </tr>
                    {group.items.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <span className={styles.itemLabel}>
                            {item.label}
                          </span>
                          {item.detail ? (
                            <span className={styles.itemDetail}>
                              {item.detail}
                            </span>
                          ) : null}
                        </td>
                        <td className={styles.numCell}>
                          {formatQuantity(item.quantity)}
                        </td>
                        <td>{item.unit}</td>
                        <td className={styles.numCell}>
                          {formatPrice(item.unitPrice)}
                        </td>
                        <td className={styles.numCell}>
                          {formatPrice(item.amount)}
                        </td>
                      </tr>
                    ))}
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                {spec.estimate.adjustment !== 0 ? (
                  <tr>
                    <td colSpan={4}>Округление стоимости</td>
                    <td className={styles.numCell}>
                      {formatPrice(spec.estimate.adjustment)}
                    </td>
                  </tr>
                ) : null}
                <tr className={styles.totalRow}>
                  <td colSpan={4}>Итого предварительно</td>
                  <td className={styles.numCell}>
                    {formatPrice(spec.estimate.total)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className={styles.disclaimer}>{spec.estimate.disclaimer}</p>
        </section>

        <section className={styles.section}>
          <h2 className={styles.sectionTitle}>Примечания</h2>
          <ul className={styles.notes}>
            {spec.notes.map((note, index) => (
              <li key={`${index}:${note}`}>{note}</li>
            ))}
          </ul>
        </section>

        <footer className={styles.docFooter}>
          <span>Atelier 19 · Спецификация {spec.code}</span>
          <span>{configUrl}</span>
        </footer>
      </article>
    </main>
  );
}
