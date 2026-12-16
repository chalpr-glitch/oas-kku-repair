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

export interface ArchitecturalFeature {
  id: string;
  kind: "stairwell" | "elevator";
  label: string;
  subLabel?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  wallHeight: number;
  stepDirection?: "vertical" | "horizontal";
}

export const FLOOR5_WINGS = {
  left: { x: 20, y: 20, w: 526, h: 498 },
  right: { x: 696, y: 20, w: 172, h: 498 },
  eastHall: { x: 866, y: 192, w: 96, h: 144 },
} as const;

export const FLOOR5_COURTYARD = {
  x: 162,
  y: 154,
  w: 232,
  h: 228,
} as const;

export interface ExitSignMarker {
  id: string;
  label: string;
  direction: "up" | "down" | "left" | "right";
  x: number;
  y: number;
}

export const FLOOR5_EXIT_ROUTES: string[] = [
  // ทางเดินลานกลางทิศเหนือ -> บันไดหนีไฟลานเหนือ
  "M 137 130 L 284 130 L 284 146",
  "M 419 130 L 284 130",
  // ทางเดินลานกลางทิศตะวันตก แยกขึ้นเหนือ/ลงใต้
  "M 137 245 L 137 130",
  "M 137 265 L 137 407",
  // ทางเดินลานกลางทิศใต้ -> บันไดหนีไฟลานใต้
  "M 137 407 L 284 407 L 284 390",
  "M 419 407 L 284 407",
  // โถงปากทางเชื่อมกลาง -> บันไดหนีไฟสะพานกลาง
  "M 419 266 L 575 266 L 575 292",
  // ฝั่งขวา (บนและล่าง) -> บันไดหนีไฟฝั่งผู้บริหาร
  "M 784 96 L 784 264 L 730 264 L 730 238",
  "M 784 446 L 784 264",
];

export const FLOOR5_EXIT_SIGNS: ExitSignMarker[] = [
  { id: "EXIT-SIGN-NORTH", label: "EXIT ↓", direction: "down", x: 284, y: 126 },
  { id: "EXIT-SIGN-SOUTH", label: "EXIT ↑", direction: "up", x: 284, y: 410 },
  { id: "EXIT-SIGN-BRIDGE", label: "EXIT ↓", direction: "down", x: 575, y: 266 },
  { id: "EXIT-SIGN-EAST", label: "EXIT ↑", direction: "up", x: 730, y: 256 },
];

export const FLOOR5_YOU_ARE_HERE = { x: 322, y: 407 } as const;
export const FLOOR5_NO_ELEVATOR_WARN = { x: 776, y: 216 } as const;

/**
 * ผังสถาปัตยกรรม 3 มิติ อาคารพิมล กลกิจ ชั้น 5 (980 x 540)
 * ปรับตามป้ายแผนผังหนีไฟจริง: ขยายทางเดินวงแหวนรอบลานกลางฝั่งซ้าย + จัดแนวแกน Y ฝั่งขวา
 */
