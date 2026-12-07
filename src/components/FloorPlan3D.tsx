"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Compass,
  Droplets,
  Flame,
  Maximize2,
  Minimize2,
  Minus,
  Move,
  Plus,
  RotateCcw,
  RotateCw,
  Video,
} from "lucide-react";
import type { AssetItem, OasLocation, RepairTicket } from "@/types/repair";

export type PinSeverity = "critical" | "in_progress" | "procurement" | "normal";

export const SLAB_WIDTH = 980;
export const SLAB_HEIGHT = 540;

export interface RoomGeometry {
  x: number; // left px on 980x540 floor slab
  y: number; // top px on 980x540 floor slab
  w: number;
  h: number;
  wallHeight: number;
}

/**
 * ผังสถาปัตยกรรม 3 มิติ อาคารพิมล กลกิจ ชั้น 5 (980 x 540)
 * จัดวางตามแปลนจริงทุกห้อง (ฝั่งซ้ายวงแหวนรอบลานกลาง, สะพานเชื่อมกลาง, ฝั่งขวาสำนักงานผู้บริหาร)
 */
export const ROOM_LAYOUT_3D: Record<string, RoomGeometry> = {
  // ===== ฝั่งซ้ายบน (019, 020, ห้องน้ำ C01, 021, 022) =====
  "019": { x: 24, y: 24, w: 92, h: 196, wallHeight: 34 }, // ห้องดุสิตา (แนวตั้งมุมซ้ายบน)
  "020": { x: 122, y: 24, w: 128, h: 86, wallHeight: 34 }, // ห้องสร้อยสุวรรณา
  C01: { x: 256, y: 24, w: 74, h: 86, wallHeight: 24 }, // ห้องน้ำซ้ายบน
  "021": { x: 336, y: 24, w: 206, h: 86, wallHeight: 34 }, // ห้องราชาวดี
  "022": { x: 438, y: 116, w: 104, h: 118, wallHeight: 32 }, // ห้องสโมสรนักศึกษา

  // ===== ฝั่งซ้ายกลาง-ล่าง (018, 017, 016, 015, ห้องน้ำ C02, 014, 013) =====
  "018": { x: 24, y: 226, w: 92, h: 48, wallHeight: 30 }, // ห้องสุพรรณิการ์
  "017": { x: 24, y: 280, w: 92, h: 138, wallHeight: 28 }, // ห้อง Production
  "016": { x: 24, y: 424, w: 136, h: 88, wallHeight: 34 }, // ห้องสรัสจันทร
  "015": { x: 166, y: 424, w: 84, h: 88, wallHeight: 28 }, // ห้องเก็บพัสดุ
  C02: { x: 256, y: 424, w: 74, h: 88, wallHeight: 24 }, // ห้องน้ำซ้ายล่าง
  "014": { x: 336, y: 424, w: 206, h: 88, wallHeight: 30 }, // ศูนย์จัดการศึกษาตลอดชีวิต
  "013": { x: 438, y: 296, w: 104, h: 122, wallHeight: 30 }, // ศูนย์บริการวิชาการสังคม

  // ===== สะพานเชื่อมกลาง (โถงทางเดินเชื่อมฝั่งซ้าย-ขวา) =====
  C04: { x: 548, y: 238, w: 146, h: 52, wallHeight: 14 }, // โถงลิฟต์ / ทางเดินส่วนกลาง

  // ===== ฝั่งขวาส่วนบน (01–04 + กองบริหารงานสำนัก 023) =====
  "01": { x: 702, y: 24, w: 74, h: 40, wallHeight: 28 }, // ผอ.กองฯ
  "02": { x: 702, y: 68, w: 74, h: 40, wallHeight: 26 }, // หัวหน้าภารกิจ
  "03": { x: 702, y: 112, w: 74, h: 40, wallHeight: 26 }, // พัสดุ
  "04": { x: 702, y: 156, w: 74, h: 40, wallHeight: 26 }, // การเงิน
  "023": { x: 786, y: 24, w: 76, h: 172, wallHeight: 32 }, // กองบริหารงานสำนัก (หน้าห้อง 01-04)

  // ===== ฝั่งขวาส่วนกลาง (ประตูเข้าผู้บริหาร 05 + ห้องมณีเทวา 06 ยื่นด้านขวา) =====
  "05": { x: 774, y: 224, w: 46, h: 52, wallHeight: 20 }, // ประตูเข้าผู้บริหาร
  "06": { x: 868, y: 196, w: 88, h: 126, wallHeight: 38 }, // ห้องมณีเทวา

  // ===== ฝั่งขวาส่วนล่าง (ห้องน้ำ C03, 07–010, หน้าห้องผู้บริหาร 024, 011, ห้องครัว 025, 012) =====
  C03: { x: 702, y: 294, w: 74, h: 40, wallHeight: 22 }, // ห้องน้ำฝั่งผู้บริหาร
  "07": { x: 702, y: 338, w: 74, h: 40, wallHeight: 28 }, // รอง ผอ.ฝ่ายเรียนรู้ตลอดชีวิตฯ
  "08": { x: 702, y: 382, w: 74, h: 40, wallHeight: 28 }, // รอง ผอ.ฝ่ายขับเคลื่อนยุทธศาสตร์ฯ
  "09": { x: 702, y: 426, w: 74, h: 40, wallHeight: 26 }, // ห้อง 09
  "010": { x: 702, y: 470, w: 74, h: 42, wallHeight: 26 }, // ห้องอาหารผู้บริหาร
  "024": { x: 788, y: 338, w: 74, h: 84, wallHeight: 20 }, // หน้าห้องผู้บริหาร (หน้าห้อง 07-08)
  "011": { x: 814, y: 426, w: 48, h: 40, wallHeight: 34 }, // ห้อง ผอ.สำนักฯ
  "025": { x: 780, y: 470, w: 34, h: 42, wallHeight: 24 }, // ห้องครัว (ระหว่าง 010 กับ 012)
  "012": { x: 818, y: 470, w: 44, h: 42, wallHeight: 32 }, // ห้องรับรอง ผอ.สำนักฯ
};

