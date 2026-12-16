"use client";

import React, { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { Printer, QrCode, Wrench } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { ZONE_LABELS } from "@/lib/constants";
import { fetchLocations } from "@/lib/repository";
import type { OasLocation } from "@/types/repair";

export default function QrCodesPage() {
  const [locations, setLocations] = useState<OasLocation[]>([]);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [zoneFilter, setZoneFilter] = useState("all");
  const [baseUrl, setBaseUrl] = useState("http://localhost:3001");
  const [qrMode, setQrMode] = useState<"web" | "liff">(() =>
    process.env.NEXT_PUBLIC_LINE_LIFF_ID ? "liff" : "web"
  );
  const [liffId, setLiffId] = useState(
    process.env.NEXT_PUBLIC_LINE_LIFF_ID || ""
  );

  useEffect(() => {
    if (typeof window !== "undefined") {
      setBaseUrl(window.location.origin);
    }
    fetchLocations().then((locs) => setLocations(locs));
  }, []);

  useEffect(() => {
    let active = true;
    const cleanBase = baseUrl.replace(/\/$/, "");
    const cleanLiffId = liffId.trim();
    Promise.all(
      locations.map(async (loc) => {
        const target =
          qrMode === "liff" && cleanLiffId
            ? `https://liff.line.me/${encodeURIComponent(
                cleanLiffId
              )}?room=${encodeURIComponent(loc.roomCode)}`
            : `${cleanBase}/report?room=${encodeURIComponent(loc.roomCode)}`;
        const dataUrl = await QRCode.toDataURL(target, {
          width: 240,
          margin: 1,
          color: { dark: "#1C1917", light: "#FFFFFF" },
        });
        return [loc.id, dataUrl] as const;
      })
    ).then((entries) => {
      if (!active) return;
      setQrMap(Object.fromEntries(entries));
    });
    return () => {
      active = false;
    };
  }, [locations, baseUrl, qrMode, liffId]);

  const filtered = useMemo(() => {
    if (zoneFilter === "all") return locations;
    return locations.filter((l) => l.zone === zoneFilter);
  }, [locations, zoneFilter]);

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Controls (hidden when printing) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-stone-900 flex items-center gap-2">
              <QrCode className="w-6 h-6 text-kku-600" />
              สร้างและพิมพ์ป้าย QR Code แจ้งซ่อมประจำห้อง ({locations.length} จุด)
            </h1>
            <p className="text-sm text-stone-600 mt-0.5">
              สแกนแล้วเข้าหน้าแจ้งซ่อมพร้อมเลือกห้องและระดับความเร่งด่วนให้อัตโนมัติ (/report?room=รหัสห้อง)
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-kku-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-kku-700 shadow-sm self-start sm:self-auto"
          >
            <Printer className="w-4 h-4" />
            พิมพ์ป้าย QR ติดหน้าห้อง (A4)
          </button>
        </div>

        <div className="bg-white rounded-xl border border-surface-200 p-4 flex flex-col gap-3 print:hidden">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-stone-700 shrink-0">
                โหมด QR:
              </span>
              <div className="inline-flex rounded-lg border border-surface-200 p-0.5 bg-surface-50">
                <button
                  type="button"
                  onClick={() => setQrMode("web")}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                    qrMode === "web"
                      ? "bg-white text-stone-900 shadow-sm"
                      : "text-stone-500 hover:text-stone-800"
                  }`}
                >
                  เปิดหน้าเว็บ
                </button>
                <button
                  type="button"
                  onClick={() => setQrMode("liff")}
                  className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                    qrMode === "liff"
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "text-stone-500 hover:text-stone-800"
                  }`}
                >
                  เปิดใน LINE (LIFF)
                </button>
              </div>
            </div>

            <select
              aria-label="กรองตามโซน"
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              className="rounded-lg border border-surface-200 bg-white px-3 py-1.5 text-xs text-stone-700"
            >
              <option value="all">ทุกโซน ({locations.length} จุด)</option>
              <option value="meeting_room">ห้องประชุม / อบรม</option>
              <option value="executive">สำนักงานผู้บริหาร</option>
              <option value="office">ห้องปฏิบัติงาน</option>
              <option value="storage">คลังพัสดุ</option>
              <option value="common">พื้นที่ส่วนกลาง / ห้องน้ำ</option>
            </select>
          </div>

          {qrMode === "liff" ? (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <label
                htmlFor="qr-liff-id"
                className="text-xs font-semibold text-emerald-800 shrink-0"
              >
                LINE LIFF ID:
              </label>
              <input
                id="qr-liff-id"
                type="text"
                value={liffId}
                onChange={(e) => setLiffId(e.target.value)}
                placeholder="เช่น 2006xxxxxx-xxxxxxxx (หรือตั้งค่า NEXT_PUBLIC_LINE_LIFF_ID)"
                className="flex-1 rounded-lg border border-emerald-200 bg-emerald-50/40 px-3 py-1.5 text-xs font-mono"
              />
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <label
                htmlFor="qr-base-url"
                className="text-xs font-semibold text-stone-700 shrink-0"
              >
                URL ระบบสำหรับฝังใน QR:
              </label>
              <input
                id="qr-base-url"
                type="url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://repair.oas.kku.ac.th"
                className="flex-1 rounded-lg border border-surface-200 px-3 py-1.5 text-xs font-mono"
              />
            </div>
          )}
        </div>

        {/* Printable QR Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 print:grid-cols-2 print:gap-4">
          {filtered.map((loc) => (
            <div
              key={loc.id}
              className="bg-white rounded-2xl border-2 border-stone-200 p-5 flex flex-col items-center text-center shadow-sm break-inside-avoid print:shadow-none print:border-stone-800"
            >
              <div className="w-full flex items-center justify-between pb-2.5 mb-3 border-b border-surface-200">
                <div className="flex items-center gap-1.5">
                  <span className="w-6 h-6 rounded-md bg-kku-600 text-white flex items-center justify-center">
                    <Wrench className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-xs font-bold text-stone-900">
                    OAS KKU REPAIR
                  </span>
                </div>
                <span className="font-mono text-xs font-bold text-kku-700 bg-kku-50 border border-kku-200 px-2 py-0.5 rounded">
                  ห้อง {loc.roomCode}
                </span>
              </div>

              {qrMap[loc.id] ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={qrMap[loc.id]}
                  alt={`QR Code ห้อง ${loc.roomCode}`}
                  width={160}
                  height={160}
                  className="w-40 h-40 object-contain"
                />
              ) : (
                <div className="w-40 h-40 bg-surface-100 rounded-lg animate-pulse" />
              )}

              <h2 className="font-bold text-stone-900 text-sm mt-3 leading-snug">
                {loc.name}
              </h2>
              <p className="text-[11px] text-stone-500 mt-0.5">
                {loc.building} ชั้น {loc.floor} • {ZONE_LABELS[loc.zone]}
              </p>

              <div className="mt-3 pt-2.5 border-t border-dashed border-surface-200 w-full">
                <p className="text-xs font-semibold text-kku-700">
                  สแกน QR เพื่อแจ้งซ่อมห้องนี้ทันที
                </p>
                <p className="text-[10px] text-stone-400 font-mono mt-0.5 truncate">
                  /report?room={loc.roomCode}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
