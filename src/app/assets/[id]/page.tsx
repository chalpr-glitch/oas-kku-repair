"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import QRCode from "qrcode";
import {
  ArrowLeft,
  Cpu,
  History,
  MapPin,
  Pencil,
  Printer,
  Save,
  Trash2,
  Wrench,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  AlertDialog,
  Breadcrumbs,
  Drawer,
  EmptyStateCard,
  FloatingToast,
} from "@/components/AstryxPrimitives";
import { TicketCard } from "@/components/TicketCard";
import { useAuth } from "@/context/AuthContext";
import {
  isAdminUser,
  isStockManagerUser,
  isTechnicianUser,
} from "@/lib/constants";
import { fetchLocations, fetchTickets } from "@/lib/repository";
import { fetchProcurements } from "@/lib/phase2-repository";
import {
  ASSET_STATUS_META,
  ASSET_TYPE_META,
  deleteAssetItem,
  fetchAssetById,
  updateAssetItem,
  updateAssetLocation,
  updateAssetStatus,
} from "@/lib/assets-repository";
import type {
  AssetItem,
  AssetStatus,
  AssetType,
  OasLocation,
  ProcurementRequest,
  RepairTicket,
} from "@/types/repair";

export default function AssetDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const [asset, setAsset] = useState<AssetItem | null>(null);
  const [locations, setLocations] = useState<OasLocation[]>([]);
  const [tickets, setTickets] = useState<RepairTicket[]>([]);
  const [procurements, setProcurements] = useState<ProcurementRequest[]>([]);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [editing, setEditing] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Edit form states
  const [editCode, setEditCode] = useState("");
  const [editName, setEditName] = useState("");
  const [editType, setEditType] = useState<AssetType>("ac");
  const [editBrand, setEditBrand] = useState("");
  const [editSerial, setEditSerial] = useState("");
  const [editLocationId, setEditLocationId] = useState("");
  const [editYear, setEditYear] = useState("");
  const [editWarranty, setEditWarranty] = useState("");
  const [editStatus, setEditStatus] = useState<AssetStatus>("active");
  const [editNotes, setEditNotes] = useState("");

  const canManage = isTechnicianUser(user) || isStockManagerUser(user);
  const isAdmin = isAdminUser(user);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const openEditForm = () => {
    if (!asset) return;
    setEditCode(asset.assetCode);
    setEditName(asset.name);
    setEditType(asset.assetType);
    setEditBrand(asset.brandModel);
    setEditSerial(asset.serialNo);
    setEditLocationId(asset.locationId);
    setEditYear(asset.purchaseYear);
    setEditWarranty(asset.warrantyUntil);
    setEditStatus(asset.status);
    setEditNotes(asset.notes);
    setEditing(true);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!asset) return;
    const loc = locations.find((l) => l.id === editLocationId);
    if (!loc || !editName.trim()) return;
    setUpdating(true);
    try {
      const updated = await updateAssetItem(asset, {
        assetCode: editCode,
        name: editName,
        assetType: editType,
        brandModel: editBrand,
        serialNo: editSerial,
        location: loc,
        purchaseYear: editYear,
        warrantyUntil: editWarranty,
        status: editStatus,
        notes: editNotes,
      });
      setAsset(updated);
      setEditing(false);
      showToast("บันทึกการแก้ไขข้อมูลครุภัณฑ์เรียบร้อย");
    } finally {
      setUpdating(false);
    }
  };

  const handleDelete = async () => {
    if (!asset) return;
    setUpdating(true);
    try {
      await deleteAssetItem(asset.id);
      setConfirmDeleteOpen(false);
      router.push("/assets");
    } finally {
      setUpdating(false);
    }
  };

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

  const liveLocation = useMemo(
    () =>
      asset ? locations.find((l) => l.id === asset.locationId) ?? null : null,
    [asset, locations]
  );
  const liveRoomLabel = liveLocation
    ? `ห้อง ${liveLocation.roomCode} — ${liveLocation.name}`
    : asset?.roomLabel ?? "-";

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
        <div className="max-w-4xl mx-auto space-y-5 animate-pulse">
          <div className="h-4 w-52 bg-surface-200 rounded" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 bg-white rounded-2xl border border-surface-200 p-5 space-y-4">
              <div className="h-6 w-48 bg-surface-200 rounded" />
              <div className="h-6 w-2/3 bg-surface-100 rounded" />
              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="h-12 bg-surface-100 rounded-xl" />
                <div className="h-12 bg-surface-100 rounded-xl" />
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-surface-200 p-5 h-60" />
          </div>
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
      <div className="max-w-4xl mx-auto space-y-5">
        <Breadcrumbs
          items={[
            { label: "หน้าหลัก", href: "/" },
            { label: "ทะเบียนครุภัณฑ์", href: "/assets" },
            ...(liveLocation
              ? [
                  {
                    label: `ห้อง ${liveLocation.roomCode}`,
                    href: `/assets?room=${encodeURIComponent(liveLocation.id)}`,
                  },
                ]
              : []),
            { label: asset.assetCode },
          ]}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <Link
            href="/assets"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-900"
          >
            <ArrowLeft className="w-4 h-4" />
            กลับทะเบียนครุภัณฑ์
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            {canManage && (
              <button
                type="button"
                onClick={openEditForm}
                className="inline-flex items-center gap-1.5 rounded-xl border border-kku-200 bg-kku-50 px-3.5 py-2 text-xs font-semibold text-kku-700 hover:bg-kku-100"
              >
                <Pencil className="w-4 h-4" />
                แก้ไขข้อมูลครุภัณฑ์
              </button>
            )}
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

        {/* Slide-Over Edit Drawer */}
        <Drawer
          isOpen={editing && canManage}
          onClose={() => setEditing(false)}
          title="แก้ไขข้อมูลครุภัณฑ์"
          subtitle={asset.assetCode}
        >
          <form onSubmit={handleSaveEdit} className="space-y-4">
            {isAdmin && (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  ลบครุภัณฑ์
                </button>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  หมายเลขครุภัณฑ์ *
                </label>
                <input
                  type="text"
                  required
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  ชื่ออุปกรณ์ *
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  ประเภทครุภัณฑ์
                </label>
                <select
                  value={editType}
                  onChange={(e) => setEditType(e.target.value as AssetType)}
                  className="w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm"
                >
                  {(Object.keys(ASSET_TYPE_META) as AssetType[]).map((t) => (
                    <option key={t} value={t}>
                      {ASSET_TYPE_META[t].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  ยี่ห้อ / รุ่น
                </label>
                <input
                  type="text"
                  value={editBrand}
                  onChange={(e) => setEditBrand(e.target.value)}
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Serial Number
                </label>
                <input
                  type="text"
                  value={editSerial}
                  onChange={(e) => setEditSerial(e.target.value)}
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  ปี พ.ศ. ที่จัดซื้อ
                </label>
                <input
                  type="text"
                  value={editYear}
                  onChange={(e) => setEditYear(e.target.value)}
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  ห้องที่ติดตั้ง
                </label>
                <select
                  value={editLocationId}
                  onChange={(e) => setEditLocationId(e.target.value)}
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
                  วันหมดประกัน
                </label>
                <input
                  type="text"
                  value={editWarranty}
                  onChange={(e) => setEditWarranty(e.target.value)}
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  สถานะเครื่อง
                </label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as AssetStatus)}
                  className="w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm"
                >
                  {(Object.keys(ASSET_STATUS_META) as AssetStatus[]).map(
                    (st) => (
                      <option key={st} value={st}>
                        {ASSET_STATUS_META[st].label}
                      </option>
                    )
                  )}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  หมายเหตุ
                </label>
                <textarea
                  rows={3}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-surface-100">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-xl border border-surface-200 px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-surface-100"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={updating}
                className="inline-flex items-center gap-1.5 rounded-xl bg-kku-600 px-5 py-2 text-xs font-semibold text-white hover:bg-kku-700 shadow-sm disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {updating ? "กำลังบันทึก..." : "บันทึกการแก้ไข"}
              </button>
            </div>
          </form>
        </Drawer>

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
                  {liveRoomLabel}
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
                width={144}
                height={144}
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
            <EmptyStateCard
              icon={<History className="w-6 h-6" />}
              title="ยังไม่มีประวัติการแจ้งซ่อมสำหรับเครื่องนี้"
              description="หากเครื่องปรับอากาศหรืออุปกรณ์นี้มีอาการผิดปกติ สามารถกดแจ้งซ่อมได้ทันที"
              action={
                <Link
                  href={`/report?room=${asset.locationId}&asset=${asset.id}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-kku-600 text-white px-4 py-2 text-xs font-semibold hover:bg-kku-700"
                >
                  <Wrench className="w-3.5 h-3.5" />
                  แจ้งซ่อมเครื่องนี้
                </Link>
              }
            />
          ) : (
            <div className="space-y-3">
              {machineTickets.map((t) => (
                <TicketCard key={t.id} ticket={t} />
              ))}
            </div>
          )}
        </div>
      </div>

      <AlertDialog
        isOpen={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={handleDelete}
        title={`ลบครุภัณฑ์ ${asset.assetCode}?`}
        description={`ต้องการลบ "${asset.name}" ออกจากทะเบียนครุภัณฑ์ถาวรใช่หรือไม่ การดำเนินการนี้ไม่สามารถย้อนกลับได้`}
        confirmLabel="ยืนยันการลบ"
        tone="danger"
        isBusy={updating}
      />

      <FloatingToast message={toast} />
    </AppShell>
  );
}