export const ROOM_LAYOUT_3D: Record<string, RoomGeometry> = {
  // ===== ฝั่งซ้ายบน / ทิศตะวันออก (019, 020 Culinary, ห้องน้ำชาย C01-M, ลิฟต์, ห้องน้ำหญิง C01-F, 021 ราชาวดี, 022) =====
  "019": { x: 26, y: 26, w: 86, h: 194, wallHeight: 34 }, // ห้องดุสิตา
  "020": { x: 118, y: 26, w: 124, h: 80, wallHeight: 34 }, // ห้องสร้อยสุวรรณา (Culinary)
  "C01-M": { x: 245, y: 26, w: 24, h: 80, wallHeight: 24 }, // ห้องน้ำชาย ทิศตะวันออก (ติด Culinary)
  "C01-F": { x: 299, y: 26, w: 24, h: 80, wallHeight: 24 }, // ห้องน้ำหญิง ทิศตะวันออก (ติดราชาวดี)
  "021": { x: 326, y: 26, w: 214, h: 80, wallHeight: 34 }, // ห้องราชาวดี
  "022": { x: 444, y: 112, w: 96, h: 122, wallHeight: 32 }, // ห้องสโมสรนักศึกษา

  // ===== ฝั่งซ้ายกลาง-ล่าง / ทิศตะวันตก (018, 017, 016, 015 พัสดุ, ห้องน้ำหญิง C02-F, ลิฟต์, ห้องน้ำชาย C02-M, 014, 013) =====
  "018": { x: 26, y: 226, w: 86, h: 48, wallHeight: 30 }, // ห้องสุพรรณิการ์
  "017": { x: 26, y: 280, w: 86, h: 140, wallHeight: 28 }, // ห้อง Production
  "016": { x: 26, y: 426, w: 132, h: 86, wallHeight: 34 }, // ห้องสรัสจันทร
  "015": { x: 164, y: 432, w: 78, h: 80, wallHeight: 28 }, // ห้องเก็บพัสดุ
  "C02-F": { x: 245, y: 432, w: 24, h: 80, wallHeight: 24 }, // ห้องน้ำหญิง ทิศตะวันตก (ติดห้องเก็บพัสดุ)
  "C02-M": { x: 299, y: 432, w: 24, h: 80, wallHeight: 24 }, // ห้องน้ำชาย ทิศตะวันตก (ติดจัดการศึกษาตลอดชีวิต)
  "014": { x: 326, y: 432, w: 214, h: 80, wallHeight: 30 }, // ศูนย์จัดการศึกษาตลอดชีวิต
  "013": { x: 444, y: 298, w: 96, h: 128, wallHeight: 30 }, // ศูนย์บริการวิชาการสังคม

  // ===== สะพานเชื่อมกลาง (โถงทางเดินเชื่อมฝั่งซ้าย-ขวา) =====
  C04: { x: 544, y: 244, w: 154, h: 44, wallHeight: 14 }, // โถงทางเดินเชื่อมกลาง ชั้น 5

  // ===== ฝั่งขวาส่วนบน (01–04 + กองบริหารงานสำนัก 023) =====
  "01": { x: 704, y: 26, w: 72, h: 36, wallHeight: 28 }, // ผอ.กองฯ
  "02": { x: 704, y: 65, w: 72, h: 36, wallHeight: 26 }, // หัวหน้าภารกิจ
  "03": { x: 704, y: 104, w: 72, h: 36, wallHeight: 26 }, // พัสดุ
  "04": { x: 704, y: 143, w: 72, h: 36, wallHeight: 26 }, // การเงิน
  "023": { x: 792, y: 26, w: 70, h: 153, wallHeight: 32 }, // กองบริหารงานสำนัก

  // ===== ฝั่งขวาส่วนกลาง (ประตูเข้าผู้บริหาร 05 + ห้องมณีเทวา 06 ยื่นด้านขวา) =====
  "05": { x: 806, y: 242, w: 50, h: 44, wallHeight: 20 }, // ประตูเข้าผู้บริหาร
  "06": { x: 870, y: 198, w: 86, h: 132, wallHeight: 38 }, // ห้องมณีเทวา

  // ===== ฝั่งขวาส่วนล่าง / ด้านหน้า (ห้องน้ำหญิง C03-F / ชาย C03-M, 07–010, หน้าห้องผู้บริหาร 024, 011, ห้องครัว 025, 012) =====
  "C03-F": { x: 704, y: 294, w: 34, h: 40, wallHeight: 22 }, // ห้องน้ำหญิง ฝั่งด้านหน้า (ซ้ายมือ)
  "C03-M": { x: 742, y: 294, w: 34, h: 40, wallHeight: 22 }, // ห้องน้ำชาย ฝั่งด้านหน้า (ขวามือ)
  "07": { x: 704, y: 338, w: 72, h: 40, wallHeight: 28 }, // รอง ผอ.
  "08": { x: 704, y: 382, w: 72, h: 40, wallHeight: 28 }, // รอง ผอ.
  "09": { x: 704, y: 426, w: 72, h: 40, wallHeight: 26 }, // ห้อง 09
  "010": { x: 704, y: 470, w: 72, h: 42, wallHeight: 26 }, // ห้องอาหารผู้บริหาร
  "024": { x: 792, y: 338, w: 70, h: 84, wallHeight: 20 }, // หน้าห้องผู้บริหาร
  "011": { x: 814, y: 426, w: 48, h: 40, wallHeight: 34 }, // ห้อง ผอ.สำนักฯ
  "025": { x: 780, y: 470, w: 32, h: 42, wallHeight: 24 }, // ห้องครัว (ระหว่าง 010 กับ 012)
  "012": { x: 816, y: 470, w: 46, h: 42, wallHeight: 32 }, // ห้องรับรอง ผอ.สำนักฯ
};

