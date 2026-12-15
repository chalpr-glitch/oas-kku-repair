"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ChevronRight,
  Cpu,
  Download,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wrench,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  AlertDialog,
  Drawer,
  EmptyStateCard,
  FloatingToast,
} from "@/components/AstryxPrimitives";
import { useAuth } from "@/context/AuthContext";
import {
  isAdminUser,
  isStockManagerUser,
  isTechnicianUser,
} from "@/lib/constants";
import { fetchLocations, fetchTickets } from "@/lib/repository";
import {
  ASSET_STATUS_META,
  ASSET_TYPE_META,
  createAssetItem,
  deleteAssetItem,
  exportAssetsCsv,
  fetchAssets,
  isSafetyAssetType,
  updateAssetItem,
} from "@/lib/assets-repository";
import type {
  AssetItem,
  AssetStatus,
  AssetType,
  OasLocation,
  RepairTicket,
} from "@/types/repair";

function AssetsRegistryContent() {
  const searchParams = useSearchParams();
  const initialRoomParam = searchParams.get("room") ?? "all";
  const { user } = useAuth();
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [tickets, setTickets] = useState<RepairTicket[]>([]);
  const [locations, setLocations] = useState<OasLocation[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [roomFilter, setRoomFilter] = useState<string>(initialRoomParam);
  const [showAdd, setShowAdd] = useState(false);
  const [editingAsset, setEditingAsset] = useState<AssetItem | null>(null);
  const [confirmDeleteAsset, setConfirmDeleteAsset] =
    useState<AssetItem | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Add / Edit asset form states
  const [assetCode, setAssetCode] = useState("");
  const [name, setName] = useState("");
  const [assetType, setAssetType] = useState<AssetType>("ac");
  const [brandModel, setBrandModel] = useState("");
  const [serialNo, setSerialNo] = useState("");
  const [locationId, setLocationId] = useState("019");
  const [purchaseYear, setPurchaseYear] = useState("2568");
  const [warrantyUntil, setWarrantyUntil] = useState("");
  const [assetStatus, setAssetStatus] = useState<AssetStatus>("active");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const canManage = isTechnicianUser(user) || isStockManagerUser(user);
  const isAdmin = isAdminUser(user);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const resetForm = () => {
    setEditingAsset(null);
    setAssetCode("");
    setName("");
    setAssetType("ac");
    setBrandModel("");
    setSerialNo("");
    setLocationId("019");
    setPurchaseYear("2568");
    setWarrantyUntil("");
    setAssetStatus("active");
    setNotes("");
    setShowAdd(false);
  };

  const startEditAsset = (asset: AssetItem) => {
    setEditingAsset(asset);
    setAssetCode(asset.assetCode);
    setName(asset.name);
    setAssetType(asset.assetType);
    setBrandModel(asset.brandModel);
    setSerialNo(asset.serialNo);
    setLocationId(asset.locationId);
    setPurchaseYear(asset.purchaseYear);
    setWarrantyUntil(asset.warrantyUntil);
    setAssetStatus(asset.status);
    setNotes(asset.notes);
    setShowAdd(true);
  };

  const loadAll = () => {
    setLoading(true);
    Promise.all([fetchAssets(), fetchTickets(), fetchLocations()])
      .then(([ast, tks, locs]) => {
        setAssets(ast);
        setTickets(tks);
        setLocations(locs);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    setRoomFilter(initialRoomParam);
  }, [initialRoomParam]);

  const assetCountByRoom = useMemo(() => {
    const map: Record<string, number> = {};
    for (const a of assets) {
      map[a.locationId] = (map[a.locationId] || 0) + 1;
    }
    return map;
  }, [assets]);

  const typeCounts = useMemo(() => {
    const map: Record<string, number> = { all: assets.length };
    for (const a of assets) {
      map[a.assetType] = (map[a.assetType] || 0) + 1;
    }
    return map;
  }, [assets]);

  const repairCountByAsset = useMemo(() => {
    const map: Record<string, number> = {};
    for (const t of tickets) {
      if (t.asset?.id) {
        map[t.asset.id] = (map[t.asset.id] || 0) + 1;
      }
    }
    return map;
  }, [tickets]);

  const locationById = useMemo(() => {
    const map: Record<string, OasLocation> = {};
    for (const l of locations) {
      map[l.id] = l;
    }
    return map;
  }, [locations]);

  const getLiveRoomLabel = (asset: AssetItem) => {
    const loc = locationById[asset.locationId];
    return loc ? `ห้อง ${loc.roomCode} — ${loc.name}` : asset.roomLabel;
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assets.filter((a) => {
      if (typeFilter !== "all" && a.assetType !== typeFilter) return false;
      if (roomFilter !== "all" && a.locationId !== roomFilter) return false;
      if (!q) return true;
      const liveLoc = locationById[a.locationId];
      const liveRoomText = liveLoc
        ? `ห้อง ${liveLoc.roomCode} — ${liveLoc.name}`.toLowerCase()
        : a.roomLabel.toLowerCase();
      return (
        a.assetCode.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.brandModel.toLowerCase().includes(q) ||
        liveRoomText.includes(q) ||
        a.serialNo.toLowerCase().includes(q)
      );
    });
  }, [assets, search, typeFilter, roomFilter, locationById]);

  const stats = useMemo(() => {
    return {
      total: assets.length,
      ac: assets.filter((a) => a.assetType === "ac").length,
      safety: assets.filter((a) => isSafetyAssetType(a.assetType)).length,
      underRepair: assets.filter((a) => a.status === "under_repair").length,
    };
  }, [assets]);

  const handleCreateOrUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    const loc = locations.find((l) => l.id === locationId);
    if (!loc || !assetCode.trim() || !name.trim()) return;
    setSaving(true);
    try {
      if (editingAsset) {
        const updated = await updateAssetItem(editingAsset, {
          assetCode,
          name,
          assetType,
          brandModel,
          serialNo,
          location: loc,
          purchaseYear,
          warrantyUntil,
          status: assetStatus,
          notes,
        });
        setAssets((prev) =>
          prev.map((a) => (a.id === updated.id ? updated : a))
        );
        resetForm();
        showToast(`บันทึกการแก้ไขครุภัณฑ์ ${updated.assetCode} เรียบร้อย`);
      } else {
        await createAssetItem({
          assetCode,
          name,
          assetType,
          brandModel,
          serialNo,
          location: loc,
          purchaseYear,
          warrantyUntil,
          notes,
        });
        resetForm();
        loadAll();
        showToast("เพิ่มทะเบียนครุภัณฑ์ใหม่เรียบร้อย");
      }
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDeleteAsset = async () => {
    if (!confirmDeleteAsset) return;
    const target = confirmDeleteAsset;
    setSaving(true);
    try {
      await deleteAssetItem(target.id);
      setAssets((prev) => prev.filter((a) => a.id !== target.id));
      if (editingAsset?.id === target.id) {
        resetForm();
      }
      setConfirmDeleteAsset(null);
      showToast(`ลบครุภัณฑ์ ${target.assetCode} เรียบร้อย`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-stone-900 flex items-center gap-2">
              <Cpu className="w-6 h-6 text-kku-600" />
              ทะเบียนครุภัณฑ์ &amp; ประวัติซ่อมรายเครื่อง
            </h1>
            <p className="text-sm text-stone-600 mt-0.5">
              บันทึกหมายเลขครุภัณฑ์ มข. (แอร์, ปริ้นเตอร์, คอมพิวเตอร์, โสตฯ) พร้อมประวัติการซ่อมและค่าซ่อมสะสมรายเครื่อง
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportAssetsCsv(assets)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-surface-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-surface-100"
            >
              <Download className="w-4 h-4" />
              Export CSV
            </button>
            {canManage && (
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setShowAdd(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-kku-600 px-4 py-2 text-xs font-semibold text-white hover:bg-kku-700 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                เพิ่มครุภัณฑ์ใหม่
              </button>
            )}
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white rounded-xl border border-surface-200 p-4">
            <p className="text-xs text-stone-500 font-medium">ครุภัณฑ์ทั้งหมด</p>
            <p className="text-2xl font-bold text-stone-900 mt-1">
              {stats.total}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-surface-200 p-4">
            <p className="text-xs text-cyan-700 font-medium">เครื่องปรับอากาศ</p>
            <p className="text-2xl font-bold text-cyan-700 mt-1">{stats.ac}</p>
          </div>
          <div className="bg-white rounded-xl border border-surface-200 p-4">
            <p className="text-xs text-indigo-700 font-medium">
              CCTV / ความปลอดภัยอัคคีภัย
            </p>
            <p className="text-2xl font-bold text-indigo-700 mt-1">
              {stats.safety}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-surface-200 p-4">
            <p className="text-xs text-amber-700 font-medium">
              กำลังส่งซ่อม / ชำรุด
            </p>
            <p className="text-2xl font-bold text-amber-600 mt-1">
              {stats.underRepair}
            </p>
          </div>
        </div>

        {/* Slide-Over Drawer: Add / Edit Asset */}
        <Drawer
          isOpen={showAdd && canManage}
          onClose={resetForm}
          title={
            editingAsset
              ? "แก้ไขข้อมูลครุภัณฑ์"
              : "ลงทะเบียนครุภัณฑ์ใหม่"
          }
          subtitle={
            editingAsset
              ? editingAsset.assetCode
              : "บันทึกหมายเลขครุภัณฑ์และผูกห้องติดตั้ง"
          }
        >
          <form onSubmit={handleCreateOrUpdate} className="space-y-4">
            {editingAsset && isAdmin && (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setConfirmDeleteAsset(editingAsset)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  ลบครุภัณฑ์นี้
                </button>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  หมายเลขครุภัณฑ์ มข. *
                </label>
                <input
                  type="text"
                  required
                  value={assetCode}
                  onChange={(e) => setAssetCode(e.target.value)}
                  placeholder="เช่น 7440-001-0021/68"
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  ชื่ออุปกรณ์ / ตำแหน่งติดตั้ง *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="เช่น เครื่องปรับอากาศแบบแขวน 36,000 BTU ตัวที่ 1"
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  ประเภทครุภัณฑ์
                </label>
                <select
                  value={assetType}
                  onChange={(e) => setAssetType(e.target.value as AssetType)}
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
                  value={brandModel}
                  onChange={(e) => setBrandModel(e.target.value)}
                  placeholder="เช่น Daikin Inverter / HP M428fdn"
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Serial Number
                </label>
                <input
                  type="text"
                  value={serialNo}
                  onChange={(e) => setSerialNo(e.target.value)}
                  placeholder="S/N ประจำเครื่อง"
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  ปี พ.ศ. ที่จัดซื้อ
                </label>
                <input
                  type="text"
                  value={purchaseYear}
                  onChange={(e) => setPurchaseYear(e.target.value)}
                  placeholder="2568"
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  ห้องที่ติดตั้ง
                </label>
                <select
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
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
                  วันหมดประกัน (ถ้ามี)
                </label>
                <input
                  type="text"
                  value={warrantyUntil}
                  onChange={(e) => setWarrantyUntil(e.target.value)}
                  placeholder="เช่น 2571-09-30"
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              {editingAsset && (
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    สถานะครุภัณฑ์
                  </label>
                  <select
                    value={assetStatus}
                    onChange={(e) =>
                      setAssetStatus(e.target.value as AssetStatus)
                    }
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
              )}
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  หมายเหตุ
                </label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="เช่น IP เครื่องพิมพ์, รหัสห้อง, รอบบำรุงรักษา..."
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-surface-100">
              <button
                type="button"
                onClick={resetForm}
                className="rounded-xl border border-surface-200 px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-surface-100"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-kku-600 px-5 py-2 text-xs font-semibold text-white hover:bg-kku-700 shadow-sm disabled:opacity-60"
              >
                {saving
                  ? "กำลังบันทึก..."
                  : editingAsset
                  ? "บันทึกการแก้ไข"
                  : "บันทึกทะเบียนครุภัณฑ์"}
              </button>
            </div>
          </form>
        </Drawer>

        {/* Filter & Search */}
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-surface-200 overflow-x-auto">
            {(
              [
                { id: "all", label: "ทั้งหมด" },
                { id: "ac", label: "แอร์" },
                { id: "cctv", label: "CCTV" },
                { id: "fire_extinguisher", label: "ถังดับเพลิง" },
                { id: "fire_hose", label: "สายดับเพลิง" },
                { id: "manual_call_point", label: "แจ้งเหตุ (M)" },
                { id: "alarm_bell", label: "กระดิ่ง (B)" },
                { id: "emergency_exit", label: "ป้าย EXIT" },
                { id: "computer", label: "คอมพิวเตอร์" },
                { id: "printer", label: "ปริ้นเตอร์" },
                { id: "av_equipment", label: "โสตฯ" },
              ] as const
            ).map((t) => {
              const count = typeCounts[t.id] || 0;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTypeFilter(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                    typeFilter === t.id
                      ? "bg-kku-600 text-white"
                      : "text-stone-600 hover:bg-surface-100"
                  }`}
                >
                  {t.label} ({count})
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
            <select
              aria-label="กรองตามห้อง"
              value={roomFilter}
              onChange={(e) => setRoomFilter(e.target.value)}
              className="rounded-xl border border-surface-200 bg-white px-3 py-2 text-xs text-stone-800 sm:max-w-[240px]"
            >
              <option value="all">ทุกห้อง ({assets.length} เครื่อง)</option>
              {locations.map((loc) => {
                const count = assetCountByRoom[loc.id] || 0;
                return (
                  <option key={loc.id} value={loc.id}>
                    ห้อง {loc.roomCode} — {loc.name} ({count})
                  </option>
                );
              })}
            </select>

            <div className="relative sm:w-64">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาเลขครุภัณฑ์, รุ่น, ห้อง…"
                aria-label="ค้นหาครุภัณฑ์"
                className="w-full rounded-xl border border-surface-200 bg-white pl-9 pr-3 py-2 text-xs"
              />
            </div>
          </div>
        </div>

        {/* Asset List */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="bg-white rounded-2xl border border-surface-200 p-4 space-y-3 animate-pulse"
              >
                <div className="flex justify-between">
                  <div className="h-5 w-32 bg-surface-200 rounded" />
                  <div className="h-5 w-20 bg-surface-100 rounded-full" />
                </div>
                <div className="h-4 w-3/4 bg-surface-200 rounded" />
                <div className="h-3.5 w-1/2 bg-surface-100 rounded" />
                <div className="h-8 w-full bg-surface-100 rounded-lg pt-2" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyStateCard
            icon={<Cpu className="w-6 h-6" />}
            title="ไม่พบครุภัณฑ์ที่ตรงกับเงื่อนไขการค้นหา"
            description="ลองเปลี่ยนคำค้นหา ประเภท หรือตัวกรองห้อง เพื่อดูรายการครุภัณฑ์ทั้งหมด"
            action={
              (search || typeFilter !== "all" || roomFilter !== "all") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setTypeFilter("all");
                    setRoomFilter("all");
                  }}
                  className="rounded-xl border border-surface-200 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-surface-100"
                >
                  ล้างตัวกรองทั้งหมด
                </button>
              )
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filtered.map((asset) => {
              const typeMeta = ASSET_TYPE_META[asset.assetType];
              const statusMeta = ASSET_STATUS_META[asset.status];
              const repairCount = repairCountByAsset[asset.id] || 0;

              return (
                <div
                  key={asset.id}
                  className="bg-white rounded-2xl border border-surface-200 p-4 hover:border-kku-300 hover:shadow-md hover:-translate-y-0.5 transition-[border-color,box-shadow,transform] flex flex-col justify-between gap-3 shadow-sm"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-mono text-xs font-bold text-kku-700 bg-kku-50 border border-kku-200 px-2 py-0.5 rounded">
                        {asset.assetCode}
                      </span>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>

                    <div>
                      <Link
                        href={`/assets/${asset.id}`}
                        className="font-bold text-stone-900 hover:text-kku-700 text-sm leading-snug"
                      >
                        {asset.name}
                      </Link>
                      <p className="text-xs text-stone-500 mt-0.5">
                        {asset.brandModel}
                        {asset.serialNo && ` • S/N: ${asset.serialNo}`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600">
                      <span className="inline-flex items-center gap-1 font-medium text-stone-800">
                        <MapPin className="w-3.5 h-3.5 text-kku-600" />
                        {getLiveRoomLabel(asset)}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 border text-[10px] font-medium ${typeMeta.badgeClass}`}
                      >
                        {typeMeta.label}
                      </span>
                      {(isSafetyAssetType(asset.assetType) ||
                        Boolean(asset.mapCoords)) && (
                        <Link
                          href={`/floor-plan?asset=${encodeURIComponent(
                            asset.id
                          )}`}
                          className="inline-flex items-center gap-1 rounded px-2 py-0.5 border border-kku-200 bg-kku-50 text-kku-700 text-[10px] font-semibold hover:bg-kku-100"
                        >
                          <MapPin className="w-3 h-3" />
                          ดูจุดบนผัง
                        </Link>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-surface-100 flex items-center justify-between gap-2">
                    <span className="text-xs text-stone-500">
                      ประวัติแจ้งซ่อม:{" "}
                      <strong className="text-stone-900">
                        {repairCount} ครั้ง
                      </strong>
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {canManage && (
                        <button
                          type="button"
                          onClick={() => startEditAsset(asset)}
                          className="inline-flex items-center gap-1 rounded-lg border border-surface-200 bg-white text-stone-700 px-2.5 py-1.5 text-xs font-semibold hover:bg-surface-100"
                        >
                          <Pencil className="w-3.5 h-3.5 text-kku-600" />
                          แก้ไข
                        </button>
                      )}
                      <Link
                        href={`/report?room=${asset.locationId}&asset=${asset.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-kku-50 border border-kku-200 text-kku-700 px-2.5 py-1.5 text-xs font-semibold hover:bg-kku-100"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        แจ้งซ่อม
                      </Link>
                      <Link
                        href={`/assets/${asset.id}`}
                        className="inline-flex items-center gap-0.5 rounded-lg border border-surface-200 px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-surface-100"
                      >
                        ประวัติเครื่อง
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <AlertDialog
        isOpen={Boolean(confirmDeleteAsset)}
        onClose={() => setConfirmDeleteAsset(null)}
        onConfirm={handleConfirmDeleteAsset}
        title={`ลบครุภัณฑ์ ${confirmDeleteAsset?.assetCode ?? ""}?`}
        description={`ต้องการลบ "${confirmDeleteAsset?.name ?? ""}" ออกจากทะเบียนครุภัณฑ์ถาวรใช่หรือไม่ การดำเนินการนี้ไม่สามารถย้อนกลับได้`}
        confirmLabel="ยืนยันการลบ"
        tone="danger"
        isBusy={saving}
      />

      <FloatingToast message={toast} />
    </AppShell>
  );
}

export default function AssetsRegistryPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="bg-white rounded-xl border border-surface-200 p-10 text-center text-sm text-stone-500">
            กำลังโหลดทะเบียนครุภัณฑ์...
          </div>
        </AppShell>
      }
    >
      <AssetsRegistryContent />
    </Suspense>
  );
}
