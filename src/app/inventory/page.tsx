"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  History,
  Package,
  Plus,
  Printer,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import {
  CATEGORY_MAP,
  formatThaiDateTime,
  isStockManagerUser,
  REPAIR_CATEGORIES,
} from "@/lib/constants";
import {
  adjustInventoryStock,
  createInventoryItem,
  fetchInventory,
  fetchStockTransactions,
} from "@/lib/phase2-repository";
import type {
  InventoryItem,
  RepairCategory,
  StockTransaction,
} from "@/types/repair";

export default function InventoryPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [txs, setTxs] = useState<StockTransaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"stock" | "history">("stock");
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState<string>("all");

  // Add item form
  const [showAddForm, setShowAddForm] = useState(false);
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState<RepairCategory>("electrical");
  const [unit, setUnit] = useState("ชิ้น");
  const [qtyOnHand, setQtyOnHand] = useState("10");
  const [minStock, setMinStock] = useState("3");
  const [unitPrice, setUnitPrice] = useState("100");
  const [locationNote, setLocationNote] = useState("ห้อง 015 ห้องเก็บพัสดุ");
  const [saving, setSaving] = useState(false);

  // Stock IN / ADJUST modal state
  const [activeAdjustItem, setActiveAdjustItem] =
    useState<InventoryItem | null>(null);
  const [adjustType, setAdjustType] = useState<"IN" | "ADJUST">("IN");
  const [adjustQty, setAdjustQty] = useState("5");
  const [adjustNote, setAdjustNote] = useState("");

  const canManageStock = isStockManagerUser(user);

  const loadAll = () => {
    setLoading(true);
    Promise.all([fetchInventory(), fetchStockTransactions()])
      .then(([inv, txList]) => {
        setItems(inv);
        setTxs(txList);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAll();
  }, []);

  const lowStockItems = useMemo(
    () => items.filter((i) => i.qtyOnHand <= i.minStock),
    [items]
  );

  const totalValue = useMemo(
    () => items.reduce((sum, i) => sum + i.qtyOnHand * i.unitPrice, 0),
    [items]
  );

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (catFilter !== "all" && item.category !== catFilter) return false;
      if (!q) return true;
      return (
        item.sku.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.locationNote.toLowerCase().includes(q)
      );
    });
  }, [items, search, catFilter]);

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !sku.trim() || !name.trim()) return;
    setSaving(true);
    try {
      await createInventoryItem(
        {
          sku,
          name,
          category,
          unit,
          qtyOnHand: Number(qtyOnHand),
          minStock: Number(minStock),
          unitPrice: Number(unitPrice),
          locationNote,
        },
        user
      );
      setSku("");
      setName("");
      setShowAddForm(false);
      loadAll();
    } finally {
      setSaving(false);
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !activeAdjustItem) return;
    setSaving(true);
    try {
      await adjustInventoryStock(
        activeAdjustItem,
        adjustType,
        Number(adjustQty),
        adjustNote,
        user
      );
      setActiveAdjustItem(null);
      setAdjustNote("");
      loadAll();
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
            <h1 className="text-xl sm:text-2xl font-bold text-[#1E1F24] flex items-center gap-2">
              <Package className="w-6 h-6 text-[#222428]" />
              คลัง Stock อะไหล่ (ห้อง 015 ห้องเก็บพัสดุ)
            </h1>
            <p className="font-body text-sm text-stone-600 mt-0.5">
              ตรวจสอบยอดคงเหลือ รับเข้า-ปรับยอด และติดตามประวัติการเบิกซ่อมของช่าง
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <Link
              href="/inventory/print-requisition"
              className="inline-flex items-center justify-center gap-1.5 rounded-full border border-stone-200 bg-white px-4 py-2 text-xs sm:text-sm font-semibold text-[#1E1F24] hover:bg-[#F3F4F6] transition-colors"
            >
              <Printer className="w-4 h-4 text-[#222428]" />
              พิมพ์ใบเบิกพัสดุ
            </Link>
            {canManageStock && (
              <button
                type="button"
                onClick={() => setShowAddForm((v) => !v)}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#222428] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#1E1F24] shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4" />
                เพิ่มรายการอะไหล่ใหม่
              </button>
            )}
          </div>
        </div>

        {/* Low Stock Alert */}
        {lowStockItems.length > 0 && (
          <div className="rounded-[24px] bg-[#FDF7DF] border border-[#FEF08A] p-4 flex items-start gap-3 text-sm text-[#854D0E]">
            <AlertTriangle className="w-5 h-5 text-[#854D0E] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                แจ้งเตือนสต็อกต่ำกว่าจุดสั่งซื้อ ({lowStockItems.length} รายการ)
              </p>
              <p className="font-body text-xs text-[#854D0E]/90 mt-1">
                {lowStockItems
                  .map((i) => `${i.name} (เหลือ ${i.qtyOnHand} ${i.unit})`)
                  .join(" • ")}
              </p>
            </div>
          </div>
        )}

        {/* KPI Cards — Pastel rounded-[24px] */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-[24px] bg-[#EDF4FF] border border-[#DBEAFE] p-4 sm:p-5">
            <p className="text-xs text-[#1E3A8A] font-semibold">รายการอะไหล่</p>
            <p className="text-2xl font-bold text-[#1E1F24] mt-1">
              {items.length}
            </p>
          </div>
          <div className="rounded-[24px] bg-[#FCEEF2] border border-[#FCE7F3] p-4 sm:p-5">
            <p className="text-xs text-[#9D174D] font-semibold">สต็อกต่ำ / ใกล้หมด</p>
            <p className="text-2xl font-bold text-[#1E1F24] mt-1">
              {lowStockItems.length}
            </p>
          </div>
          <div className="rounded-[24px] bg-[#FDF7DF] border border-[#FEF08A] p-4 sm:p-5">
            <p className="text-xs text-[#854D0E] font-semibold">มูลค่าคลังโดยประมาณ</p>
            <p className="text-2xl font-bold text-[#1E1F24] mt-1">
              ฿{totalValue.toLocaleString()}
            </p>
          </div>
          <div className="rounded-[24px] bg-[#F3F4F6] border border-[#E5E7EB] p-4 sm:p-5">
            <p className="text-xs text-[#222428] font-semibold">รายการเคลื่อนไหว</p>
            <p className="text-2xl font-bold text-[#1E1F24] mt-1">
              {txs.length}
            </p>
          </div>
        </div>

        {/* Add Inventory Form */}
        {showAddForm && canManageStock && (
          <form
            onSubmit={handleCreateItem}
            className="bg-white rounded-2xl border border-kku-200 p-5 space-y-4 shadow-sm"
          >
            <h2 className="text-base font-bold text-stone-900">
              เพิ่มรายการวัสดุ/อะไหล่ใหม่เข้าห้อง 015
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  รหัส SKU *
                </label>
                <input
                  type="text"
                  required
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  placeholder="เช่น EL-SW-01"
                  className="w-full rounded-lg border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  ชื่อวัสดุ / อะไหล่ *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="เช่น สวิตช์ไฟพานาโซนิค 1 ช่อง"
                  className="w-full rounded-lg border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  หมวดหมู่
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as RepairCategory)}
                  className="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-sm"
                >
                  {REPAIR_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.shortLabel}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  จำนวนเริ่มต้น
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={qtyOnHand}
                  onChange={(e) => setQtyOnHand(e.target.value)}
                  className="w-full rounded-lg border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  จุดแจ้งเตือนขั้นต่ำ (Min Stock)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={minStock}
                  onChange={(e) => setMinStock(e.target.value)}
                  className="w-full rounded-lg border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  หน่วยนับ
                </label>
                <input
                  type="text"
                  required
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="หลอด / ชิ้น / ชุด"
                  className="w-full rounded-lg border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  ราคาต่อหน่วย (บาท)
                </label>
                <input
                  type="number"
                  min={0}
                  required
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  className="w-full rounded-lg border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  ตำแหน่งจัดเก็บ
                </label>
                <input
                  type="text"
                  value={locationNote}
                  onChange={(e) => setLocationNote(e.target.value)}
                  className="w-full rounded-lg border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="rounded-lg border border-surface-200 px-4 py-2 text-xs font-medium text-stone-600"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-kku-600 px-4 py-2 text-xs font-semibold text-white hover:bg-kku-700 disabled:opacity-60"
              >
                {saving ? "กำลังบันทึก..." : "บันทึกรายการใหม่"}
              </button>
            </div>
          </form>
        )}

        {/* Adjust Stock Inline Panel */}
        {activeAdjustItem && canManageStock && (
          <form
            onSubmit={handleAdjustSubmit}
            className="bg-white rounded-2xl border border-blue-200 p-5 space-y-3 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-stone-900">
                ปรับยอดสต็อก: {activeAdjustItem.name} (คงเหลือปัจจุบัน{" "}
                {activeAdjustItem.qtyOnHand} {activeAdjustItem.unit})
              </h2>
              <button
                type="button"
                onClick={() => setActiveAdjustItem(null)}
                className="text-xs text-stone-500 hover:text-stone-800"
              >
                ปิด
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={adjustType}
                onChange={(e) =>
                  setAdjustType(e.target.value as "IN" | "ADJUST")
                }
                className="rounded-lg border border-surface-200 bg-white px-3 py-2 text-sm"
              >
                <option value="IN">รับพัสดุเข้าคลังเพิ่ม (+IN)</option>
                <option value="ADJUST">ตั้งยอดคงเหลือใหม่ (ADJUST)</option>
              </select>
              <input
                type="number"
                min={0}
                required
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
                placeholder={
                  adjustType === "IN" ? "จำนวนที่รับเข้า" : "ยอดคงเหลือใหม่"
                }
                className="rounded-lg border border-surface-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={adjustNote}
                onChange={(e) => setAdjustNote(e.target.value)}
                placeholder="หมายเหตุ เช่น เลขที่ใบส่งของ..."
                className="rounded-lg border border-surface-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                {saving ? "กำลังบันทึก..." : "ยืนยันปรับยอดสต็อก"}
              </button>
            </div>
          </form>
        )}

        {/* Tabs & Capsule Filter */}
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="inline-flex items-center gap-1 bg-white p-1 rounded-full border border-stone-200 self-start">
            <button
              type="button"
              onClick={() => setTab("stock")}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                tab === "stock"
                  ? "bg-[#222428] text-white shadow-xs"
                  : "text-stone-600 hover:bg-[#F3F4F6]"
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              รายการคงเหลือ ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setTab("history")}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                tab === "history"
                  ? "bg-[#222428] text-white shadow-xs"
                  : "text-stone-600 hover:bg-[#F3F4F6]"
              }`}
            >
              <History className="w-3.5 h-3.5" />
              ประวัติรับเข้า-เบิกออก ({txs.length})
            </button>
          </div>

          {tab === "stock" && (
            <div className="flex items-center gap-2">
              <select
                value={catFilter}
                onChange={(e) => setCatFilter(e.target.value)}
                aria-label="กรองตามหมวดหมู่"
                className="rounded-full border border-stone-200 bg-white px-3.5 py-2 text-xs text-stone-700"
              >
                <option value="all">ทุกหมวดหมู่</option>
                {REPAIR_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.shortLabel}
                  </option>
                ))}
              </select>
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="ค้นหา SKU, ชื่ออะไหล่…"
                  aria-label="ค้นหารายการอะไหล่ในคลัง"
                  className="w-full rounded-full border border-stone-200 bg-white pl-10 pr-4 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#222428]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Table Content (Desktop) + Cards (Mobile) */}
        {loading ? (
          <div className="bg-white rounded-[24px] border border-stone-200 p-10 text-center text-sm text-stone-500">
            กำลังโหลดข้อมูลคลังพัสดุ...
          </div>
        ) : tab === "stock" ? (
          <>
            {/* Mobile Cards */}
            <div className="md:hidden space-y-2.5">
              {filteredItems.map((item) => {
                const isOut = item.qtyOnHand === 0;
                const isLow = item.qtyOnHand > 0 && item.qtyOnHand <= item.minStock;
                const stockBadge = isOut
                  ? { label: "หมด", cls: "bg-[#FCEEF2] text-[#9D174D] border-[#FCE7F3]" }
                  : isLow
                  ? { label: "ใกล้หมด", cls: "bg-[#FDF7DF] text-[#854D0E] border-[#FEF08A]" }
                  : { label: "ปกติ", cls: "bg-[#EDF4FF] text-[#1E3A8A] border-[#DBEAFE]" };
                const cat = CATEGORY_MAP[item.category];
                return (
                  <div
                    key={item.id}
                    className="bg-white rounded-[24px] border border-stone-200/80 p-4 space-y-2.5 shadow-2xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold text-[#1E1F24] text-sm truncate">
                          {item.name}
                        </p>
                        <p className="font-mono text-[11px] text-stone-500">
                          {item.sku} • {cat.shortLabel}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${stockBadge.cls}`}
                      >
                        {stockBadge.label}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="text-xs text-stone-600">
                        คงเหลือ{" "}
                        <strong className="text-[#1E1F24] text-sm">
                          {item.qtyOnHand} {item.unit}
                        </strong>{" "}
                        <span className="text-stone-400">
                          (ขั้นต่ำ {item.minStock})
                        </span>
                      </div>
                      {canManageStock && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveAdjustItem(item);
                            setAdjustType("IN");
                            setAdjustQty("5");
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-[#222428] text-white px-3.5 py-1.5 text-xs font-semibold hover:bg-[#1E1F24]"
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                          รับเข้า/ปรับยอด
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block bg-white rounded-[24px] border border-stone-200/80 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#F3F4F6]/70 border-b border-stone-200/70 text-xs text-stone-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">รหัส / รายการ</th>
                      <th className="px-4 py-3 font-semibold">หมวดหมู่</th>
                      <th className="px-4 py-3 font-semibold text-center">สถานะ</th>
                      <th className="px-4 py-3 font-semibold text-right">คงเหลือ</th>
                      <th className="px-4 py-3 font-semibold text-right">ราคา/หน่วย</th>
                      <th className="px-4 py-3 font-semibold">ชั้นวาง</th>
                      {canManageStock && (
                        <th className="px-4 py-3 font-semibold text-right">จัดการ</th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredItems.map((item) => {
                      const isOut = item.qtyOnHand === 0;
                      const isLow = item.qtyOnHand > 0 && item.qtyOnHand <= item.minStock;
                      const stockBadge = isOut
                        ? { label: "หมด", cls: "bg-[#FCEEF2] text-[#9D174D] border-[#FCE7F3]" }
                        : isLow
                        ? { label: "ใกล้หมด", cls: "bg-[#FDF7DF] text-[#854D0E] border-[#FEF08A]" }
                        : { label: "ปกติ", cls: "bg-[#EDF4FF] text-[#1E3A8A] border-[#DBEAFE]" };
                      const cat = CATEGORY_MAP[item.category];
                      return (
                        <tr key={item.id} className="hover:bg-[#F3F4F6]/40">
                          <td className="px-4 py-3">
                            <p className="font-semibold text-[#1E1F24]">
                              {item.name}
                            </p>
                            <p className="font-mono text-[11px] text-stone-500">
                              {item.sku}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 border text-[11px] font-medium ${cat.accentClass}`}
                            >
                              {cat.shortLabel}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 border text-[11px] font-bold ${stockBadge.cls}`}
                            >
                              {stockBadge.label}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span className="inline-flex items-center gap-1 font-bold text-[#1E1F24]">
                              {item.qtyOnHand} {item.unit}
                            </span>
                            <p className="text-[11px] text-stone-400">
                              ขั้นต่ำ {item.minStock}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-right text-stone-700">
                            ฿{item.unitPrice.toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-xs text-stone-600">
                            {item.locationNote}
                          </td>
                          {canManageStock && (
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveAdjustItem(item);
                                  setAdjustType("IN");
                                  setAdjustQty("5");
                                }}
                                className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-3 py-1.5 text-xs font-semibold text-[#1E1F24] hover:bg-[#F3F4F6] transition-colors"
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                                รับเข้า/ปรับยอด
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        ) : (
          <div className="bg-white rounded-2xl border border-surface-200 divide-y divide-surface-100 shadow-sm">
            {txs.length === 0 ? (
              <p className="p-10 text-center text-sm text-stone-500">
                ยังไม่มีประวัติการรับเข้า-เบิกออกสต็อก (ลองเข้าไปเบิกอะไหล่ในหน้าใบแจ้งซ่อม หรือกดรับพัสดุเข้าคลัง)
              </p>
            ) : (
              txs.map((tx) => (
                <div
                  key={tx.id}
                  className="p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    {tx.type === "OUT" ? (
                      <ArrowUpCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                    ) : (
                      <ArrowDownCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    )}
                    <div>
                      <p className="text-sm font-semibold text-stone-900">
                        {tx.itemName}{" "}
                        <span className="font-mono text-xs text-stone-400">
                          ({tx.itemSku})
                        </span>
                      </p>
                      <p className="text-xs text-stone-600 mt-0.5">{tx.note}</p>
                      <p className="text-[11px] text-stone-400 mt-0.5">
                        โดย {tx.performedByName} • {formatThaiDateTime(tx.createdAt)}
                        {tx.ticketId && (
                          <>
                            {" "}
                            •{" "}
                            <Link
                              href={`/tickets/${tx.ticketId}`}
                              className="text-kku-600 font-semibold hover:underline"
                            >
                              ใบงาน {tx.ticketId}
                            </Link>
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        tx.type === "OUT"
                          ? "bg-rose-50 text-rose-700"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {tx.type === "OUT" ? `-${tx.qty}` : `+${tx.qty}`} ({tx.type})
                    </span>
                    <p className="text-[11px] text-stone-500 mt-1">
                      คงเหลือหลังทำรายการ: {tx.balanceAfter}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