export function getAssetSlabPercent(
  asset: AssetItem,
  indexInRoom = 0
): { x: number; y: number } {
  if (
    asset.mapCoords &&
    typeof asset.mapCoords.x === "number" &&
    typeof asset.mapCoords.y === "number"
  ) {
    return asset.mapCoords;
  }
  const geom = ROOM_LAYOUT_3D[asset.locationId];
  if (!geom) {
    return { x: 50, y: 50 };
  }
  const offsetSlot = (indexInRoom % 3) - 1;
  const rowSlot = Math.floor(indexInRoom / 3) % 2;
  const cx = ((geom.x + geom.w / 2) / SLAB_WIDTH) * 100 + offsetSlot * 1.4;
  const cy = ((geom.y + geom.h / 2) / SLAB_HEIGHT) * 100 + rowSlot * 1.8;
  return {
    x: Math.max(2, Math.min(98, +cx.toFixed(1))),
    y: Math.max(2, Math.min(98, +cy.toFixed(1))),
  };
}

export function findNearestRoomId(
  xPct: number,
  yPct: number,
  locations: OasLocation[]
): string {
  const xPx = (xPct / 100) * SLAB_WIDTH;
  const yPx = (yPct / 100) * SLAB_HEIGHT;
  const locIds = new Set(locations.map((l) => l.id));

  for (const loc of locations) {
    const g = ROOM_LAYOUT_3D[loc.id];
    if (
      g &&
      xPx >= g.x &&
      xPx <= g.x + g.w &&
      yPx >= g.y &&
      yPx <= g.y + g.h
    ) {
      return loc.id;
    }
  }

  let bestId = locations[0]?.id ?? "01";
  let bestDist = Number.POSITIVE_INFINITY;
  for (const loc of locations) {
    const g = ROOM_LAYOUT_3D[loc.id];
    if (g) {
      const cx = g.x + g.w / 2;
      const cy = g.y + g.h / 2;
      const d = Math.hypot(xPx - cx, yPx - cy);
      if (d < bestDist) {
        bestDist = d;
        bestId = loc.id;
      }
    } else if (loc.mapCoords && locIds.has(loc.id)) {
      const cx = (loc.mapCoords.x / 100) * SLAB_WIDTH;
      const cy = (loc.mapCoords.y / 100) * SLAB_HEIGHT;
      const d = Math.hypot(xPx - cx, yPx - cy);
      if (d < bestDist) {
        bestDist = d;
        bestId = loc.id;
      }
    }
  }
  return bestId;
}

