"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import QRCode from "qrcode";
import {
  ArrowLeft,
  Cpu,
  History,
  MapPin,
  Printer,
  Wrench,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { TicketCard } from "@/components/TicketCard";
import { useAuth } from "@/context/AuthContext";
import { isStockManagerUser, isTechnicianUser } from "@/lib/constants";
import { fetchLocations, fetchTickets } from "@/lib/repository";
import { fetchProcurements } from "@/lib/phase2-repository";
import {
  ASSET_STATUS_META,
  ASSET_TYPE_META,
  fetchAssetById,
  updateAssetLocation,
  updateAssetStatus,
} from "@/lib/assets-repository";
import type {
  AssetItem,
  AssetStatus,
  OasLocation,
  ProcurementRequest,
  RepairTicket,
} from "@/types/repair";

export default function AssetDetailPage() {
  const params = useParams<{ id: string }>();
  const { user } = useAuth();
  const [asset, setAsset] = useState<AssetItem | null>(null);
  const [locations, setLocations] = useState<OasLocation[]>([]);
  const [tickets, setTickets] = useState<RepairTicket[]>([]);
  const [procurements, setProcurements] = useState<ProcurementRequest[]>([]);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);

  const canManage = isTechnicianUser(user) || isStockManagerUser(user);

  useEffect(() => {
    if (!params?.id) return;
    Promise.all([
      fetchAssetById(params.id),
      fetchTickets(),
      fetchProcurements(),
      fetchLocations(),
    ])
      .then(([ast, tks, prs, locs]) => {
        setAsset(ast);
        setTickets(tks);
        setProcurements(prs);
        setLocations(locs);
      })
      .finally(() => setLoading(false));
  }, [params?.id]);

  useEffect(() => {
    if (!asset || typeof window === "undefined") return;
    const target = `${window.location.origin}/report?room=${encodeURIComponent(
      asset.locationId
    )}&asset=${encodeURIComponent(asset.id)}`;
    QRCode.toDataURL(target, {
      width: 220,
      margin: 1,
      color: { dark: "#1C1917", light: "#FFFFFF" },
    }).then((url) => setQrUrl(url));
  }, [asset]);

  const machineTickets = useMemo(() => {
    if (!asset) return [];
    return tickets.filter(
      (t) =>
        t.asset?.id === asset.id ||
        t.asset?.assetCode?.toLowerCase() === asset.assetCode.toLowerCase()
    );
  }, [asset, tickets]);

  const costSummary = useMemo(() => {
    const partsCost = machineTickets.reduce(
      (sum, t) =>
        sum + t.usedParts.reduce((s, p) => s + p.qty * p.unitPrice, 0),
      0
    );
    const ticketIds = new Set(machineTickets.map((t) => t.id));
    const prCost = procurements
      .filter((p) => ticketIds.has(p.ticketId) && p.status !== "rejected")
      .reduce((sum, p) => sum + p.totalAmount, 0);
    return {
      partsCost,
      prCost,
      totalCost: partsCost + prCost,
    };
  }, [machineTickets, procurements]);

  const handleStatusChange = async (nextStatus: AssetStatus) => {
    if (!asset) return;
    setUpdating(true);
    try {
      const updated = await updateAssetStatus(asset, nextStatus);
      setAsset(updated);
    } finally {
      setUpdating(false);
    }
  };

  const handleRoomChange = async (nextLocId: string) => {
    if (!asset || nextLocId === asset.locationId) return;
    const loc = locations.find((l) => l.id === nextLocId);
    if (!loc) return;
    setUpdating(true);
    try {
      const updated = await updateAssetLocation(asset, loc);
      setAsset(updated);
    } finally {
      setUpdating(false);
    }
  };

  if (loading) {
    return (
      <AppShell>
        <div className="bg-white rounded-xl border border-surface-200 p-10 text-center text-sm text-stone-500">
          กำลังโหลดข้อมูลครุภัณฑ์...
        </div>
      </AppShell>
    );
  }

  if (!asset) {
    return (
      <AppShell>
        <div className="bg-white rounded-xl border border-surface-200 p-10 text-center space-y-3">
          <p className="text-stone-700 font-medium">ไม่พบข้อมูลครุภัณฑ์นี้</p>
          <Link
            href="/assets"
            className="inline-flex items-center gap-1 text-sm font-semibold text-kku-600"
          >
            <ArrowLeft className="w-4 h-4" />
            กลับหน้าทะเบียนครุภัณฑ์
          </Link>
        </div>
      </AppShell>
    );
  }

  const typeMeta = ASSET_TYPE_META[asset.assetType];
  const statusMeta = ASSET_STATUS_META[asset.status];

  return (
    <AppShell>
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <Link
            href="/assets"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-900"
          >
            <ArrowLeft className="w-4 h-4" />
            กลับทะเบียนครุภัณฑ์
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-surface-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-surface-100"
            >
              <Printer className="w-4 h-4" />
              พิมพ์ป้าย QR ติดเครื่อง
            </button>
            <Link
              href={`/report?room=${asset.locationId}&asset=${asset.id}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-kku-600 text-white px-4 py-2 text-xs font-semibold hover:bg-kku-700 shadow-sm"
            >
              <Wrench className="w-4 h-4" />
              แจ้งซ่อมเครื่องนี้
            </Link>
          </div>
        </div>

        {/* Main Info + QR Sticker */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-surface-200 p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-sm font-bold text-kku-700 bg-kku-50 border border-kku-200 px-3 py-0.5 rounded-lg">
                {asset.assetCode}
              </span>
              <span
                className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${statusMeta.badgeClass}`}
              >
                {statusMeta.label}
              </span>
              <span
                className={`text-xs font-medium px-2.5 py-0.5 rounded-full border ${typeMeta.badgeClass}`}
              >
                {typeMeta.label}
              </span>
            </div>

            <div>
              <h1 className="text-xl font-bold text-stone-900 flex items-center gap-2">
                <Cpu className="w-5 h-5 text-kku-600 shrink-0" />
                {asset.name}
              </h1>
              <p className="text-sm text-stone-600 mt-1">{asset.brandModel}</p>
            </div>

            <dl className="grid grid-cols-2 gap-3 pt-3 border-t border-surface-100 text-xs">
              <div>
                <dt className="text-stone-500">สถานที่ติดตั้ง</dt>
                <dd className="font-semibold text-stone-900 mt-0.5 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-kku-600" />
                  {asset.roomLabel}
                </dd>
              </div>
              <div>
                <dt className="text-stone-500">Serial Number</dt>
                <dd className="font-mono font-semibold text-stone-900 mt-0.5">
                  {asset.serialNo || "-"}
                </dd>
              </div>
              <div>
                <dt className="text-stone-500">ปี พ.ศ. ที่จัดซื้อ</dt>
                <dd className="font-semibold text-stone-900 mt-0.5">
                  {asset.purchaseYear || "-"}
                </dd>
              </div>
              <div>
                <dt className="text-stone-500">วันหมดประกัน</dt>
                <dd className="font-semibold text-stone-900 mt-0.5">
                  {asset.warrantyUntil || "-"}
                </dd>
              </div>
            </dl>

            {asset.notes && (
              <p className="text-xs text-stone-600 bg-surface-50 rounded-xl p-3 border border-surface-200">
                <strong>หมายเหตุ:</strong> {asset.notes}
              </p>
            )}

            {/* Status & Room Reassignment for Technicians / Stock Managers */}
            {canManage && (
              <div className="pt-3 border-t border-surface-100 space-y-3 print:hidden">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-stone-600">
                    ปรับสถานะเครื่อง:
                  </span>
                  {(["active", "under_repair", "decommissioned"] as const).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={updating || asset.status === st}
                        onClick={() => handleStatusChange(st)}
                        className={`rounded-lg px-2.5 py-1 text-xs font-semibold border transition-colors ${
                          asset.status === st
                            ? "bg-stone-900 text-white border-stone-900"
                            : "bg-white text-stone-700 border-surface-200 hover:bg-surface-100"
                        }`}
                      >
                        {ASSET_STATUS_META[st].label}
                      </button>
                    )
                  )}
                </div>

                {locations.length > 0 && (
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <label
                      htmlFor="move-room-select"
                      className="text-xs font-semibold text-stone-600 shrink-0"
                    >
                      ย้ายห้องที่ผูกครุภัณฑ์:
                    </label>
                    <select
                      id="move-room-select"
                      disabled={updating}
                      value={asset.locationId}
                      onChange={(e) => handleRoomChange(e.target.value)}
                      className="flex-1 rounded-xl border border-surface-200 bg-white px-3 py-1.5 text-xs text-stone-900"
                    >
                      {locations.map((l) => (
                        <option key={l.id} value={l.id}>
                          ห้อง {l.roomCode} — {l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Asset QR Sticker Card */}
          <div className="bg-white rounded-2xl border-2 border-stone-200 p-5 flex flex-col items-center justify-center text-center shadow-sm">
            <p className="text-xs font-bold text-kku-700 uppercase tracking-wide">
              OAS KKU ASSET QR
            </p>
            <p className="font-mono text-xs font-bold text-stone-900 mt-0.5 mb-2">
              {asset.assetCode}
            </p>
            {qrUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={qrUrl}
                alt={`QR ครุภัณฑ์ ${asset.assetCode}`}
                className="w-36 h-36 object-contain"
              />
            ) : (
              <div className="w-36 h-36 bg-surface-100 rounded-lg animate-pulse" />
            )}
            <p className="text-xs font-semibold text-stone-800 mt-2 line-clamp-2">
              {asset.name}
            </p>
            <p className="text-[11px] text-stone-500 mt-0.5">
              สแกนเพื่อแจ้งซ่อมเครื่องนี้ทันที
            </p>
          </div>
        </div>

        {/* Per-Machine Lifetime Repair Cost KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 print:hidden">
          <div className="bg-white rounded-xl border border-surface-200 p-4">
            <p className="text-xs text-stone-500 font-medium">
              ประวัติการแจ้งซ่อม
            </p>
            <p className="text-2xl font-bold text-stone-900 mt-1">
              {machineTickets.length} ครั้ง
            </p>
          </div>
          <div className="bg-white rounded-xl border border-surface-200 p-4">
            <p className="text-xs text-stone-500 font-medium">
              ค่าอะไหล่คลัง 015 สะสม
            </p>
            <p className="text-2xl font-bold text-stone-900 mt-1">
              ฿{costSummary.partsCost.toLocaleString()}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-surface-200 p-4">
            <p className="text-xs text-purple-700 font-medium">
              ยอดจัดซื้อ/จ้างซ่อม (PR)
            </p>
            <p className="text-2xl font-bold text-purple-700 mt-1">
              ฿{costSummary.prCost.toLocaleString()}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-surface-200 p-4">
            <p className="text-xs text-kku-700 font-medium">
              ค่าซ่อมสะสมรวมทั้งหมด
            </p>
            <p className="text-2xl font-bold text-kku-700 mt-1">
              ฿{costSummary.totalCost.toLocaleString()}
            </p>
          </div>
        </div>

        {/* Machine Repair History */}
        <div className="space-y-3 print:hidden">
          <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
            <History className="w-5 h-5 text-kku-600" />
            ประวัติการแจ้งซ่อมทั้งหมดของครุภัณฑ์นี้ ({machineTickets.length})
          </h2>
          {machineTickets.length === 0 ? (
            <div className="bg-white rounded-2xl border border-surface-200 p-8 text-center text-sm text-stone-500">
              ยังไม่มีประวัติการแจ้งซ่อมสำหรับเครื่องนี้
            </div>
          ) : (
            <div className="space-y-3">
              {machineTickets.map((t) => (
                <TicketCard key={t.id} ticket={t} />
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
