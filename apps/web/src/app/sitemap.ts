import type { MetadataRoute } from "next";

import { INDEXABLE_PATHS, localizedUrl } from "@/seo";
import { LOBBY_MAPS, mapSlug } from "@/v2/assets/registry";

// one <url> per language version, each listing both alternates
export default function sitemap(): MetadataRoute.Sitemap {
  const paths = [...INDEXABLE_PATHS, ...LOBBY_MAPS.map(mapSlug).filter((slug) => slug !== null).map((slug) => `/maps/${slug}`)];
  return paths.flatMap((path) => {
    const languages = { ko: localizedUrl(path, "ko"), en: localizedUrl(path, "en") };
    return [
      { url: languages.ko, alternates: { languages } },
      { url: languages.en, alternates: { languages } },
    ];
  });
}