/**
 * บันไดหนีไฟ 4 จุด และโถงลิฟต์ 1 จุด ตามแปลนจริงอาคารพิมล กลกิจ ชั้น 5
 */
export const FLOOR5_FEATURES: ArchitecturalFeature[] = [
  {
    id: "STAIR-NORTH",
    kind: "stairwell",
    label: "บันได",
    subLabel: "ลานเหนือ",
    x: 262,
    y: 144,
    w: 44,
    h: 42,
    wallHeight: 22,
    stepDirection: "vertical",
  },
  {
    id: "STAIR-SOUTH",
    kind: "stairwell",
    label: "บันได",
    subLabel: "ลานใต้",
    x: 262,
    y: 350,
    w: 44,
    h: 42,
    wallHeight: 22,
    stepDirection: "vertical",
  },
  {
    id: "STAIR-BRIDGE",
    kind: "stairwell",
    label: "บันได",
    subLabel: "สะพานกลาง",
    x: 554,
    y: 292,
    w: 42,
    h: 82,
    wallHeight: 24,
    stepDirection: "vertical",
  },
  {
    id: "STAIR-EAST",
    kind: "stairwell",
    label: "บันได",
    subLabel: "ฝั่งขวา",
    x: 704,
    y: 185,
    w: 52,
    h: 52,
    wallHeight: 24,
    stepDirection: "horizontal",
  },
  {
    id: "ELEVATOR-NORTH",
    kind: "elevator",
    label: "ลิฟต์",
    subLabel: "ทิศตะวันออก",
    x: 272,
    y: 26,
    w: 24,
    h: 80,
    wallHeight: 28,
  },
  {
    id: "ELEVATOR-SOUTH",
    kind: "elevator",
    label: "ลิฟต์",
    subLabel: "ทิศตะวันตก",
    x: 272,
    y: 432,
    w: 24,
    h: 80,
    wallHeight: 28,
  },
  {
    id: "ELEVATOR-EAST",
    kind: "elevator",
    label: "ลิฟต์",
    subLabel: "Elevator",
    x: 760,
    y: 195,
    w: 32,
    h: 42,
    wallHeight: 30,
  },
];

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
  showExitLayer?: boolean;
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
  showExitLayer = true,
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
            className="absolute rounded-xl border border-dashed border-stone-300/80 pointer-events-none"
            style={{
              left: `${FLOOR5_WINGS.left.x}px`,
              top: `${FLOOR5_WINGS.left.y}px`,
              width: `${FLOOR5_WINGS.left.w}px`,
              height: `${FLOOR5_WINGS.left.h}px`,
              transform: "translateZ(1px)",
            }}
          />
          {/* Central Courtyard Outline (with wider 4-sided corridor ring) */}
          <div
            className="absolute rounded-xl border border-dashed border-stone-300/80 bg-stone-200/35 pointer-events-none flex items-center justify-center"
            style={{
              left: `${FLOOR5_COURTYARD.x}px`,
              top: `${FLOOR5_COURTYARD.y}px`,
              width: `${FLOOR5_COURTYARD.w}px`,
              height: `${FLOOR5_COURTYARD.h}px`,
              transform: "translateZ(1px)",
            }}
          >
            <span className="text-[11px] font-semibold tracking-wider text-stone-400">
              ลานกลางอาคาร ชั้น 5
            </span>
          </div>
          {/* Right Wing & Protruding Room 06 Pad */}
          <div
            className="absolute rounded-xl border border-dashed border-kku-200 bg-kku-50/30 pointer-events-none"
            style={{
              left: `${FLOOR5_WINGS.right.x}px`,
              top: `${FLOOR5_WINGS.right.y}px`,
              width: `${FLOOR5_WINGS.right.w}px`,
              height: `${FLOOR5_WINGS.right.h}px`,
              transform: "translateZ(1px)",
            }}
          />
          <div
            className="absolute rounded-xl border border-dashed border-kku-200 bg-kku-50/30 pointer-events-none"
            style={{
              left: `${FLOOR5_WINGS.eastHall.x}px`,
              top: `${FLOOR5_WINGS.eastHall.y}px`,
              width: `${FLOOR5_WINGS.eastHall.w}px`,
              height: `${FLOOR5_WINGS.eastHall.h}px`,
              transform: "translateZ(1px)",
            }}
          />
          {/* Continuous Middle Lobby Floor Strip (Bridge C04 -> Right Wing Lobby 05 -> 06) */}
          <div
            className="absolute rounded-lg bg-stone-200/45 border border-dashed border-stone-300/70 pointer-events-none"
            style={{
              left: "696px",
              top: "242px",
              width: "172px",
              height: "46px",
              transform: "translateZ(1px)",
            }}
          />

          {/* 3D Architectural Features: 4 Fire Stairwells + 1 Elevator Shaft */}
          {FLOOR5_FEATURES.map((feat) => {
            const isElevator = feat.kind === "elevator";
            const frontColor = isElevator
              ? "rgba(71, 85, 105, 0.85)"
              : "rgba(120, 113, 108, 0.78)";
            const sideColor = isElevator
              ? "rgba(51, 65, 85, 0.9)"
              : "rgba(87, 83, 78, 0.84)";
            const topBg = isElevator
              ? "rgba(226, 232, 240, 0.92)"
              : feat.stepDirection === "horizontal"
              ? "repeating-linear-gradient(90deg, #F5F5F4 0px, #F5F5F4 5px, #D6D3D1 5px, #D6D3D1 6px)"
              : "repeating-linear-gradient(0deg, #F5F5F4 0px, #F5F5F4 5px, #D6D3D1 5px, #D6D3D1 6px)";

            return (
              <div
                key={feat.id}
                title={`${feat.label}${feat.subLabel ? ` (${feat.subLabel})` : ""}`}
                className="absolute pointer-events-none"
                style={{
                  left: `${feat.x}px`,
                  top: `${feat.y}px`,
                  width: `${feat.w}px`,
                  height: `${feat.h}px`,
                  transformStyle: "preserve-3d",
                  transform: "translateZ(2px)",
                }}
              >
                <div
                  className="absolute inset-0 rounded"
                  style={{
                    backgroundColor: "rgba(231, 229, 228, 0.9)",
                    border: "1.5px solid #78716C",
                  }}
                />
                <div
                  className="absolute left-0 right-0 bottom-0"
                  style={{
                    height: `${feat.wallHeight}px`,
                    backgroundColor: frontColor,
                    transformOrigin: "bottom",
                    transform: "rotateX(-90deg)",
                  }}
                />
                <div
                  className="absolute left-0 right-0 top-0"
                  style={{
                    height: `${feat.wallHeight}px`,
                    backgroundColor: sideColor,
                    transformOrigin: "top",
                    transform: "rotateX(90deg)",
                  }}
                />
                <div
                  className="absolute top-0 bottom-0 right-0"
                  style={{
                    width: `${feat.wallHeight}px`,
                    backgroundColor: sideColor,
                    transformOrigin: "right",
                    transform: "rotateY(90deg)",
                  }}
                />
                <div
                  className="absolute top-0 bottom-0 left-0"
                  style={{
                    width: `${feat.wallHeight}px`,
                    backgroundColor: frontColor,
                    transformOrigin: "left",
                    transform: "rotateY(-90deg)",
                  }}
                />
                <div
                  className="absolute inset-0 rounded flex flex-col items-center justify-center p-0.5 text-center border border-stone-500/80 overflow-hidden"
                  style={{
                    transform: `translateZ(${feat.wallHeight}px)`,
                    background: topBg,
                  }}
                >
                  {isElevator ? (
                    <span className="px-1 py-0.5 rounded bg-slate-800/85 text-white text-[8px] font-bold leading-none">
                      {feat.label}
                    </span>
                  ) : (
                    <span className="px-1 py-0.5 rounded bg-white/85 text-stone-700 text-[8px] font-bold leading-none shadow-sm">
                      {feat.label}
                    </span>
                  )}
                </div>
              </div>
            );
          })}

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
                className="absolute text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kku-500 rounded-md group"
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
                  className="absolute inset-0 rounded-md transition-[border-color,background-color,box-shadow]"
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
                  className="absolute left-0 right-0 bottom-0 pointer-events-none transition-[background-color]"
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
                  className="absolute left-0 right-0 top-0 pointer-events-none transition-[background-color]"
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
                  className="absolute top-0 bottom-0 right-0 pointer-events-none transition-[background-color]"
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
                  className="absolute top-0 bottom-0 left-0 pointer-events-none transition-[background-color]"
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
                  className="absolute inset-0 rounded-md flex flex-col items-center justify-center p-1 text-center transition-[border-color,background-color]"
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

          {/* 3D Equipment Markers (CCTV / Fire Extinguishers / Fire Hoses / M / B / EXIT) */}
          {markerPositions.map(({ asset, pos }) => {
            const isSelected = asset.id === selectedAssetId;
            const isFaulty = asset.status !== "active";

            const renderMarkerContent = () => {
              switch (asset.assetType) {
                case "cctv":
                  return {
                    shapeClass:
                      "w-7 h-7 rounded-full bg-indigo-600 text-white ring-2 ring-indigo-200",
                    node: <Video className="w-3.5 h-3.5" />,
                  };
                case "fire_extinguisher":
                  return {
                    shapeClass:
                      "w-7 h-7 rounded-full bg-rose-600 text-white ring-2 ring-rose-200",
                    node: <Flame className="w-3.5 h-3.5" />,
                  };
                case "fire_hose":
                  return {
                    shapeClass:
                      "w-7 h-7 rounded-md bg-orange-600 text-white ring-2 ring-orange-200",
                    node: <Droplets className="w-3.5 h-3.5" />,
                  };
                case "manual_call_point":
                  return {
                    shapeClass:
                      "w-6 h-6 rounded-md bg-yellow-400 text-stone-950 ring-2 ring-stone-900 font-extrabold text-[11px]",
                    node: <span>M</span>,
                  };
                case "alarm_bell":
                  return {
                    shapeClass:
                      "w-6 h-6 rounded-full bg-amber-300 text-stone-950 ring-2 ring-stone-900 font-extrabold text-[11px]",
                    node: <span>B</span>,
                  };
                case "emergency_exit":
                  return {
                    shapeClass:
                      "h-5 px-1.5 rounded bg-emerald-600 text-white ring-2 ring-emerald-200 font-extrabold text-[9px] tracking-tight",
                    node: <span>EXIT</span>,
                  };
                default:
                  return {
                    shapeClass:
                      "w-6 h-6 rounded-full bg-stone-700 text-white ring-2 ring-stone-200",
                    node: <Droplets className="w-3 h-3" />,
                  };
              }
            };

            const marker = renderMarkerContent();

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
                className="absolute z-20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kku-500 rounded-full"
                style={{
                  left: `${(pos.x / 100) * SLAB_WIDTH}px`,
                  top: `${(pos.y / 100) * SLAB_HEIGHT}px`,
                  transformStyle: "preserve-3d",
                  transform: `translate(-50%, -50%) translateZ(48px) rotateZ(${-rotZ}deg) rotateX(${-rotX}deg)`,
                }}
              >
                <span
                  className={`relative inline-flex items-center justify-center shadow-lg transition-transform ${marker.shapeClass} ${
                    isSelected
                      ? "scale-125 ring-stone-900 ring-offset-1"
                      : "hover:scale-110"
                  }`}
                >
                  {marker.node}
                  {isFaulty && (
                    <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-300 border border-stone-900" />
                  )}
                </span>
              </button>
            );
          })}

          {/* Emergency Exit Layer (Routes + EXIT Badges + You Are Here + Elevator Warning) */}
          {showExitLayer && (
            <>
              <svg
                viewBox={`0 0 ${SLAB_WIDTH} ${SLAB_HEIGHT}`}
                className="absolute inset-0 w-full h-full pointer-events-none"
                style={{ transform: "translateZ(3px)" }}
                aria-hidden="true"
              >
                <defs>
                  <marker
                    id="exit-arrow-3d"
                    viewBox="0 0 10 10"
                    refX="7"
                    refY="5"
                    markerWidth="4.5"
                    markerHeight="4.5"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#DC2626" />
                  </marker>
                </defs>
                {FLOOR5_EXIT_ROUTES.map((d, idx) => (
                  <path
                    key={idx}
                    d={d}
                    stroke="#DC2626"
                    strokeWidth="3"
                    strokeDasharray="7 5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                    markerEnd="url(#exit-arrow-3d)"
                    opacity="0.88"
                  />
                ))}
                <circle
                  cx={FLOOR5_YOU_ARE_HERE.x}
                  cy={FLOOR5_YOU_ARE_HERE.y}
                  r="6"
                  fill="#DC2626"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
              </svg>

              {FLOOR5_EXIT_SIGNS.map((sign) => (
                <div
                  key={sign.id}
                  className="absolute pointer-events-none"
                  style={{
                    left: `${sign.x}px`,
                    top: `${sign.y}px`,
                    transformStyle: "preserve-3d",
                    transform: `translate(-50%, -50%) translateZ(40px) rotateZ(${-rotZ}deg) rotateX(${-rotX}deg)`,
                  }}
                >
                  <span className="inline-flex items-center bg-emerald-600 text-white border border-white shadow-md rounded px-1.5 py-0.5 text-[9px] font-extrabold tracking-tight whitespace-nowrap">
                    {sign.label}
                  </span>
                </div>
              ))}

              <div
                className="absolute pointer-events-none"
                style={{
                  left: `${FLOOR5_YOU_ARE_HERE.x}px`,
                  top: `${FLOOR5_YOU_ARE_HERE.y}px`,
                  transformStyle: "preserve-3d",
                  transform: `translate(-50%, -50%) translateZ(34px) rotateZ(${-rotZ}deg) rotateX(${-rotX}deg)`,
                }}
              >
                <span className="inline-flex items-center bg-red-600 text-white text-[8.5px] font-bold px-1.5 py-0.5 rounded-full shadow ring-2 ring-red-200 whitespace-nowrap">
                  คุณอยู่ที่นี่
                </span>
              </div>

              <div
                className="absolute pointer-events-none"
                style={{
                  left: `${FLOOR5_NO_ELEVATOR_WARN.x}px`,
                  top: `${FLOOR5_NO_ELEVATOR_WARN.y}px`,
                  transformStyle: "preserve-3d",
                  transform: `translate(-50%, -50%) translateZ(44px) rotateZ(${-rotZ}deg) rotateX(${-rotX}deg)`,
                }}
              >
                <span className="inline-flex items-center bg-rose-700 text-white text-[8.5px] font-bold px-1.5 py-0.5 rounded shadow ring-1 ring-rose-200 whitespace-nowrap">
                  ⊘ ห้ามใช้ลิฟต์เมื่อไฟไหม้
                </span>
              </div>
            </>
          )}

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
