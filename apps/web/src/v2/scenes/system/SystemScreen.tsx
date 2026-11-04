import { useTranslations } from "@/i18n/useTranslations";
import { Link } from "@/i18n/navigation";
import type { ReactNode } from "react";

import { resolveMap } from "@/v2/assets/registry";
import styles from "@/v2/scenes/system/system.module.css";

export interface SystemScreenProps {
  code: string;
  title: string;
  body: string;
  actions?: ReactNode;
}

/** 404 / error screen over a darkened official map scene (Miramar: an empty desert). */
export function SystemScreen({ code, title, body, actions }: SystemScreenProps) {
    const t = useTranslations();
  const map = resolveMap("Desert_Main");
  const art = map.theme ?? map.selection;
  return (
    <section className={styles.screen} data-v2-dark="" aria-labelledby="v2-system-title">
      {art ? <img className={styles.art} src={art.src} alt="" aria-hidden="true" decoding="async" /> : null}
      <div className={styles.copy}>
        <h1 id="v2-system-title" className={styles.title}>
          {title}
        </h1>
        <p className={styles.body}>{body}</p>
        <div className={styles.actions}>
          {actions ?? (
            <Link href="/" className={styles.primary}>
              {t("홈으로")}</Link>
          )}
        </div>
      </div>
    </section>
  );
}

export { styles as systemStyles };
