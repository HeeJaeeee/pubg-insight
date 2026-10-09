import { notFound } from "next/navigation";

/**
 * Unmatched URLs under a locale. Without this route Next falls back to its stock English 404
 * (Times New Roman); calling notFound() here renders the v2 404 (`../not-found.tsx`) with a 404 status.
 */
export default function UnmatchedPage() {
  notFound();
}
