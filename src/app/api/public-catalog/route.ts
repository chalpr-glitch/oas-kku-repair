import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import admin from "firebase-admin";
import rawLocations from "../../../../seed-locations.json";
import rawAssets from "../../../../seed-assets.json";
import type { AssetItem, OasLocation } from "@/types/repair";

const SEED_LOCATIONS = rawLocations as OasLocation[];
const SEED_ASSETS = rawAssets as AssetItem[];

function getAdminDb(): admin.firestore.Firestore | null {
  try {
    if (admin.apps.length > 0) {
      return admin.firestore();
    }

    const rawEnvJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
    if (rawEnvJson) {
      const jsonText = rawEnvJson.startsWith("{")
        ? rawEnvJson
        : Buffer.from(rawEnvJson, "base64").toString("utf8");
      const serviceAccount = JSON.parse(jsonText);
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
      return admin.firestore();
    }

    const serviceAccountPath =
      process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS ||
      path.join(process.cwd(), "service-account.json");

    if (!fs.existsSync(serviceAccountPath)) {
      return null;
    }
    const serviceAccount = JSON.parse(
      fs.readFileSync(serviceAccountPath, "utf8")
    );
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
    return admin.firestore();
  } catch (err) {
    console.error("public-catalog Admin SDK init error:", err);
    return null;
  }
}

export async function GET() {
  const db = getAdminDb();
  if (!db) {
    return NextResponse.json(
      {
        ok: true,
        mode: "demo",
        locations: SEED_LOCATIONS.filter((l) => l.isActive !== false),
        assets: SEED_ASSETS,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const [locSnap, assetSnap] = await Promise.all([
      db.collection("locations").get(),
      db.collection("assets").get(),
    ]);

    const locations: OasLocation[] = locSnap.empty
      ? SEED_LOCATIONS.filter((l) => l.isActive !== false)
      : locSnap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<OasLocation, "id">),
          }))
          .filter((l) => l.isActive !== false);

    // Return only non-sensitive asset catalog fields for QR public report
    const assets: AssetItem[] = assetSnap.empty
      ? SEED_ASSETS
      : assetSnap.docs.map((d) => {
          const data = d.data() as Omit<AssetItem, "id">;
          return {
            id: d.id,
            assetCode: data.assetCode || "",
            name: data.name || "",
            assetType: data.assetType || "other",
            category: data.category || "other",
            brandModel: data.brandModel || "",
            serialNo: "",
            locationId: data.locationId || "",
            roomLabel: data.roomLabel || "",
            purchaseYear: data.purchaseYear || "",
            warrantyUntil: "",
            status: data.status || "active",
            notes: "",
            updatedAt: data.updatedAt || "",
            mapCoords: data.mapCoords ?? null,
          };
        });

    return NextResponse.json(
      { ok: true, mode: "firebase", locations, assets },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("public-catalog GET error:", err);
    return NextResponse.json(
      {
        ok: true,
        mode: "fallback",
        locations: SEED_LOCATIONS.filter((l) => l.isActive !== false),
        assets: SEED_ASSETS,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
}
