"use client";
import { useTranslations } from "@/i18n/useTranslations";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Action, Field } from "@/ui/index";

export interface PlayerSearchFormProps {
  defaultPlatform?: string;
  defaultPlayerName?: string;
  isLoading?: boolean;
}

const PLATFORMS = [
  { value: "steam", label: "Steam" },
  { value: "kakao", label: "Kakao" },
  { value: "xbox", label: "Xbox" },
  { value: "psn", label: "PlayStation" },
] as const;

export function PlayerSearchForm({
  defaultPlatform = "steam",
  defaultPlayerName = "",
  isLoading = false,
}: PlayerSearchFormProps) {
    const t = useTranslations();
  const router = useRouter();
  const [platform, setPlatform] = useState(defaultPlatform);
  const [playerName, setPlayerName] = useState(defaultPlayerName);
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = playerName.trim();
    if (!trimmed) {
      setError("플레이어 닉네임을 입력해 주세요.");
      return;
    }
    setError(null);
    router.push(`/players/${platform}/${encodeURIComponent(trimmed)}`);
  }

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        display: "flex",
        gap: "var(--space-3)",
        alignItems: "flex-end",
        flexWrap: "wrap",
        maxWidth: "100%",
      }}
    >
      <Field label={t('플랫폼')} inputID="search-platform">
        <select
          id="search-platform"
          aria-label={t('플랫폼')}
          value={platform}
          onChange={(e) => setPlatform(e.target.value)}
          style={{
            minHeight: "44px",
            padding: "0 var(--space-3)",
            background: "var(--color-surface)",
            color: "var(--color-text)",
            border: "1px solid var(--color-divider)",
            borderRadius: "var(--radius-sm)",
            fontSize: "0.875rem",
          }}
        >
          {PLATFORMS.map((p) => (
            <option key={p.value} value={p.value}>
              {p.label}
            </option>
          ))}
        </select>
      </Field>

      <Field label={t('플레이어 닉네임')} inputID="search-nickname">
        <input
          id="search-nickname"
          type="text"
          aria-label={t('플레이어 닉네임')}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "search-nickname-error" : undefined}
          placeholder={t('PUBG 닉네임 입력')}
          value={playerName}
          onChange={(e) => setPlayerName(e.target.value)}
          style={{
            minHeight: "44px",
            padding: "0 var(--space-3)",
            background: "var(--color-surface)",
            color: "var(--color-text)",
            border: error
              ? "1px solid var(--color-danger)"
              : "1px solid var(--color-divider)",
            borderRadius: "var(--radius-sm)",
            fontSize: "0.875rem",
            minWidth: "min(240px, 100%)",
            maxWidth: "100%",
          }}
        />
      </Field>

      <Action
        label={t('검색')}
        type="submit"
        tone="primary"
        isLoading={isLoading}
      />
      {error ? (
        <span
          id="search-nickname-error"
          role="alert"
          style={{
            color: "var(--color-danger)",
            fontSize: "0.8125rem",
            width: "100%",
          }}
        >
          {error}
        </span>
      ) : null}
    </form>
  );
}

PlayerSearchForm.displayName = "PlayerSearchForm";
