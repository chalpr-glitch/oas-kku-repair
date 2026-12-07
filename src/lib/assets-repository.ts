import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import rawAssets from "../../seed-assets.json";
import { getFirebaseClient } from "@/lib/firebase";
import type {
  AssetItem,
  AssetStatus,
  AssetType,
  OasLocation,
  RepairCategory,
} from "@/types/repair";

export const SEED_ASSETS: AssetItem[] = rawAssets as AssetItem[];

const ASSETS_STORAGE_KEY = "oas_repair_demo_assets_v1";

export const ASSET_TYPE_META: Record<
  AssetType,
  { label: string; defaultCategory: RepairCategory; badgeClass: string }
> = {
  ac: {
    label: "เครื่องปรับอากาศ (แอร์)",
    defaultCategory: "ac",
    badgeClass: "bg-cyan-50 text-cyan-800 border-cyan-200",
  },
  computer: {
    label: "คอมพิวเตอร์ / โน้ตบุ๊ก",
    defaultCategory: "it_computer",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  printer: {
    label: "เครื่องพิมพ์ / สแกนเนอร์",
    defaultCategory: "it_computer",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  av_equipment: {
    label: "โปรเจคเตอร์ / โสตทัศนูปกรณ์",
    defaultCategory: "other",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  cctv: {
    label: "กล้องวงจรปิด (CCTV)",
    defaultCategory: "it_computer",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  fire_extinguisher: {
    label: "ถังดับเพลิง",
    defaultCategory: "other",
    badgeClass: "bg-rose-50 text-rose-800 border-rose-200",
  },
  fire_hose: {
    label: "สายดับเพลิง / ตู้ FHC",
    defaultCategory: "other",
    badgeClass: "bg-orange-50 text-orange-800 border-orange-200",
  },
  manual_call_point: {
    label: "อุปกรณ์แจ้งเหตุแบบดึง (M)",
    defaultCategory: "electrical",
    badgeClass: "bg-yellow-50 text-yellow-800 border-yellow-300",
  },
  alarm_bell: {
    label: "กระดิ่งแจ้งเหตุเพลิงไหม้ (B)",
    defaultCategory: "electrical",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-300",
  },
  emergency_exit: {
    label: "ป้ายทางหนีไฟ / ไฟฉุกเฉิน (EXIT)",
    defaultCategory: "electrical",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-300",
  },
  other: {
    label: "ครุภัณฑ์อื่นๆ",
    defaultCategory: "other",
    badgeClass: "bg-stone-100 text-stone-800 border-stone-200",
  },
};

export const SAFETY_ASSET_TYPES: AssetType[] = [
  "cctv",
  "fire_extinguisher",
  "fire_hose",
  "manual_call_point",
  "alarm_bell",
  "emergency_exit",
];

export function isSafetyAssetType(type: AssetType): boolean {
  return SAFETY_ASSET_TYPES.includes(type);
}

export const ASSET_STATUS_META: Record<
  AssetStatus,
  { label: string; badgeClass: string }
> = {
  active: {
    label: "ใช้งานปกติ",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  under_repair: {
    label: "กำลังส่งซ่อม / ชำรุด",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  decommissioned: {
    label: "รอจำหน่าย / เลิกใช้งาน",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
  },
};

function readDemoAssets(): AssetItem[] {
  if (typeof window === "undefined") return SEED_ASSETS;
  const raw = window.localStorage.getItem(ASSETS_STORAGE_KEY);
  if (!raw) {
    window.localStorage.setItem(
      ASSETS_STORAGE_KEY,
      JSON.stringify(SEED_ASSETS)
    );
    return SEED_ASSETS;
  }
  return JSON.parse(raw) as AssetItem[];
}

function writeDemoAssets(items: AssetItem[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ASSETS_STORAGE_KEY, JSON.stringify(items));
}

export async function fetchAssets(): Promise<AssetItem[]> {
  const fb = getFirebaseClient();
  if (!fb) return readDemoAssets();
  if (!fb.auth.currentUser) {
    try {
      const res = await fetch("/api/public-catalog", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          assets?: AssetItem[];
        };
        if (data.ok && Array.isArray(data.assets) && data.assets.length > 0) {
          return data.assets;
        }
      }
    } catch {
      // fallback to seed below
    }
    return SEED_ASSETS;
  }
  try {
    const snap = await getDocs(collection(fb.db, "assets"));
    if (snap.empty) return SEED_ASSETS;
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<AssetItem, "id">),
    }));
  } catch {
    return SEED_ASSETS;
  }
}

export async function fetchAssetById(
  assetId: string
): Promise<AssetItem | null> {
  const fb = getFirebaseClient();
  if (!fb) {
    return readDemoAssets().find((a) => a.id === assetId) ?? null;
  }
  const snap = await getDoc(doc(fb.db, "assets", assetId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<AssetItem, "id">) };
}

function normalizeMapCoords(
  coords?: { x: number; y: number } | null
): { x: number; y: number } | null {
  if (!coords) return null;
  const x = Math.max(0, Math.min(100, Math.round(coords.x * 10) / 10));
  const y = Math.max(0, Math.min(100, Math.round(coords.y * 10) / 10));
  return { x, y };
}

export async function createAssetItem(input: {
  assetCode: string;
  name: string;
  assetType: AssetType;
  brandModel: string;
  serialNo: string;
  location: OasLocation;
  purchaseYear: string;
  warrantyUntil: string;
  notes: string;
  mapCoords?: { x: number; y: number } | null;
}): Promise<AssetItem> {
  const nowIso = new Date().toISOString();
  const id = `AST-${Date.now()}`;
  const item: AssetItem = {
    id,
    assetCode: input.assetCode.trim(),
    name: input.name.trim(),
    assetType: input.assetType,
    category: ASSET_TYPE_META[input.assetType].defaultCategory,
    brandModel: input.brandModel.trim(),
    serialNo: input.serialNo.trim(),
    locationId: input.location.id,
    roomLabel: `ห้อง ${input.location.roomCode} — ${input.location.name}`,
    purchaseYear: input.purchaseYear.trim(),
    warrantyUntil: input.warrantyUntil.trim(),
    status: "active",
    notes: input.notes.trim(),
    updatedAt: nowIso,
    mapCoords: normalizeMapCoords(input.mapCoords),
  };

  const fb = getFirebaseClient();
  if (!fb) {
    writeDemoAssets([item, ...readDemoAssets()]);
    return item;
  }
  await setDoc(doc(fb.db, "assets", id), item);
  return item;
}

export async function updateAssetItem(
  asset: AssetItem,
  input: {
    assetCode: string;
    name: string;
    assetType: AssetType;
    brandModel: string;
    serialNo: string;
    location: OasLocation;
    purchaseYear: string;
    warrantyUntil: string;
    status: AssetStatus;
    notes: string;
    mapCoords?: { x: number; y: number } | null;
  }
): Promise<AssetItem> {
  const nowIso = new Date().toISOString();
  const resolvedCoords =
    input.mapCoords !== undefined
      ? normalizeMapCoords(input.mapCoords)
      : normalizeMapCoords(asset.mapCoords);
  const updated: AssetItem = {
    ...asset,
    assetCode: input.assetCode.trim(),
    name: input.name.trim(),
    assetType: input.assetType,
    category: ASSET_TYPE_META[input.assetType].defaultCategory,
    brandModel: input.brandModel.trim(),
    serialNo: input.serialNo.trim(),
    locationId: input.location.id,
    roomLabel: `ห้อง ${input.location.roomCode} — ${input.location.name}`,
    purchaseYear: input.purchaseYear.trim(),
    warrantyUntil: input.warrantyUntil.trim(),
    status: input.status,
    notes: input.notes.trim(),
    updatedAt: nowIso,
    mapCoords: resolvedCoords,
  };

  const fb = getFirebaseClient();
  if (!fb) {
    writeDemoAssets(
      readDemoAssets().map((a) => (a.id === asset.id ? updated : a))
    );
    return updated;
  }
  await updateDoc(doc(fb.db, "assets", asset.id), {
    assetCode: updated.assetCode,
    name: updated.name,
    assetType: updated.assetType,
    category: updated.category,
    brandModel: updated.brandModel,
    serialNo: updated.serialNo,
    locationId: updated.locationId,
    roomLabel: updated.roomLabel,
    purchaseYear: updated.purchaseYear,
    warrantyUntil: updated.warrantyUntil,
    status: updated.status,
    notes: updated.notes,
    updatedAt: nowIso,
    mapCoords: resolvedCoords,
  });
  return updated;
}

export async function updateAssetMapCoords(
  asset: AssetItem,
  mapCoords: { x: number; y: number } | null,
  location?: OasLocation
): Promise<AssetItem> {
  const nowIso = new Date().toISOString();
  const normalized = normalizeMapCoords(mapCoords);
  const updated: AssetItem = {
    ...asset,
    mapCoords: normalized,
    ...(location
      ? {
          locationId: location.id,
          roomLabel: `ห้อง ${location.roomCode} — ${location.name}`,
        }
      : {}),
    updatedAt: nowIso,
  };

  const fb = getFirebaseClient();
  if (!fb) {
    writeDemoAssets(
      readDemoAssets().map((a) => (a.id === asset.id ? updated : a))
    );
    return updated;
  }
  await updateDoc(doc(fb.db, "assets", asset.id), {
    mapCoords: normalized,
    ...(location
      ? {
          locationId: updated.locationId,
          roomLabel: updated.roomLabel,
        }
      : {}),
    updatedAt: nowIso,
  });
  return updated;
}

export async function deleteAssetItem(assetId: string): Promise<void> {
  const fb = getFirebaseClient();
  if (!fb) {
    writeDemoAssets(readDemoAssets().filter((a) => a.id !== assetId));
    return;
  }
  await deleteDoc(doc(fb.db, "assets", assetId));
}

export async function updateAssetLocation(
  asset: AssetItem,
  location: OasLocation
): Promise<AssetItem> {
  const nowIso = new Date().toISOString();
  const updated: AssetItem = {
    ...asset,
    locationId: location.id,
    roomLabel: `ห้อง ${location.roomCode} — ${location.name}`,
    updatedAt: nowIso,
  };

  const fb = getFirebaseClient();
  if (!fb) {
    writeDemoAssets(
      readDemoAssets().map((a) => (a.id === asset.id ? updated : a))
    );
    return updated;
  }
  await updateDoc(doc(fb.db, "assets", asset.id), {
    locationId: updated.locationId,
    roomLabel: updated.roomLabel,
    updatedAt: nowIso,
  });
  return updated;
}

export async function updateAssetStatus(
  asset: AssetItem,
  status: AssetStatus,
  notes?: string
): Promise<AssetItem> {
  const nowIso = new Date().toISOString();
  const updated: AssetItem = {
    ...asset,
    status,
    notes: notes !== undefined ? notes.trim() : asset.notes,
    updatedAt: nowIso,
  };

  const fb = getFirebaseClient();
  if (!fb) {
    writeDemoAssets(
      readDemoAssets().map((a) => (a.id === asset.id ? updated : a))
    );
    return updated;
  }
  await updateDoc(doc(fb.db, "assets", asset.id), {
    status: updated.status,
    notes: updated.notes,
    updatedAt: nowIso,
  });
  return updated;
}

export function exportAssetsCsv(assets: AssetItem[]): void {
  const headers = [
    "หมายเลขครุภัณฑ์",
    "ชื่ออุปกรณ์",
    "ประเภท",
    "ยี่ห้อ/รุ่น",
    "Serial No.",
    "สถานที่ติดตั้ง",
    "ปีที่จัดซื้อ",
    "หมดประกัน",
    "สถานะ",
    "หมายเหตุ",
  ];
  const escape = (v: unknown) => {
    const s = String(v ?? "");
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = assets.map((a) => [
    a.assetCode,
    a.name,
    ASSET_TYPE_META[a.assetType].label,
    a.brandModel,
    a.serialNo,
    a.roomLabel,
    a.purchaseYear,
    a.warrantyUntil,
    ASSET_STATUS_META[a.status].label,
    a.notes,
  ]);
  const bom = "\uFEFF";
  const csv = [
    headers.map(escape).join(","),
    ...rows.map((r) => r.map(escape).join(",")),
  ].join("\r\n");

  const blob = new Blob([bom + csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `oas-kku-assets-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
