import type { MetadataRoute } from "next";

import { INDEXABLE_PATHS, localizedUrl } from "@/seo";

// one <url> per language version, each listing both alternates
export default function sitemap(): MetadataRoute.Sitemap {
  return INDEXABLE_PATHS.flatMap((path) => {
    const languages = { ko: localizedUrl(path, "ko"), en: localizedUrl(path, "en") };
    return [
      { url: languages.ko, alternates: { languages } },
      { url: languages.en, alternates: { languages } },
    ];
  });
}