interface FloorPlan3DProps {
  locations: OasLocation[];
  ticketsByRoom: Record<string, RepairTicket[]>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  getRoomSeverity: (tickets: RepairTicket[]) => PinSeverity;
  equipmentMarkers?: AssetItem[];
  selectedAssetId?: string | null;
  onSelectAsset?: (asset: AssetItem) => void;
  placementActive?: boolean;
  pendingCoords?: { x: number; y: number } | null;
  onPickCoords?: (coords: { x: number; y: number }) => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

const SEVERITY_3D: Record<
  PinSeverity,
  {
    floor: string;
    wallFront: string;
    wallSide: string;
    border: string;
    pinBg: string;
    glow: string;
  }
> = {
  critical: {
    floor: "rgba(254, 202, 202, 0.95)",
    wallFront: "rgba(220, 38, 38, 0.82)",
    wallSide: "rgba(185, 28, 28, 0.88)",
    border: "#DC2626",
    pinBg: "bg-red-600 text-white ring-red-200",
    glow: "0 0 22px rgba(220, 38, 38, 0.45)",
  },
  in_progress: {
    floor: "rgba(254, 243, 199, 0.95)",
    wallFront: "rgba(217, 119, 6, 0.78)",
    wallSide: "rgba(180, 83, 9, 0.85)",
    border: "#D97706",
    pinBg: "bg-amber-500 text-white ring-amber-200",
    glow: "0 0 18px rgba(217, 119, 6, 0.35)",
  },
  procurement: {
    floor: "rgba(233, 213, 255, 0.95)",
    wallFront: "rgba(124, 58, 237, 0.78)",
    wallSide: "rgba(109, 40, 217, 0.85)",
    border: "#7C3AED",
    pinBg: "bg-purple-600 text-white ring-purple-200",
    glow: "0 0 18px rgba(124, 58, 237, 0.35)",
  },
  normal: {
    floor: "rgba(255, 255, 255, 0.94)",
    wallFront: "rgba(214, 207, 196, 0.82)",
    wallSide: "rgba(184, 175, 162, 0.86)",
    border: "#C7BFB2",
    pinBg: "bg-emerald-600 text-white ring-white",
    glow: "none",
  },
};

const ZONE_FLOOR_TINT: Record<string, string> = {
  meeting_room: "rgba(254, 245, 238, 0.95)",
  executive: "rgba(253, 242, 240, 0.95)",
  storage: "rgba(245, 245, 244, 0.96)",
  common: "rgba(241, 245, 249, 0.94)",
  office: "rgba(255, 255, 255, 0.95)",
};

function clampZoom(z: number): number {
  return Math.min(1.65, Math.max(0.32, +z.toFixed(2)));
}

export function FloorPlan3D({
  locations,
  ticketsByRoom,
  selectedId,
  onSelect,
  getRoomSeverity,
  equipmentMarkers = [],
  selectedAssetId = null,
  onSelectAsset,
  placementActive = false,
  pendingCoords = null,
  onPickCoords,
  isFullscreen = false,
  onToggleFullscreen,
}: FloorPlan3DProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const manualZoomRef = useRef(false);

  const [fitZoom, setFitZoom] = useState(0.62);
  const [rotX, setRotX] = useState(54);
  const [rotZ, setRotZ] = useState(-26);
  const [zoom, setZoom] = useState(0.62);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [dragMode, setDragMode] = useState<"orbit" | "pan">("orbit");
  const [isInteracting, setIsInteracting] = useState(false);

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(
    new Map()
  );
  const didDragRef = useRef(false);
  const capturedPointerRef = useRef<number | null>(null);

  const singleDragRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    origRotX: number;
    origRotZ: number;
    origPanX: number;
    origPanY: number;
    effectiveMode: "orbit" | "pan";
  }>({
    pointerId: null,
    startX: 0,
    startY: 0,
    origRotX: 54,
    origRotZ: -26,
    origPanX: 0,
    origPanY: 0,
    effectiveMode: "orbit",
  });

  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startZoom: number;
    lastMidX: number;
    lastMidY: number;
  }>({
    active: false,
    startDist: 1,
    startZoom: 0.62,
    lastMidX: 0,
    lastMidY: 0,
  });

  // Measure container width so mobile & desktop automatically fit the 980px floor slab cleanly
  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 640;
      const computed = Math.min(
        0.85,
        Math.max(0.34, +((width - 20) / 1000).toFixed(2))
      );
      setFitZoom(computed);
      if (!manualZoomRef.current) {
        setZoom(computed);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Re-fit smoothly when toggling fullscreen
  useEffect(() => {
    manualZoomRef.current = false;
    setPanX(0);
    setPanY(0);
    setZoom(fitZoom);
  }, [isFullscreen, fitZoom]);

  // Passive:false wheel listener for smooth desktop trackpad/mouse zoom in fullscreen or Ctrl/Cmd+Wheel
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!isFullscreen && !e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      manualZoomRef.current = true;
      setZoom((z) => clampZoom(z - e.deltaY * 0.0012));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [isFullscreen]);

  const startSingleDrag = useCallback(
    (
      pointerId: number,
      x: number,
      y: number,
      forcePan: boolean
    ) => {
      singleDragRef.current = {
        pointerId,
        startX: x,
        startY: y,
        origRotX: rotX,
        origRotZ: rotZ,
        origPanX: panX,
        origPanY: panY,
        effectiveMode: forcePan ? "pan" : dragMode,
      };
    },
    [rotX, rotZ, panX, panY, dragMode]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-hud="true"]')) return;

    activePointersRef.current.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
    });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.max(
        10,
        Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)
      );
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      pinchRef.current = {
        active: true,
        startDist: dist,
        startZoom: zoom,
        lastMidX: midX,
        lastMidY: midY,
      };
      didDragRef.current = true;
      setIsInteracting(true);
      return;
    }

    if (activePointersRef.current.size === 1) {
      didDragRef.current = false;
      const forcePan = e.shiftKey || e.button === 1 || e.button === 2;
      startSingleDrag(e.pointerId, e.clientX, e.clientY, forcePan);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;
    activePointersRef.current.set(e.pointerId, {
      x: e.clientX,
      y: e.clientY,
    });

    if (activePointersRef.current.size === 2 && pinchRef.current.active) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;

      manualZoomRef.current = true;
      setZoom(clampZoom(pinchRef.current.startZoom * (dist / pinchRef.current.startDist)));
      setPanX((px) => px + (midX - pinchRef.current.lastMidX));
      setPanY((py) => py + (midY - pinchRef.current.lastMidY));
      pinchRef.current.lastMidX = midX;
      pinchRef.current.lastMidY = midY;
      return;
    }

    if (
      activePointersRef.current.size === 1 &&
      singleDragRef.current.pointerId === e.pointerId
    ) {
      const dx = e.clientX - singleDragRef.current.startX;
      const dy = e.clientY - singleDragRef.current.startY;

      if (!didDragRef.current && Math.hypot(dx, dy) > 6) {
        didDragRef.current = true;
        setIsInteracting(true);
        if (capturedPointerRef.current === null) {
          try {
            viewportRef.current?.setPointerCapture(e.pointerId);
            capturedPointerRef.current = e.pointerId;
          } catch {
            // ignore on browsers without synthetic capture support
          }
        }
      }

      if (!didDragRef.current) return;

      if (singleDragRef.current.effectiveMode === "pan") {
        setPanX(singleDragRef.current.origPanX + dx);
        setPanY(singleDragRef.current.origPanY + dy);
      } else {
        setRotZ(singleDragRef.current.origRotZ - dx * 0.35);
        setRotX(
          Math.max(12, Math.min(76, singleDragRef.current.origRotX - dy * 0.28))
        );
      }
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);

    if (capturedPointerRef.current === e.pointerId) {
      try {
        viewportRef.current?.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      capturedPointerRef.current = null;
    }

    if (activePointersRef.current.size === 1) {
      pinchRef.current.active = false;
      const [remId, remPt] = Array.from(activePointersRef.current.entries())[0];
      startSingleDrag(remId, remPt.x, remPt.y, false);
      return;
    }

    if (activePointersRef.current.size === 0) {
      pinchRef.current.active = false;
      singleDragRef.current.pointerId = null;
      setIsInteracting(false);
      setTimeout(() => {
        didDragRef.current = false;
      }, 0);
    }
  };

  const resetCamera = () => {
    manualZoomRef.current = false;
    setRotX(54);
    setRotZ(-26);
    setZoom(fitZoom);
    setPanX(0);
    setPanY(0);
  };

  // Precompute fallback marker coordinates spaced cleanly inside each room
  const markerPositions = useMemo(() => {
    const roomSeenCount: Record<string, number> = {};
    return equipmentMarkers.map((ast) => {
      const idxInRoom = roomSeenCount[ast.locationId] || 0;
      roomSeenCount[ast.locationId] = idxInRoom + 1;
      return {
        asset: ast,
        pos: getAssetSlabPercent(ast, idxInRoom),
      };
    });
  }, [equipmentMarkers]);

  return (
    <div
      className={`relative w-full ${
        isFullscreen ? "flex-1 min-h-[380px] h-full" : "h-[410px] sm:h-[520px]"
      } rounded-xl overflow-hidden border border-surface-200 bg-gradient-to-b from-[#ECEAE4] via-[#F4F2ED] to-[#E6E2DA] select-none`}
    >
      {/* Top-Left HUD: Touch Mode Switcher (Orbit vs Pan) */}
      <div
        data-hud="true"
        className="absolute top-2.5 left-2.5 z-30 flex items-center gap-1 bg-white/95 backdrop-blur border border-surface-200 rounded-xl p-1 shadow-sm"
      >
        <button
          type="button"
          onClick={() => setDragMode("orbit")}
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
            dragMode === "orbit"
              ? "bg-kku-600 text-white shadow-sm"
              : "text-stone-600 hover:bg-surface-100"
          }`}
        >
          <Compass className="w-3.5 h-3.5" />
          หมุน 3D
        </button>
        <button
          type="button"
          onClick={() => setDragMode("pan")}
          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
            dragMode === "pan"
              ? "bg-kku-600 text-white shadow-sm"
              : "text-stone-600 hover:bg-surface-100"
          }`}
        >
          <Move className="w-3.5 h-3.5" />
          เลื่อนผัง
        </button>
      </div>

      {/* Top-Right HUD: Zoom, Rotate 90, Fit & Fullscreen */}
      <div
        data-hud="true"
        className="absolute top-2.5 right-2.5 z-30 flex items-center gap-0.5 bg-white/95 backdrop-blur border border-surface-200 rounded-xl p-1 shadow-sm"
      >
        <button
          type="button"
          onClick={() => {
            manualZoomRef.current = true;
            setZoom((z) => clampZoom(z + 0.14));
          }}
          className="p-2 rounded-lg hover:bg-surface-100 text-stone-700"
          title="ซูมเข้า"
          aria-label="ซูมเข้า"
        >
          <Plus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => {
            manualZoomRef.current = true;
            setZoom((z) => clampZoom(z - 0.14));
          }}
          className="p-2 rounded-lg hover:bg-surface-100 text-stone-700"
          title="ซูมออก"
          aria-label="ซูมออก"
        >
          <Minus className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setRotZ((z) => z - 90)}
          className="p-2 rounded-lg hover:bg-surface-100 text-stone-700"
          title="หมุน 90 องศา"
          aria-label="หมุน 90 องศา"
        >
          <RotateCw className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={resetCamera}
          className="p-2 rounded-lg hover:bg-surface-100 text-stone-700"
          title="พอดีหน้าจอ"
          aria-label="พอดีหน้าจอ"
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        {onToggleFullscreen && (
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="p-2 rounded-lg hover:bg-kku-50 text-kku-700"
            title={isFullscreen ? "ย่อกลับ" : "ขยายเต็มจอ"}
            aria-label={isFullscreen ? "ย่อกลับ" : "ขยายเต็มจอ"}
          >
            {isFullscreen ? (
              <Minimize2 className="w-4 h-4" />
            ) : (
              <Maximize2 className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Bottom Scrollable Quick Wing & Angle Presets */}
      <div
        data-hud="true"
        className="absolute bottom-2.5 inset-x-2.5 z-30 flex items-center gap-1.5 overflow-x-auto pb-0.5"
      >
        <button
          type="button"
          onClick={resetCamera}
          className="shrink-0 rounded-xl bg-white/95 hover:bg-white border border-surface-200 px-3 py-1.5 text-[11px] font-semibold text-stone-700 shadow-sm"
        >
          ทั้งชั้น
        </button>
        <button
          type="button"
          onClick={() => {
            manualZoomRef.current = true;
            setRotX(50);
            setRotZ(-14);
            setZoom(clampZoom(Math.max(0.62, fitZoom * 1.45)));
            setPanX(140);
            setPanY(10);
          }}
          className="shrink-0 rounded-xl bg-white/95 hover:bg-white border border-surface-200 px-3 py-1.5 text-[11px] font-semibold text-stone-700 shadow-sm"
        >
          ฝั่งซ้าย (ห้องประชุม)
        </button>
        <button
          type="button"
          onClick={() => {
            manualZoomRef.current = true;
            setRotX(50);
            setRotZ(14);
            setZoom(clampZoom(Math.max(0.64, fitZoom * 1.5)));
            setPanX(-165);
            setPanY(10);
          }}
          className="shrink-0 rounded-xl bg-white/95 hover:bg-white border border-surface-200 px-3 py-1.5 text-[11px] font-semibold text-stone-700 shadow-sm"
        >
          ฝั่งขวา (ผู้บริหาร)
        </button>
        <button
          type="button"
          onClick={() => {
            manualZoomRef.current = true;
            setRotX(14);
            setRotZ(0);
            setZoom(fitZoom);
            setPanX(0);
            setPanY(0);
          }}
          className="shrink-0 rounded-xl bg-white/95 hover:bg-white border border-surface-200 px-3 py-1.5 text-[11px] font-semibold text-stone-700 shadow-sm"
        >
          มุมสูง 2.5D
        </button>
        <span className="hidden sm:inline-flex items-center ml-auto shrink-0 rounded-xl bg-white/80 border border-surface-200 px-2.5 py-1 text-[10px] text-stone-500">
          ถ่าง 2 นิ้วเพื่อซูม/เลื่อน • กด Shift+ลาก เพื่อเลื่อนผัง
        </span>
      </div>

      {/* 3D Gesture Viewport */}
      <div
        ref={viewportRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        className={`w-full h-full flex items-center justify-center touch-none ${
          placementActive
            ? "cursor-crosshair"
            : dragMode === "pan"
            ? "cursor-move"
            : "cursor-grab active:cursor-grabbing"
        }`}
        style={{ perspective: "1300px", touchAction: "none" }}
      >
        {/* Floor 5 Base Slab */}
        <div
          className={`relative ${
            isInteracting ? "" : "transition-transform duration-150 ease-out"
          }`}
          style={{
            width: `${SLAB_WIDTH}px`,
            height: `${SLAB_HEIGHT}px`,
            transformStyle: "preserve-3d",
            transform: `translate3d(${panX}px, ${panY}px, 0px) scale(${zoom}) rotateX(${rotX}deg) rotateZ(${rotZ}deg)`,
          }}
        >
          {/* Base Slab Shadow & Thickness */}
          <div
            className="absolute inset-0 rounded-2xl border-2 border-stone-300 bg-[#F9F8F5]"
            style={{
              boxShadow: "0 32px 60px rgba(28, 25, 23, 0.24)",
              transform: "translateZ(0px)",
            }}
          />
          {/* Slab Front Thickness */}
          <div
            className="absolute left-0 right-0 bottom-0 h-[14px] bg-stone-400/90 rounded-b-xl"
            style={{
              transformOrigin: "bottom",
              transform: "rotateX(-90deg)",
            }}
          />
          {/* Slab Right Thickness */}
          <div
            className="absolute top-0 bottom-0 right-0 w-[14px] bg-stone-500/80 rounded-r-xl"
            style={{
              transformOrigin: "right",
              transform: "rotateY(90deg)",
            }}
          />

          {/* Wing Floor Markings */}
          <div
            className="absolute left-[18px] top-[18px] w-[530px] h-[502px] rounded-xl border border-dashed border-stone-300/80 pointer-events-none"
            style={{ transform: "translateZ(1px)" }}
          />
          {/* Central Courtyard Outline */}
          <div
            className="absolute left-[146px] top-[134px] w-[264px] h-[264px] rounded-xl border border-dashed border-stone-300/70 bg-stone-200/35 pointer-events-none flex items-center justify-center"
            style={{ transform: "translateZ(1px)" }}
          >
            <span className="text-[11px] font-semibold tracking-wider text-stone-400">
              ลานกลางอาคาร ชั้น 5
            </span>
          </div>
          <div
            className="absolute left-[696px] top-[18px] w-[268px] h-[502px] rounded-xl border border-dashed border-kku-200 bg-kku-50/30 pointer-events-none"
            style={{ transform: "translateZ(1px)" }}
          />

          {/* 3D Extruded Rooms */}
          {locations.map((loc, idx) => {
            const geom = ROOM_LAYOUT_3D[loc.id] ?? {
              x: Math.min(
                740,
                Math.max(26, Math.round((loc.mapCoords?.x ?? 45) * 7.6))
              ),
              y: Math.min(
                430,
                Math.max(
                  26,
                  Math.round((loc.mapCoords?.y ?? 45) * 4.2) + (idx % 3) * 14
                )
              ),
              w: 108,
              h: 64,
              wallHeight: 28,
            };

            const roomTickets = ticketsByRoom[loc.id] ?? [];
            const activeCount = roomTickets.filter(
              (t) => t.status !== "completed" && t.status !== "cancelled"
            ).length;
            const severity = getRoomSeverity(roomTickets);
            const palette = SEVERITY_3D[severity];
            const isSelected = selectedId === loc.id;
            const floorColor =
              severity === "normal"
                ? ZONE_FLOOR_TINT[loc.zone] || palette.floor
                : palette.floor;

            const wallH = isSelected ? geom.wallHeight + 10 : geom.wallHeight;

            return (
              <button
                key={loc.id}
                type="button"
                onClick={() => {
                  if (didDragRef.current) return;
                  onSelect(loc.id);
                }}
                title={`ห้อง ${loc.roomCode} ${loc.name} (${activeCount} งานค้าง)`}
                className="absolute text-left focus:outline-none group"
                style={{
                  left: `${geom.x}px`,
                  top: `${geom.y}px`,
                  width: `${geom.w}px`,
                  height: `${geom.h}px`,
                  transformStyle: "preserve-3d",
                  transform: `translateZ(${isSelected ? 4 : 2}px)`,
                }}
              >
                {/* Room Floor Plate */}
                <div
                  className="absolute inset-0 rounded-md transition-all"
                  style={{
                    backgroundColor: floorColor,
                    border: isSelected
                      ? "2.5px solid #1C1917"
                      : `1.5px solid ${palette.border}`,
                    boxShadow: isSelected
                      ? "0 0 24px rgba(36, 107, 69, 0.4)"
                      : palette.glow,
                  }}
                />

                {/* South (Front) Wall */}
                <div
                  className="absolute left-0 right-0 bottom-0 pointer-events-none transition-all"
                  style={{
                    height: `${wallH}px`,
                    backgroundColor: isSelected
                      ? "rgba(36, 107, 69, 0.85)"
                      : palette.wallFront,
                    transformOrigin: "bottom",
                    transform: "rotateX(-90deg)",
                    borderBottom: "1px solid rgba(255,255,255,0.4)",
                  }}
                />

                {/* North (Back) Wall */}
                <div
                  className="absolute left-0 right-0 top-0 pointer-events-none transition-all"
                  style={{
                    height: `${wallH}px`,
                    backgroundColor: isSelected
                      ? "rgba(28, 85, 55, 0.8)"
                      : palette.wallSide,
                    transformOrigin: "top",
                    transform: "rotateX(90deg)",
                  }}
                />

                {/* East (Right) Wall */}
                <div
                  className="absolute top-0 bottom-0 right-0 pointer-events-none transition-all"
                  style={{
                    width: `${wallH}px`,
                    backgroundColor: isSelected
                      ? "rgba(28, 85, 55, 0.84)"
                      : palette.wallSide,
                    transformOrigin: "right",
                    transform: "rotateY(90deg)",
                  }}
                />

                {/* West (Left) Wall */}
                <div
                  className="absolute top-0 bottom-0 left-0 pointer-events-none transition-all"
                  style={{
                    width: `${wallH}px`,
                    backgroundColor: isSelected
                      ? "rgba(36, 107, 69, 0.78)"
                      : palette.wallFront,
                    transformOrigin: "left",
                    transform: "rotateY(-90deg)",
                  }}
                />

                {/* Translucent Roof / Room Label Plate */}
                <div
                  className="absolute inset-0 rounded-md flex flex-col items-center justify-center p-1 text-center transition-all"
                  style={{
                    transform: `translateZ(${wallH}px)`,
                    backgroundColor:
                      severity === "normal"
                        ? isSelected
                          ? "rgba(228, 240, 232, 0.9)"
                          : "rgba(255, 255, 255, 0.68)"
                        : palette.floor,
                    border: isSelected
                      ? "2px solid #246B45"
                      : `1px solid ${palette.border}`,
                  }}
                >
                  <span
                    className={`font-mono font-bold leading-none ${
                      geom.h < 55 ? "text-[10px]" : "text-xs"
                    } ${
                      severity === "critical"
                        ? "text-red-900"
                        : severity === "in_progress"
                        ? "text-amber-900"
                        : severity === "procurement"
                        ? "text-purple-900"
                        : "text-stone-800"
                    }`}
                  >
                    {loc.roomCode}
                  </span>
                  {geom.h >= 68 && (
                    <span className="text-[9px] text-stone-600 leading-tight mt-0.5 line-clamp-2 px-0.5">
                      {loc.name.replace(/^ห้อง/, "")}
                    </span>
                  )}
                </div>

                {/* Floating 3D Status Beacon (counter-rotated to face viewer) */}
                {(activeCount > 0 || isSelected) && (
                  <div
                    className="absolute left-1/2 top-1/2 pointer-events-none"
                    style={{
                      transformStyle: "preserve-3d",
                      transform: `translate(-50%, -50%) translateZ(${
                        wallH + 18
                      }px) rotateZ(${-rotZ}deg) rotateX(${-rotX}deg)`,
                    }}
                  >
                    <div className="relative flex items-center justify-center">
                      {severity === "critical" && (
                        <span className="absolute inset-0 rounded-full bg-red-500 opacity-60 animate-ping" />
                      )}
                      <span
                        className={`relative inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold shadow-lg ring-2 whitespace-nowrap ${palette.pinBg}`}
                      >
                        {loc.roomCode}
                        {activeCount > 0 && (
                          <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-white text-stone-900 text-[9px] font-extrabold">
                            {activeCount}
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                )}
              </button>
            );
          })}

          {/* 3D Equipment Markers (CCTV / Fire Extinguishers / Fire Hoses) */}
          {markerPositions.map(({ asset, pos }) => {
            const isSelected = asset.id === selectedAssetId;
            const isFaulty = asset.status !== "active";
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
                onClick={(e) => {
                  e.stopPropagation();
                  if (didDragRef.current) return;
                  onSelectAsset?.(asset);
                }}
                title={`${asset.assetCode}: ${asset.name}`}
                className="absolute z-20 focus:outline-none"
                style={{
                  left: `${(pos.x / 100) * SLAB_WIDTH}px`,
                  top: `${(pos.y / 100) * SLAB_HEIGHT}px`,
                  transformStyle: "preserve-3d",
                  transform: `translate(-50%, -50%) translateZ(48px) rotateZ(${-rotZ}deg) rotateX(${-rotX}deg)`,
                }}
              >
                <span
                  className={`relative inline-flex items-center justify-center w-7 h-7 rounded-full shadow-lg ring-2 transition-transform ${badgeStyle} ${
                    isSelected ? "scale-125 ring-stone-900 ring-offset-1" : "hover:scale-110"
                  }`}
                >
                  {asset.assetType === "cctv" ? (
                    <Video className="w-3.5 h-3.5" />
                  ) : asset.assetType === "fire_extinguisher" ? (
                    <Flame className="w-3.5 h-3.5" />
                  ) : (
                    <Droplets className="w-3.5 h-3.5" />
                  )}
                  {isFaulty && (
                    <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-300 border border-stone-900" />
                  )}
                </span>
              </button>
            );
          })}

          {/* Interactive Pin Placement Plane (active in placement mode) */}
          {placementActive && (
            <div
              role="button"
              tabIndex={0}
              aria-label="แตะจุดติดตั้งบนผัง 3D"
              onClick={(e) => {
                if (didDragRef.current) return;
                const x = Math.max(
                  1,
                  Math.min(
                    99,
                    +((e.nativeEvent.offsetX / SLAB_WIDTH) * 100).toFixed(1)
                  )
                );
                const y = Math.max(
                  1,
                  Math.min(
                    99,
                    +((e.nativeEvent.offsetY / SLAB_HEIGHT) * 100).toFixed(1)
                  )
                );
                onPickCoords?.({ x, y });
              }}
              className="absolute inset-0 z-20 cursor-crosshair bg-kku-500/10 border-2 border-dashed border-kku-600/70 rounded-2xl"
              style={{ transform: "translateZ(42px)" }}
            />
          )}

          {/* Pending Preview Pin */}
          {pendingCoords && (
            <div
              className="absolute z-30 pointer-events-none"
              style={{
                left: `${(pendingCoords.x / 100) * SLAB_WIDTH}px`,
                top: `${(pendingCoords.y / 100) * SLAB_HEIGHT}px`,
                transformStyle: "preserve-3d",
                transform: `translate(-50%, -50%) translateZ(54px) rotateZ(${-rotZ}deg) rotateX(${-rotX}deg)`,
              }}
            >
              <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-kku-600 text-white ring-4 ring-kku-200 shadow-xl animate-bounce text-xs font-bold">
                +
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
