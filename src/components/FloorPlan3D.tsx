"use client";

import React, { useRef, useState } from "react";
import { Compass, Minus, Plus, RotateCcw } from "lucide-react";
import type { OasLocation, RepairTicket } from "@/types/repair";

export type PinSeverity = "critical" | "in_progress" | "procurement" | "normal";

interface FloorPlan3DProps {
  locations: OasLocation[];
  ticketsByRoom: Record<string, RepairTicket[]>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  getRoomSeverity: (tickets: RepairTicket[]) => PinSeverity;
}

interface RoomGeometry {
  x: number; // left px on 880x520 floor slab
  y: number; // top px on 880x520 floor slab
  w: number;
  h: number;
  wallHeight: number;
}

/**
 * ผังสถาปัตยกรรม 3 มิติ อาคารพิมล กลกิจ ชั้น 5 (980 x 540)
 * จัดวางตามแปลนจริงทุกห้อง (ฝั่งซ้ายวงแหวนรอบลานกลาง, สะพานเชื่อมกลาง, ฝั่งขวาสำนักงานผู้บริหาร)
 */
const ROOM_LAYOUT_3D: Record<string, RoomGeometry> = {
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

export function FloorPlan3D({
  locations,
  ticketsByRoom,
  selectedId,
  onSelect,
  getRoomSeverity,
}: FloorPlan3DProps) {
  // Camera orbit state (degrees + scale)
  const [rotX, setRotX] = useState(56);
  const [rotZ, setRotZ] = useState(-28);
  const [zoom, setZoom] = useState(0.66);
  const draggingRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origRotX: number;
    origRotZ: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    origRotX: 56,
    origRotZ: -28,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // ไม่เริ่มลากถ้าคลิกที่ปุ่มห้องหรือปุ่มควบคุม
    if ((e.target as HTMLElement).closest("button")) return;
    draggingRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origRotX: rotX,
      origRotZ: rotZ,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current.active) return;
    const dx = e.clientX - draggingRef.current.startX;
    const dy = e.clientY - draggingRef.current.startY;
    const nextZ = draggingRef.current.origRotZ - dx * 0.35;
    const nextX = Math.max(
      18,
      Math.min(72, draggingRef.current.origRotX - dy * 0.25)
    );
    setRotZ(nextZ);
    setRotX(nextX);
  };

  const handlePointerUp = () => {
    draggingRef.current.active = false;
  };

  const resetCamera = () => {
    setRotX(56);
    setRotZ(-28);
    setZoom(0.66);
  };

  return (
    <div className="relative w-full h-[430px] sm:h-[500px] rounded-xl overflow-hidden border border-surface-200 bg-gradient-to-b from-[#ECEAE4] via-[#F4F2ED] to-[#E6E2DA] select-none">
      {/* Camera Controls Overlay */}
      <div className="absolute top-3 left-3 z-30 flex items-center gap-1.5 bg-white/90 backdrop-blur border border-surface-200 rounded-lg px-2.5 py-1.5 text-[11px] text-stone-600 shadow-sm pointer-events-none">
        <Compass className="w-3.5 h-3.5 text-kku-600" />
        <span>ลากเมาส์/นิ้วเพื่อหมุนมุมกล้อง 3D • คลิกห้องเพื่อดูงาน</span>
      </div>

      <div className="absolute top-3 right-3 z-30 flex items-center gap-1 bg-white/90 backdrop-blur border border-surface-200 rounded-lg p-1 shadow-sm">
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(1.15, +(z + 0.1).toFixed(2)))}
          className="p-1.5 rounded hover:bg-surface-100 text-stone-700"
          title="ซูมเข้า"
          aria-label="ซูมเข้า"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(0.45, +(z - 0.1).toFixed(2)))}
          className="p-1.5 rounded hover:bg-surface-100 text-stone-700"
          title="ซูมออก"
          aria-label="ซูมออก"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={resetCamera}
          className="p-1.5 rounded hover:bg-surface-100 text-stone-700"
          title="รีเซ็ตมุมกล้อง"
          aria-label="รีเซ็ตมุมกล้อง"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Camera Preset Pills */}
      <div className="absolute bottom-3 left-3 z-30 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setRotX(56);
            setRotZ(-28);
          }}
          className="rounded-lg bg-white/90 hover:bg-white border border-surface-200 px-2.5 py-1 text-[11px] font-medium text-stone-700 shadow-sm"
        >
          Isometric ซ้าย
        </button>
        <button
          type="button"
          onClick={() => {
            setRotX(56);
            setRotZ(28);
          }}
          className="rounded-lg bg-white/90 hover:bg-white border border-surface-200 px-2.5 py-1 text-[11px] font-medium text-stone-700 shadow-sm"
        >
          Isometric ขวา
        </button>
        <button
          type="button"
          onClick={() => {
            setRotX(22);
            setRotZ(0);
          }}
          className="rounded-lg bg-white/90 hover:bg-white border border-surface-200 px-2.5 py-1 text-[11px] font-medium text-stone-700 shadow-sm"
        >
          มุมสูง
        </button>
      </div>

      {/* 3D Viewport */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="w-full h-full flex items-center justify-center cursor-grab active:cursor-grabbing"
        style={{ perspective: "1300px" }}
      >
        {/* Floor 5 Base Slab */}
        <div
          className="relative transition-transform duration-150 ease-out"
          style={{
            width: "980px",
            height: "540px",
            transformStyle: "preserve-3d",
            transform: `scale(${zoom}) rotateX(${rotX}deg) rotateZ(${rotZ}deg)`,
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
              x: Math.min(740, Math.max(26, Math.round((loc.mapCoords?.x ?? 45) * 7.6))),
              y: Math.min(430, Math.max(26, Math.round((loc.mapCoords?.y ?? 45) * 4.2) + (idx % 3) * 14)),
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
                onClick={() => onSelect(loc.id)}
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
                      ? "0 0 24px rgba(167, 59, 36, 0.45)"
                      : palette.glow,
                  }}
                />

                {/* South (Front) Wall */}
                <div
                  className="absolute left-0 right-0 bottom-0 pointer-events-none transition-all"
                  style={{
                    height: `${wallH}px`,
                    backgroundColor: isSelected
                      ? "rgba(167, 59, 36, 0.85)"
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
                      ? "rgba(139, 47, 27, 0.78)"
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
                      ? "rgba(139, 47, 27, 0.82)"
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
                      ? "rgba(167, 59, 36, 0.78)"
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
                          ? "rgba(253, 244, 242, 0.85)"
                          : "rgba(255, 255, 255, 0.65)"
                        : palette.floor,
                    border: isSelected
                      ? "2px solid #A73B24"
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
        </div>
      </div>
    </div>
  );
}
