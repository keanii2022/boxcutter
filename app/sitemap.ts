import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: "https://boxcuttersf.com",
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 1,
    },
    {
      url: "https://boxcuttersf.com/tools",
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    { url: "https://boxcuttersf.com/privacy", changeFrequency: "yearly", priority: 0.2 },
    { url: "https://boxcuttersf.com/terms", changeFrequency: "yearly", priority: 0.2 },
  ];
}
