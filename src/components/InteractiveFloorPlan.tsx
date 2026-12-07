"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Box,
  CheckCircle2,
  Cpu,
  Crosshair,
  Droplets,
  ExternalLink,
  Flame,
  ImagePlus,
  Layers,
  Map,
  MapPin,
  Minimize2,
  Move,
  PlusCircle,
  RotateCcw,
  Video,
  Wrench,
  X,
} from "lucide-react";
import { Drawer, FloatingToast } from "@/components/AstryxPrimitives";
import {
  findNearestRoomId,
  FloorPlan3D,
  getAssetSlabPercent,
  ROOM_LAYOUT_3D,
  SLAB_HEIGHT,
  SLAB_WIDTH,
} from "@/components/FloorPlan3D";
import { useAuth } from "@/context/AuthContext";
import {
  ASSET_STATUS_META,
  ASSET_TYPE_META,
  createAssetItem,
  fetchAssets,
  updateAssetMapCoords,
} from "@/lib/assets-repository";
import {
  CATEGORY_MAP,
  formatThaiDateTime,
  isStockManagerUser,
  isTechnicianUser,
  PRIORITY_META,
  STATUS_META,
  ZONE_LABELS,
} from "@/lib/constants";
import type {
  AssetItem,
  AssetType,
  OasLocation,
  RepairTicket,
} from "@/types/repair";

interface InteractiveFloorPlanProps {
  locations: OasLocation[];
  tickets: RepairTicket[];
  compact?: boolean;
  initialAssetId?: string | null;
}

type PinSeverity = "critical" | "in_progress" | "procurement" | "normal";
type SafetyAssetType = "cctv" | "fire_extinguisher" | "fire_hose";

const SAFETY_TYPES: SafetyAssetType[] = [
  "cctv",
  "fire_extinguisher",
  "fire_hose",
];

function isSafetyAsset(asset: AssetItem): boolean {
  return (
    asset.assetType === "cctv" ||
    asset.assetType === "fire_extinguisher" ||
    asset.assetType === "fire_hose"
  );
}

function getRoomSeverity(roomTickets: RepairTicket[]): PinSeverity {
  const active = roomTickets.filter(
    (t) => t.status !== "completed" && t.status !== "cancelled"
  );
  if (active.length === 0) return "normal";

  if (
    active.some(
      (t) =>
        t.status === "pending" ||
        t.status === "assigned" ||
        t.priority === "urgent"
    )
  ) {
    return "critical";
  }
  if (active.some((t) => t.status === "waiting_procurement")) {
    return "procurement";
  }
  return "in_progress";
}

const PIN_STYLES: Record<
  PinSeverity,
  {
    bg: string;
    ring: string;
    text: string;
    pulse: boolean;
    label: string;
  }
> = {
  critical: {
    bg: "bg-red-600",
    ring: "ring-red-300",
    text: "text-white",
    pulse: true,
    label: "รอดำเนินการ / เร่งด่วน",
  },
  in_progress: {
    bg: "bg-amber-500",
    ring: "ring-amber-200",
    text: "text-white",
    pulse: false,
    label: "กำลังซ่อม",
  },
  procurement: {
    bg: "bg-purple-600",
    ring: "ring-purple-200",
    text: "text-white",
    pulse: false,
    label: "รอจัดซื้อ/จัดจ้าง",
  },
  normal: {
    bg: "bg-emerald-600/90",
    ring: "ring-white",
    text: "text-white",
    pulse: false,
    label: "ปกติ",
  },
};

const CUSTOM_BG_STORAGE_KEY = "oas_repair_floor5_custom_bg";

