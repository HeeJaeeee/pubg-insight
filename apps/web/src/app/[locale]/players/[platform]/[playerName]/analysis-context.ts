export interface AnalysisSelectionPatch {
  weaponId?: string | null;
  attachmentId?: string | null;
}

export function buildAnalysisSelectionHref(
  playerHref: string,
  currentSearch: string,
  patch: AnalysisSelectionPatch,
): string {
  const searchParams = new URLSearchParams(currentSearch);

  if (patch.weaponId !== undefined) {
    if (patch.weaponId) {
      searchParams.set("weapon", patch.weaponId);
    } else {
      searchParams.delete("weapon");
    }
  }

  if (patch.attachmentId !== undefined) {
    if (patch.attachmentId) {
      searchParams.set("attachment", patch.attachmentId);
    } else {
      searchParams.delete("attachment");
    }
  }

  const query = searchParams.toString();
  return playerHref + (query ? `?${query}` : "") + "#weapons";
}
