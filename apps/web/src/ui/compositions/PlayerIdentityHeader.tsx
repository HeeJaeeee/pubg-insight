import styles from "@/ui/compositions/compositions.module.css";

export interface PlayerIdentityHeaderProps {
  playerName: string;
  platform: string;
  contextLabel?: string;
}

export function PlayerIdentityHeader({
  playerName,
  platform,
  contextLabel,
}: PlayerIdentityHeaderProps) {
  return (
    <header data-object="player" className={styles.playerIdentity}>
      <div className={`${styles.eyebrow} t-label`}>
        <span>PUBG PLAYER</span>
        <span aria-label={`플랫폼 ${platform}`}>{platform}</span>
      </div>
      <h1 className={`${styles.playerName} t-display`}>{playerName}</h1>
      {contextLabel ? (
        <p className={`${styles.contextLabel} t-body`}>{contextLabel}</p>
      ) : null}
    </header>
  );
}

PlayerIdentityHeader.displayName = "PlayerIdentityHeader";