export function InteractiveFloorPlan({
  locations,
  tickets,
  compact = false,
  initialAssetId = null,
}: InteractiveFloorPlanProps) {
  const { user } = useAuth();
  const canManage = isTechnicianUser(user) || isStockManagerUser(user);

  const [selectedId, setSelectedId] = useState<string | null>(() => {
    const activeTicket = tickets.find(
      (t) => t.status !== "completed" && t.status !== "cancelled"
    );
    return activeTicket?.location.id ?? locations[0]?.id ?? null;
  });
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(
    initialAssetId
  );
  const [viewMode, setViewMode] = useState<"3d" | "2d">("3d");
  const [zoneFilter, setZoneFilter] = useState<string>("all");
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Layer toggles for CCTV / Fire Extinguishers / Fire Hoses
  const [visibleEquipmentTypes, setVisibleEquipmentTypes] = useState<
    Record<SafetyAssetType, boolean>
  >({
    cctv: true,
    fire_extinguisher: true,
    fire_hose: true,
  });

  // Pin Placement & Moving Mode states
  const [placementMode, setPlacementMode] = useState(false);
  const [movingAsset, setMovingAsset] = useState<AssetItem | null>(null);
  const [pendingCoords, setPendingCoords] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [pinDrawerOpen, setPinDrawerOpen] = useState(false);
  const [pinSaving, setPinSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Pin Drawer form fields
  const [pinType, setPinType] = useState<SafetyAssetType>("cctv");
  const [pinCode, setPinCode] = useState("");
  const [pinName, setPinName] = useState("");
  const [pinLocationId, setPinLocationId] = useState(
    locations[0]?.id ?? "01"
  );
  const [pinBrandModel, setPinBrandModel] = useState("");
  const [pinWarrantyUntil, setPinWarrantyUntil] = useState("");
  const [pinNotes, setPinNotes] = useState("");

  const [customBgUrl, setCustomBgUrl] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(CUSTOM_BG_STORAGE_KEY);
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    fetchAssets().then((list) => {
      setAssets(list);
      if (initialAssetId) {
        const matched = list.find((a) => a.id === initialAssetId);
        if (matched) {
          setSelectedAssetId(matched.id);
          setSelectedId(matched.locationId);
        }
      }
    });
  }, [initialAssetId]);

  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [isFullscreen]);

  const safetyCounts = useMemo(() => {
    return {
      cctv: assets.filter((a) => a.assetType === "cctv").length,
      fire_extinguisher: assets.filter(
        (a) => a.assetType === "fire_extinguisher"
      ).length,
      fire_hose: assets.filter((a) => a.assetType === "fire_hose").length,
    };
  }, [assets]);

  const visibleEquipmentMarkers = useMemo(() => {
    return assets.filter((a) => {
      if (!isSafetyAsset(a)) return false;
      return visibleEquipmentTypes[a.assetType as SafetyAssetType];
    });
  }, [assets, visibleEquipmentTypes]);

  const selectedAsset = useMemo(
    () => assets.find((a) => a.id === selectedAssetId) ?? null,
    [assets, selectedAssetId]
  );

  const selectedRoomAssets = useMemo(() => {
    if (!selectedId) return [];
    return assets.filter((a) => a.locationId === selectedId);
  }, [assets, selectedId]);

  const ticketsByRoom = useMemo(() => {
    const map: Record<string, RepairTicket[]> = {};
    for (const t of tickets) {
      const key = t.location.id;
      if (!map[key]) map[key] = [];
      map[key].push(t);
    }
    return map;
  }, [tickets]);

  const roomStats = useMemo(() => {
    let critical = 0;
    let inProgress = 0;
    let procurement = 0;
    let normal = 0;
    for (const loc of locations) {
      const sev = getRoomSeverity(ticketsByRoom[loc.id] ?? []);
      if (sev === "critical") critical++;
      else if (sev === "in_progress") inProgress++;
      else if (sev === "procurement") procurement++;
      else normal++;
    }
    return { critical, inProgress, procurement, normal };
  }, [locations, ticketsByRoom]);

  const visibleLocations = useMemo(() => {
    return locations.filter((loc) => {
      if (zoneFilter !== "all" && loc.zone !== zoneFilter) return false;
      if (onlyIssues) {
        return getRoomSeverity(ticketsByRoom[loc.id] ?? []) !== "normal";
      }
      return true;
    });
  }, [locations, zoneFilter, onlyIssues, ticketsByRoom]);

  const selectedLocation = useMemo(
    () => locations.find((l) => l.id === selectedId) ?? null,
    [locations, selectedId]
  );

  const selectedRoomTickets = useMemo(() => {
    if (!selectedLocation) return [];
    return ticketsByRoom[selectedLocation.id] ?? [];
  }, [selectedLocation, ticketsByRoom]);

  const activeSelectedTickets = useMemo(
    () =>
      selectedRoomTickets.filter(
        (t) => t.status !== "completed" && t.status !== "cancelled"
      ),
    [selectedRoomTickets]
  );

  const getPinPosition = (loc: OasLocation) => {
    return {
      left: `${Math.max(3, Math.min(97, loc.mapCoords.x))}%`,
      top: `${Math.max(5, Math.min(95, loc.mapCoords.y))}%`,
    };
  };

  const suggestPinCode = (type: SafetyAssetType): string => {
    const prefix =
      type === "cctv" ? "CCTV-F5" : type === "fire_extinguisher" ? "EXT-F5" : "FHC-F5";
    const existingCodes = new Set(assets.map((a) => a.assetCode));
    let n = assets.filter((a) => a.assetType === type).length + 1;
    let candidate = `${prefix}-${String(n).padStart(2, "0")}`;
    while (existingCodes.has(candidate)) {
      n += 1;
      candidate = `${prefix}-${String(n).padStart(2, "0")}`;
    }
    return candidate;
  };

  const handleSelectRoom = (roomId: string) => {
    setSelectedId(roomId);
    setSelectedAssetId(null);
  };

  const handleSelectEquipment = (asset: AssetItem) => {
    setSelectedAssetId(asset.id);
    if (asset.locationId) {
      setSelectedId(asset.locationId);
    }
  };

  const handlePickCoords = async (coords: { x: number; y: number }) => {
    if (movingAsset) {
      const targetAsset = movingAsset;
      const nearestRoomId = findNearestRoomId(coords.x, coords.y, locations);
      const nearestLoc = locations.find((l) => l.id === nearestRoomId);
      setPinSaving(true);
      try {
        const updated = await updateAssetMapCoords(
          targetAsset,
          coords,
          nearestLoc
        );
        setAssets((prev) =>
          prev.map((a) => (a.id === updated.id ? updated : a))
        );
        setSelectedAssetId(updated.id);
        setSelectedId(updated.locationId);
        setMovingAsset(null);
        setPlacementMode(false);
        setPendingCoords(null);
        showToast(`ย้ายหมุด ${updated.assetCode} บนผังเรียบร้อย`);
      } finally {
        setPinSaving(false);
      }
      return;
    }

    const nearestRoomId = findNearestRoomId(coords.x, coords.y, locations);
    setPendingCoords(coords);
    setPinLocationId(nearestRoomId);
    setPinCode(suggestPinCode(pinType));
    setPinName("");
    setPinBrandModel("");
    setPinWarrantyUntil("");
    setPinNotes("");
    setPinDrawerOpen(true);
  };

  const handleCreateSafetyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingCoords || !pinCode.trim() || !pinName.trim()) return;
    const loc = locations.find((l) => l.id === pinLocationId) ?? locations[0];
    if (!loc) return;

    setPinSaving(true);
    try {
      const created = await createAssetItem({
        assetCode: pinCode,
        name: pinName,
        assetType: pinType,
        brandModel: pinBrandModel,
        serialNo: "",
        location: loc,
        purchaseYear: String(new Date().getFullYear() + 543),
        warrantyUntil: pinWarrantyUntil,
        notes: pinNotes,
        mapCoords: pendingCoords,
      });
      setAssets((prev) => [created, ...prev]);
      setVisibleEquipmentTypes((prev) => ({ ...prev, [pinType]: true }));
      setSelectedAssetId(created.id);
      setSelectedId(created.locationId);
      setPinDrawerOpen(false);
      setPendingCoords(null);
      setPlacementMode(false);
      showToast(`ปักหมุด ${created.assetCode} ลงบนแผนที่เรียบร้อย`);
    } finally {
      setPinSaving(false);
    }
  };

  const handleUploadFloorImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      setCustomBgUrl(dataUrl);
      try {
        window.localStorage.setItem(CUSTOM_BG_STORAGE_KEY, dataUrl);
      } catch {
        // กรณีไฟล์ใหญ่เกิน quota ให้แสดงใน session ปัจจุบันได้
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleClearFloorImage = () => {
    setCustomBgUrl(null);
    window.localStorage.removeItem(CUSTOM_BG_STORAGE_KEY);
  };

  // Precompute 2D positions for equipment markers
  const equipment2dPositions = useMemo(() => {
    const roomSeenCount: Record<string, number> = {};
    return visibleEquipmentMarkers.map((ast) => {
      const idxInRoom = roomSeenCount[ast.locationId] || 0;
      roomSeenCount[ast.locationId] = idxInRoom + 1;
      return {
        asset: ast,
        pos: getAssetSlabPercent(ast, idxInRoom),
      };
    });
  }, [visibleEquipmentMarkers]);

  return (
    <div className="space-y-4">
      {/* Legend & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-surface-200 px-4 py-3">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-stone-700">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" />
            รอดำเนินการ/เร่งด่วน ({roomStats.critical})
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-stone-700">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
            กำลังซ่อม ({roomStats.inProgress})
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-stone-700">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-600" />
            รอจัดซื้อ ({roomStats.procurement})
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium text-stone-500">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
            ปกติ ({roomStats.normal})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 3D / 2D Mode Switcher */}
          <div className="inline-flex items-center rounded-lg border border-surface-200 bg-surface-50 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("3d")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                viewMode === "3d"
                  ? "bg-kku-600 text-white shadow-sm"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              3D
            </button>
            <button
              type="button"
              onClick={() => setViewMode("2d")}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                viewMode === "2d"
                  ? "bg-kku-600 text-white shadow-sm"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <Map className="w-3.5 h-3.5" />
              2D
            </button>
          </div>

          {!compact && (
            <>
              <select
                aria-label="กรองตามโซน"
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value)}
                className="rounded-lg border border-surface-200 bg-white px-2.5 py-1.5 text-xs text-stone-700 focus:outline-none focus:ring-2 focus:ring-kku-500"
              >
                <option value="all">ทุกโซน ({locations.length} จุด)</option>
                <option value="meeting_room">ห้องประชุม / อบรม</option>
                <option value="executive">สำนักงานผู้บริหาร</option>
                <option value="office">ห้องปฏิบัติงาน</option>
                <option value="storage">คลังพัสดุ (015)</option>
                <option value="common">พื้นที่ส่วนกลาง / ห้องน้ำ</option>
              </select>

              <label className="inline-flex items-center gap-1.5 text-xs text-stone-700 cursor-pointer px-2 py-1 rounded-lg border border-surface-200">
                <input
                  type="checkbox"
                  checked={onlyIssues}
                  onChange={(e) => setOnlyIssues(e.target.checked)}
                  className="rounded border-stone-300 text-kku-600 focus:ring-kku-500"
                />
                เฉพาะห้องมีงานค้าง
              </label>

              {viewMode === "2d" && (
                <>
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-surface-200 bg-surface-50 hover:bg-surface-100 px-2.5 py-1.5 text-xs font-medium text-stone-700 cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-kku-600" />
                    {customBgUrl ? "เปลี่ยนภาพผังชั้น 5" : "ใส่ภาพผังชั้น 5 จริง"}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleUploadFloorImage}
                      className="hidden"
                    />
                  </label>

                  {customBgUrl && (
                    <button
                      type="button"
                      onClick={handleClearFloorImage}
                      className="inline-flex items-center gap-1 rounded-lg border border-surface-200 px-2 py-1.5 text-xs text-stone-600 hover:bg-surface-100"
                      title="กลับไปใช้ผัง Blueprint"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* Equipment Layer Filters & Pin Placement Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-xl border border-surface-200 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-stone-500">
            จุดติดตั้งบนแผนที่:
          </span>
          <button
            type="button"
            onClick={() =>
              setVisibleEquipmentTypes((p) => ({ ...p, cctv: !p.cctv }))
            }
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border transition-colors ${
              visibleEquipmentTypes.cctv
                ? "bg-indigo-50 text-indigo-800 border-indigo-200"
                : "bg-surface-50 text-stone-400 border-surface-200"
            }`}
          >
            <Video className="w-3.5 h-3.5" />
            กล้องวงจรปิด ({safetyCounts.cctv})
          </button>
          <button
            type="button"
            onClick={() =>
              setVisibleEquipmentTypes((p) => ({
                ...p,
                fire_extinguisher: !p.fire_extinguisher,
              }))
            }
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border transition-colors ${
              visibleEquipmentTypes.fire_extinguisher
                ? "bg-rose-50 text-rose-800 border-rose-200"
                : "bg-surface-50 text-stone-400 border-surface-200"
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            ถังดับเพลิง ({safetyCounts.fire_extinguisher})
          </button>
          <button
            type="button"
            onClick={() =>
              setVisibleEquipmentTypes((p) => ({
                ...p,
                fire_hose: !p.fire_hose,
              }))
            }
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border transition-colors ${
              visibleEquipmentTypes.fire_hose
                ? "bg-orange-50 text-orange-800 border-orange-200"
                : "bg-surface-50 text-stone-400 border-surface-200"
            }`}
          >
            <Droplets className="w-3.5 h-3.5" />
            สายดับเพลิง ({safetyCounts.fire_hose})
          </button>
        </div>

        {canManage && !compact && (
          <button
            type="button"
            onClick={() => {
              if (placementMode) {
                setPlacementMode(false);
                setMovingAsset(null);
                setPendingCoords(null);
              } else {
                setMovingAsset(null);
                setPlacementMode(true);
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              placementMode
                ? "bg-stone-900 text-white"
                : "bg-kku-50 border border-kku-200 text-kku-700 hover:bg-kku-100"
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" />
            {placementMode
              ? "ยกเลิกโหมดปักหมุด"
              : "+ ปักหมุด CCTV / ดับเพลิง"}
          </button>
        )}
      </div>

      {/* Active Placement Mode Instruction Banner */}
      {placementMode && (
        <div className="rounded-xl bg-kku-50 border border-kku-300 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-kku-900">
          <div className="flex items-center gap-2 font-semibold">
            <Crosshair className="w-4 h-4 text-kku-600 shrink-0" />
            <span>
              {movingAsset
                ? `กำลังย้ายหมุด ${movingAsset.assetCode} (${movingAsset.name}) — แตะตำแหน่งใหม่บนผัง 3D หรือ 2D`
                : "โหมดปักหมุดจุดติดตั้ง: แตะจุดที่ติดตั้งจริงบนผัง 3D หรือ 2D (ยังลากหมุนและซูมผังได้ตามปกติ)"}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setPlacementMode(false);
              setMovingAsset(null);
              setPendingCoords(null);
            }}
            className="rounded-lg bg-white border border-kku-200 px-3 py-1 text-xs font-semibold text-kku-800 hover:bg-kku-100"
          >
            ยกเลิก
          </button>
        </div>
      )}

      {/* Main Split: Map Canvas + Selected Room / Equipment Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        {/* Interactive Map Canvas (supports Fullscreen on mobile & desktop) */}
        <div
          className={
            isFullscreen
              ? "fixed inset-2 sm:inset-4 z-40 bg-white rounded-2xl border border-surface-200 p-3 shadow-2xl flex flex-col gap-2"
              : "lg:col-span-2 bg-white rounded-2xl border border-surface-200 p-3 shadow-sm"
          }
        >
          <div className="flex items-center justify-between mb-1 px-1 gap-2">
            <p className="text-xs font-semibold text-stone-700 flex items-center gap-1.5 min-w-0 truncate">
              <Layers className="w-4 h-4 text-kku-600 shrink-0" />
              <span className="truncate">
                ผังอาคารพิมล กลกิจ ชั้น 5 (
                {viewMode === "3d" ? "3D Interactive" : "2D Schematic"})
              </span>
            </p>
            <div className="flex items-center gap-2 shrink-0">
              {isFullscreen && (
                <button
                  type="button"
                  onClick={() => setIsFullscreen(false)}
                  className="inline-flex items-center gap-1 rounded-lg border border-surface-200 bg-surface-50 px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-surface-100"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  ปิดเต็มจอ
                </button>
              )}
              {!isFullscreen && (
                <span className="text-[11px] text-stone-400 hidden sm:inline">
                  {viewMode === "3d"
                    ? "หมุน 3D / ถ่างนิ้วซูม"
                    : customBgUrl
                    ? "ภาพผังจริง"
                    : "Blueprint Schematic"}
                </span>
              )}
            </div>
          </div>

          {viewMode === "3d" ? (
            <FloorPlan3D
              locations={visibleLocations}
              ticketsByRoom={ticketsByRoom}
              selectedId={selectedId}
              onSelect={handleSelectRoom}
              getRoomSeverity={getRoomSeverity}
              equipmentMarkers={visibleEquipmentMarkers}
              selectedAssetId={selectedAssetId}
              onSelectAsset={handleSelectEquipment}
              placementActive={placementMode}
              pendingCoords={pendingCoords}
              onPickCoords={handlePickCoords}
              isFullscreen={isFullscreen}
              onToggleFullscreen={() => setIsFullscreen((v) => !v)}
            />
          ) : (
            <div className="relative w-full aspect-[16/9] rounded-xl overflow-hidden border border-surface-200 bg-[#F8F6F2] select-none">
              {customBgUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={customBgUrl}
                  alt="ผังอาคารพิมล กลกิจ ชั้น 5"
                  className="w-full h-full object-contain bg-white"
                />
              ) : (
                /* Architectural SVG Blueprint aligned 1-to-1 to ROOM_LAYOUT_3D (980x540) */
                <svg
                  viewBox={`0 0 ${SLAB_WIDTH} ${SLAB_HEIGHT}`}
                  className="w-full h-full"
                  aria-hidden="true"
                >
                  <defs>
                    <pattern
                      id="oas-grid"
                      width="40"
                      height="40"
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d="M 40 0 L 0 0 0 40"
                        fill="none"
                        stroke="#E7E2D9"
                        strokeWidth="1"
                      />
                    </pattern>
                  </defs>
                  <rect
                    width={SLAB_WIDTH}
                    height={SLAB_HEIGHT}
                    fill="url(#oas-grid)"
                  />

                  {/* Left Wing Outline */}
                  <rect
                    x="18"
                    y="18"
                    width="530"
                    height="502"
                    rx="14"
                    fill="#FFFFFF"
                    fillOpacity="0.88"
                    stroke="#D6CFC4"
                    strokeWidth="2"
                  />
                  {/* Courtyard */}
                  <rect
                    x="146"
                    y="134"
                    width="264"
                    height="264"
                    rx="12"
                    fill="#F4F1EC"
                    stroke="#D6CFC4"
                    strokeWidth="1.5"
                    strokeDasharray="6 4"
                  />
                  <text
                    x="278"
                    y="270"
                    textAnchor="middle"
                    fill="#A8A29E"
                    fontSize="13"
                    fontWeight="600"
                  >
                    ลานกลางอาคาร ชั้น 5
                  </text>

                  {/* Right Wing Outline */}
                  <rect
                    x="696"
                    y="18"
                    width="268"
                    height="502"
                    rx="14"
                    fill="#F2F7F4"
                    fillOpacity="0.7"
                    stroke="#C5DFCE"
                    strokeWidth="2"
                  />

                  {/* Actual 3D Room Boxes in 2D */}
                  {Object.entries(ROOM_LAYOUT_3D).map(([id, g]) => (
                    <rect
                      key={id}
                      x={g.x}
                      y={g.y}
                      width={g.w}
                      height={g.h}
                      rx="6"
                      fill="#FFFFFF"
                      fillOpacity="0.92"
                      stroke="#CBD5E1"
                      strokeWidth="1.5"
                    />
                  ))}
                </svg>
              )}

              {/* Room Pins */}
              {visibleLocations.map((loc) => {
                const roomTickets = ticketsByRoom[loc.id] ?? [];
                const activeCount = roomTickets.filter(
                  (t) => t.status !== "completed" && t.status !== "cancelled"
                ).length;
                const severity = getRoomSeverity(roomTickets);
                const style = PIN_STYLES[severity];
                const isSelected = selectedId === loc.id && !selectedAssetId;
                const pos = getPinPosition(loc);

                return (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => handleSelectRoom(loc.id)}
                    style={{ left: pos.left, top: pos.top }}
                    title={`ห้อง ${loc.roomCode} ${loc.name} (${activeCount} งานค้าง)`}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 group transition-transform focus:outline-none ${
                      isSelected ? "z-20 scale-110" : "z-10 hover:z-20 hover:scale-110"
                    }`}
                  >
                    {style.pulse && (
                      <span className="absolute inset-0 rounded-full bg-red-500 opacity-50 animate-ping" />
                    )}
                    <span
                      className={`relative flex items-center justify-center min-w-[28px] h-[22px] px-1.5 rounded-full text-[10px] font-bold shadow-md ring-2 ${
                        style.bg
                      } ${style.text} ${
                        isSelected ? "ring-stone-900 ring-offset-1" : style.ring
                      }`}
                    >
                      {loc.roomCode}
                      {activeCount > 0 && (
                        <span className="ml-0.5 inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-white text-stone-900 text-[9px] font-extrabold">
                          {activeCount}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}

              {/* 2D Equipment Markers (CCTV / Fire Extinguishers / Fire Hoses) */}
              {equipment2dPositions.map(({ asset, pos }) => {
                const isSelected = asset.id === selectedAssetId;
                const badgeStyle =
                  asset.assetType === "cctv"
                    ? "bg-indigo-600 text-white ring-indigo-200"
                    : asset.assetType === "fire_extinguisher"
                    ? "bg-rose-600 text-white ring-rose-200"
                    : "bg-orange-500 text-white ring-orange-200";

                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => handleSelectEquipment(asset)}
                    style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                    title={`${asset.assetCode}: ${asset.name}`}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 transition-transform focus:outline-none ${
                      isSelected ? "z-30 scale-125" : "z-20 hover:scale-110"
                    }`}
                  >
                    <span
                      className={`inline-flex items-center justify-center w-6 h-6 rounded-full shadow-md ring-2 ${badgeStyle} ${
                        isSelected ? "ring-stone-900 ring-offset-1" : ""
                      }`}
                    >
                      {asset.assetType === "cctv" ? (
                        <Video className="w-3 h-3" />
                      ) : asset.assetType === "fire_extinguisher" ? (
                        <Flame className="w-3 h-3" />
                      ) : (
                        <Droplets className="w-3 h-3" />
                      )}
                    </span>
                  </button>
                );
              })}

              {/* 2D Placement Overlay */}
              {placementMode && (
                <div
                  role="button"
                  tabIndex={0}
                  aria-label="แตะจุดติดตั้งบนผัง 2D"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const x = Math.max(
                      1,
                      Math.min(
                        99,
                        +(((e.clientX - rect.left) / rect.width) * 100).toFixed(
                          1
                        )
                      )
                    );
                    const y = Math.max(
                      1,
                      Math.min(
                        99,
                        +(((e.clientY - rect.top) / rect.height) * 100).toFixed(
                          1
                        )
                      )
                    );
                    handlePickCoords({ x, y });
                  }}
                  className="absolute inset-0 z-30 cursor-crosshair bg-kku-500/10 border-2 border-dashed border-kku-600/70 rounded-xl"
                />
              )}

              {/* Pending Preview Pin in 2D */}
              {pendingCoords && (
                <div
                  className="absolute z-40 -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                  style={{
                    left: `${pendingCoords.x}%`,
                    top: `${pendingCoords.y}%`,
                  }}
                >
                  <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-kku-600 text-white ring-4 ring-kku-200 shadow-lg animate-bounce text-xs font-bold">
                    +
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Fullscreen Floating Quick Summary Footer */}
          {isFullscreen && (selectedAsset || selectedLocation) && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-50 border border-surface-200 px-3 py-2 text-xs">
              <div className="min-w-0 truncate">
                {selectedAsset ? (
                  <span className="font-semibold text-stone-900">
                    {selectedAsset.assetCode} — {selectedAsset.name}
                  </span>
                ) : selectedLocation ? (
                  <span className="font-semibold text-stone-900">
                    ห้อง {selectedLocation.roomCode} — {selectedLocation.name} (
                    {activeSelectedTickets.length} งานค้าง)
                  </span>
                ) : null}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  href={
                    selectedAsset
                      ? `/report?room=${selectedAsset.locationId}&asset=${selectedAsset.id}`
                      : `/report?room=${selectedLocation?.roomCode ?? ""}`
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-kku-600 text-white px-3 py-1.5 text-xs font-semibold hover:bg-kku-700"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  แจ้งซ่อมจุดนี้
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Selected Equipment / Room Inspector Panel */}
        <div className="bg-white rounded-2xl border border-surface-200 p-4 shadow-sm space-y-4">
          {/* Selected Equipment Spotlight Card (CCTV / Fire Extinguisher / Fire Hose) */}
          {selectedAsset && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                      ASSET_TYPE_META[selectedAsset.assetType].badgeClass
                    }`}
                  >
                    {ASSET_TYPE_META[selectedAsset.assetType].label}
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${
                      ASSET_STATUS_META[selectedAsset.status].badgeClass
                    }`}
                  >
                    {ASSET_STATUS_META[selectedAsset.status].label}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAssetId(null)}
                  aria-label="ปิดการ์ดอุปกรณ์"
                  className="p-1 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div>
                <p className="font-mono text-[11px] font-bold text-kku-700">
                  {selectedAsset.assetCode}
                </p>
                <p className="text-sm font-bold text-stone-900 leading-snug">
                  {selectedAsset.name}
                </p>
                {selectedAsset.brandModel && (
                  <p className="text-xs text-stone-600 mt-0.5">
                    {selectedAsset.brandModel}
                  </p>
                )}
              </div>

              <div className="text-[11px] text-stone-600 space-y-0.5">
                <p>{selectedAsset.roomLabel}</p>
                {selectedAsset.warrantyUntil && (
                  <p>ตรวจเช็ก/หมดอายุ: {selectedAsset.warrantyUntil}</p>
                )}
                {selectedAsset.notes && (
                  <p className="text-stone-500">{selectedAsset.notes}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                <Link
                  href={`/report?room=${selectedAsset.locationId}&asset=${selectedAsset.id}`}
                  className="inline-flex items-center gap-1 rounded-lg bg-kku-600 text-white px-3 py-1.5 text-[11px] font-semibold hover:bg-kku-700"
                >
                  <Wrench className="w-3 h-3" />
                  แจ้งซ่อม/แจ้งชำรุดจุดนี้
                </Link>
                <Link
                  href={`/assets/${selectedAsset.id}`}
                  className="inline-flex items-center gap-1 rounded-lg border border-surface-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 hover:bg-surface-100"
                >
                  ดูทะเบียน / พิมพ์ QR
                </Link>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => {
                      setMovingAsset(selectedAsset);
                      setPlacementMode(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-surface-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-stone-700 hover:bg-surface-100"
                  >
                    <Move className="w-3 h-3 text-kku-600" />
                    ย้ายจุดบนผัง
                  </button>
                )}
              </div>
            </div>
          )}

          {selectedLocation ? (
            <>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-kku-700 bg-kku-50 border border-kku-200 px-2 py-0.5 rounded">
                    ห้อง {selectedLocation.roomCode}
                  </span>
                  <span className="text-[11px] font-medium text-stone-500 bg-surface-100 px-2 py-0.5 rounded-full">
                    {ZONE_LABELS[selectedLocation.zone]}
                  </span>
                </div>
                <h3 className="font-bold text-stone-900 text-base leading-snug">
                  {selectedLocation.name}
                </h3>
                <p className="text-xs text-stone-500 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-kku-600" />
                  {selectedLocation.building} ชั้น {selectedLocation.floor}
                  {selectedLocation.defaultPriority === "high" && (
                    <span className="ml-1 text-orange-700 font-semibold">
                      • ★ High Priority
                    </span>
                  )}
                </p>
              </div>

              {/* Quick Report Button for this exact room */}
              <Link
                href={`/report?room=${selectedLocation.roomCode}`}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-kku-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-kku-700 shadow-sm transition-colors"
              >
                <PlusCircle className="w-4 h-4" />
                แจ้งซ่อมห้อง {selectedLocation.roomCode} ทันที
              </Link>

              {/* Active Tickets in this room */}
              <div className="pt-3 border-t border-surface-100 space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-stone-700 flex items-center gap-1.5">
                    {activeSelectedTickets.length > 0 ? (
                      <>
                        <AlertCircle className="w-4 h-4 text-red-600" />
                        งานซ่อมที่ค้างอยู่ ({activeSelectedTickets.length})
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                        สถานะปกติ (ไม่มีงานซ่อมค้าง)
                      </>
                    )}
                  </p>
                </div>

                {activeSelectedTickets.length > 0 ? (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
                    {activeSelectedTickets.map((t) => {
                      const st = STATUS_META[t.status];
                      const cat = CATEGORY_MAP[t.category];
                      const pri = PRIORITY_META[t.priority];
                      return (
                        <Link
                          key={t.id}
                          href={`/tickets/${t.id}`}
                          className="block rounded-xl border border-surface-200 hover:border-kku-300 p-3 space-y-1.5 transition-colors bg-surface-50/50"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-[11px] font-bold text-kku-700">
                              {t.ticketNo}
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${st.badgeClass}`}
                            >
                              {st.label}
                            </span>
                          </div>
                          <p className="text-xs font-semibold text-stone-900 line-clamp-2">
                            {t.title}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-stone-500">
                            <span>{cat.shortLabel}</span>
                            <span className="inline-flex items-center gap-0.5 text-kku-600 font-medium">
                              เปิดดู
                              <ExternalLink className="w-3 h-3" />
                            </span>
                          </div>
                          {t.priority !== "normal" && (
                            <span
                              className={`inline-block text-[10px] px-1.5 py-0.5 rounded border ${pri.badgeClass}`}
                            >
                              {pri.label}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-stone-500">
                    {selectedRoomTickets.length > 0
                      ? `เคยมีประวัติซ่อมเสร็จแล้ว ${selectedRoomTickets.length} รายการ (ล่าสุด ${formatThaiDateTime(selectedRoomTickets[0].createdAt)})`
                      : "ยังไม่มีประวัติการแจ้งซ่อมในห้องนี้"}
                  </p>
                )}

                {activeSelectedTickets.length > 0 &&
                  activeSelectedTickets[0].assignee && (
                    <div className="rounded-lg bg-surface-100 px-3 py-2 text-[11px] text-stone-600 flex items-center gap-1.5">
                      <Wrench className="w-3.5 h-3.5 text-kku-600 shrink-0" />
                      ผู้รับผิดชอบ:{" "}
                      <strong className="text-stone-900">
                        {activeSelectedTickets[0].assignee.fullName}
                      </strong>
                    </div>
                  )}
              </div>

              {/* Linked Assets inside this room */}
              <div className="pt-3 border-t border-surface-100 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-stone-700 flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-kku-600" />
                    ครุภัณฑ์ในห้องนี้ ({selectedRoomAssets.length} รายการ)
                  </p>
                  {selectedRoomAssets.length > 0 && (
                    <Link
                      href={`/assets?room=${encodeURIComponent(
                        selectedLocation.id
                      )}`}
                      className="text-[11px] font-semibold text-kku-600 hover:underline"
                    >
                      ดูทั้งหมด
                    </Link>
                  )}
                </div>
                {selectedRoomAssets.length === 0 ? (
                  <p className="text-[11px] text-stone-400">
                    ยังไม่มีครุภัณฑ์ที่ลงทะเบียนในห้องนี้
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                    {selectedRoomAssets.map((ast) => (
                      <div
                        key={ast.id}
                        className="rounded-xl border border-surface-200 bg-surface-50/70 px-2.5 py-2 flex items-center justify-between gap-2"
                      >
                        <Link
                          href={`/assets/${ast.id}`}
                          className="min-w-0 flex-1 hover:text-kku-700"
                        >
                          <p className="font-mono text-[10px] font-bold text-kku-700 truncate">
                            {ast.assetCode}
                          </p>
                          <p className="text-[11px] font-medium text-stone-800 truncate">
                            {ast.name}
                          </p>
                        </Link>
                        <Link
                          href={`/report?room=${selectedLocation.roomCode}&asset=${ast.id}`}
                          className="shrink-0 rounded-full bg-kku-600 text-white px-2.5 py-1 text-[10px] font-semibold hover:bg-kku-700"
                        >
                          แจ้งซ่อม
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="text-sm text-stone-500 text-center py-8">
              คลิกเลือกจุดบนผังชั้น 5 เพื่อดูรายละเอียดห้อง
            </p>
          )}
        </div>
      </div>

      {/* Pin Placement Drawer */}
      <Drawer
        isOpen={pinDrawerOpen}
        onClose={() => {
          setPinDrawerOpen(false);
          setPendingCoords(null);
        }}
        title="เพิ่มจุดติดตั้งบนผังชั้น 5"
        subtitle={
          pendingCoords
            ? `พิกัดผัง X: ${pendingCoords.x}%, Y: ${pendingCoords.y}%`
            : undefined
        }
      >
        <form onSubmit={handleCreateSafetyPin} className="space-y-4">
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                ประเภทจุดติดตั้ง *
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "cctv", label: "กล้อง CCTV" },
                    { id: "fire_extinguisher", label: "ถังดับเพลิง" },
                    { id: "fire_hose", label: "สายดับเพลิง" },
                  ] as Array<{ id: SafetyAssetType; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setPinType(opt.id);
                      setPinCode(suggestPinCode(opt.id));
                    }}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
                      pinType === opt.id
                        ? "border-kku-600 bg-kku-50 text-kku-800 ring-1 ring-kku-600"
                        : "border-surface-200 bg-white text-stone-700 hover:bg-surface-50"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                รหัสจุดติดตั้ง / หมายเลขครุภัณฑ์ *
              </label>
              <input
                type="text"
                required
                value={pinCode}
                onChange={(e) => setPinCode(e.target.value)}
                placeholder="เช่น CCTV-F5-01 หรือ EXT-F5-01"
                className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                ชื่อจุด / ตำแหน่งติดตั้ง *
              </label>
              <input
                type="text"
                required
                value={pinName}
                onChange={(e) => setPinName(e.target.value)}
                placeholder={
                  pinType === "cctv"
                    ? "เช่น กล้องโดมโถงลิฟต์ C04"
                    : pinType === "fire_extinguisher"
                    ? "เช่น ถังดับเพลิงเคมีแห้ง หน้าห้องดุสิตา"
                    : "เช่น ตู้สายดับเพลิง FHC ทางเดินฝั่งซ้าย"
                }
                className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                ห้อง / บริเวณอ้างอิง
              </label>
              <select
                value={pinLocationId}
                onChange={(e) => setPinLocationId(e.target.value)}
                className="w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm"
              >
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    ห้อง {l.roomCode} — {l.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                ยี่ห้อ / รุ่น / ชนิด
              </label>
              <input
                type="text"
                value={pinBrandModel}
                onChange={(e) => setPinBrandModel(e.target.value)}
                placeholder={
                  pinType === "cctv"
                    ? "เช่น Hikvision IP 4MP"
                    : pinType === "fire_extinguisher"
                    ? "เช่น เคมีแห้ง 15 ปอนด์ / CO2 10 ปอนด์"
                    : "เช่น ตู้สายฉีดน้ำดับเพลิง 1.5 นิ้ว 30 ม."
                }
                className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                วันตรวจเช็กถัดไป / วันหมดอายุ
              </label>
              <input
                type="text"
                value={pinWarrantyUntil}
                onChange={(e) => setPinWarrantyUntil(e.target.value)}
                placeholder="เช่น 2569-12-31"
                className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                หมายเหตุเพิ่มเติม
              </label>
              <textarea
                rows={2}
                value={pinNotes}
                onChange={(e) => setPinNotes(e.target.value)}
                placeholder="เช่น IP กล้อง, แรงดันเกจ, มุมมองกล้อง..."
                className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-surface-100">
            <button
              type="button"
              onClick={() => {
                setPinDrawerOpen(false);
                setPendingCoords(null);
              }}
              className="rounded-xl border border-surface-200 px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-surface-100"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={pinSaving}
              className="rounded-xl bg-kku-600 text-white px-5 py-2 text-xs font-semibold hover:bg-kku-700 shadow-sm disabled:opacity-60"
            >
              {pinSaving ? "กำลังบันทึก..." : "บันทึกจุดติดตั้งลงแผนที่"}
            </button>
          </div>
        </form>
      </Drawer>

      <FloatingToast message={toast} />
    </div>
  );
}
