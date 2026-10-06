import { useTranslations } from "@/i18n/useTranslations";
import { Link } from "@/i18n/navigation";

import type { LegalBlock, LegalDocumentModel } from "@/v2/legal/document";
import styles from "@/v2/scenes/legal/legal.module.css";

export interface LegalDocumentProps {
  doc: LegalDocumentModel;
  /** The other legal document ("이용약관" ⇄ "개인정보 처리방침"). */
  sibling: { label: string; href: string };
  /** false = operator identity not configured for this build. */
  configured: boolean;
}

function Block({ block }: { block: LegalBlock }) {
    const t = useTranslations();
  switch (block.kind) {
    case "p":
      return <p>{t(block.text)}</p>;
    case "note":
      return <p className={styles.note}>{t(block.text)}</p>;
    case "list": {
      const Tag = block.ordered ? "ol" : "ul";
      return (
        <Tag className={styles.list}>
          {block.items.map((item) => (
            <li key={item}>{t(item)}</li>
          ))}
        </Tag>
      );
    }
    case "table":
      return (
        <div className={styles.tableWrap} role="region" aria-label={t(block.caption)} tabIndex={0}>
          <table className={styles.table}>
            <caption>{t(block.caption)}</caption>
            <thead>
              <tr>
                {block.head.map((h) => (
                  <th key={h} scope="col">
                    {t(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row.join("|")}>
                  {row.map((cell, i) =>
                    i === 0 ? (
                      <th key={i} scope="row">
                        {t(cell)}
                      </th>
                    ) : (
                      <td key={i}>{t(cell)}</td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "links":
      return (
        <ul className={styles.links}>
          {block.items.map((l) => (
            <li key={l.href}>
              <a href={l.href} target="_blank" rel="noopener noreferrer">
                {t(l.label)}
              </a>
              <span>{t(l.detail)}</span>
            </li>
          ))}
        </ul>
      );
  }
}

/** Long-form legal page: table of contents + numbered sections, readable at 390px. */
export function LegalDocument({ doc, sibling, configured }: LegalDocumentProps) {
    const t = useTranslations();
  return (
    <article className={styles.page} aria-labelledby="v2-legal-title">
      <header className={styles.head}>
        <h1 id="v2-legal-title" className={styles.title}>
          {t(doc.title)}
        </h1>
        <p className={styles.meta}>
          <span className="v2-facts">
            <span>{t("시행일")}{" "}{doc.effectiveDate}</span>
            <span>{t("버전")}{" "}{doc.version}</span>
            <Link href={sibling.href}>{t(sibling.label)}</Link>
          </span>
        </p>
        {!configured ? (
          <p className={styles.warn} role="note">
            {t("운영자 정보(성명·연락처)가 이 빌드에 설정되지 않았습니다. 공개 전에 NEXT_PUBLIC_LEGAL_OPERATOR_NAME과 NEXT_PUBLIC_LEGAL_CONTACT_EMAIL을 설정해야 합니다.")}</p>
        ) : null}
        <p className={styles.lead}>{t(doc.lead)}</p>
      </header>

      <div className={styles.body}>
        <nav className={styles.toc} aria-label={t('목차')}>
          <ol>
            {doc.sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`}>{t(s.title)}</a>
              </li>
            ))}
          </ol>
        </nav>
        <div className={styles.sections}>
          {doc.sections.map((s) => (
            <section key={s.id} id={s.id} className={styles.section} aria-labelledby={`${s.id}-h`}>
              <h2 id={`${s.id}-h`}>{t(s.title)}</h2>
              {s.blocks.map((b, i) => (
                <Block key={i} block={b} />
              ))}
            </section>
          ))}
          <section className={styles.section} aria-labelledby="v2-legal-history">
            <h2 id="v2-legal-history">{t('변경 이력')}</h2>
            <ul className={styles.list}>
              <li>
                {doc.effectiveDate} {t("시행 — 최초 제정 (버전")}{" "}{doc.version})
              </li>
            </ul>
          </section>
        </div>
      </div>
    </article>
  );
}
