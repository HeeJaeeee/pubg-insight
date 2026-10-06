import index from "@/v2/assets/asset-index.generated.json";
import { resolveAttachment, resolveWeapon } from "@/v2/assets/registry";
import { Label } from "@/v2/foundation/primitives";
import { SiteHeader } from "@/v2/shell/SiteHeader";

type Group = Record<string, [string, number | null, number | null]>;

const NEWS_ART_ITEMS = [
  ...["Item_Weapon_CoverStructDropHandFlare_C", "Item_Weapon_Ziplinegun_C", "Item_Weapon_PackageFlare_C", "Item_Weapon_Julies_Kar98k_C"].map(
    (id) => resolveWeapon(id),
  ),
  resolveAttachment("Item_Attach_Weapon_Upper_Thermal_C"),
];

const SECTIONS: Array<{ key: keyof typeof index; title: string; size: number; cover?: boolean }> = [
  { key: "mapSelection", title: "Map selection", size: 220, cover: true },
  { key: "maps", title: "Maps (No text / Main)", size: 160, cover: true },
  { key: "insignias", title: "Rank insignias", size: 96 },
  { key: "killfeed", title: "Killfeed", size: 48 },
  { key: "hud", title: "HUD silhouettes", size: 72 },
  { key: "weaponMasteryMedals", title: "Weapon mastery medals", size: 64 },
  { key: "vehicles", title: "Vehicles", size: 120 },
];

export default function LabAssets() {
  return (
    <>
      <SiteHeader homeHref="/lab" nav={false} />
      <main id="main-content" style={{ padding: "40px var(--v2-gutter) 80px", display: "grid", gap: 40 }}>
        <section style={{ display: "grid", gap: 12 }} data-lab="news-art">
          <Label marker>Official news-art crops (registry-resolved) · {NEWS_ART_ITEMS.length}</Label>
          <ul style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 2, margin: 0, padding: 0, listStyle: "none" }}>
            {NEWS_ART_ITEMS.map(({ id, name, icon }) => (
              <li key={id} style={{ display: "grid", gap: 6, padding: 8, background: "var(--v2-steel-1)" }}>
                {icon ? <img src={icon.src} alt="" style={{ width: "100%", aspectRatio: "16 / 9" }} /> : null}
                <span style={{ fontSize: 14, color: "var(--v2-ink)" }}>{name}</span>
                <span style={{ fontSize: 11, color: "var(--v2-ink-3)", overflowWrap: "anywhere" }}>{id}</span>
              </li>
            ))}
          </ul>
        </section>
        <p style={{ margin: 0, color: "var(--v2-ink-3)", fontSize: 13 }}>pubg/api-assets @ {index.source_commit.slice(0, 12)}</p>
        {SECTIONS.map(({ key, title, size, cover }) => {
          const group = index[key] as unknown as Group;
          const entries = Object.entries(group).filter(([stem]) => key !== "maps" || stem.includes("No_Text"));
          return (
            <section key={key} style={{ display: "grid", gap: 12 }}>
              <Label marker>
                {title} · {entries.length}
              </Label>
              <ul style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${size}px, 1fr))`, gap: 2, margin: 0, padding: 0, listStyle: "none" }}>
                {entries.map(([stem, [src]]) => (
                  <li key={stem} style={{ display: "grid", gap: 6, padding: 8, background: "var(--v2-steel-1)" }}>
                    <img
                      src={src}
                      alt=""
                      loading="lazy"
                      style={{ width: "100%", aspectRatio: cover ? "16 / 9" : "1", objectFit: cover ? "cover" : "contain" }}
                    />
                    <span style={{ fontSize: 11, color: "var(--v2-ink-3)", overflowWrap: "anywhere" }}>{stem}</span>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </main>
    </>
  );
}
