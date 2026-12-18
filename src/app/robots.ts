import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/report", "/track"],
        disallow: [
          "/admin",
          "/tech",
          "/dashboard",
          "/inventory",
          "/procurements",
          "/assets",
          "/pm",
          "/qr-codes",
          "/profile",
          "/tickets",
          "/floor-plan",
          "/api/",
        ],
      },
    ],
  };
}
