"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  Package,
  QrCode,
  ShoppingCart,
  Star,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  formatThaiDateTime,
  PRIORITY_META,
  REPAIR_CATEGORIES,
  STATUS_META,
} from "@/lib/constants";
import { fetchTickets } from "@/lib/repository";
import {
  fetchInventory,
  fetchProcurements,
  fetchStockTransactions,
} from "@/lib/phase2-repository";
import {
  exportProcurementsCsv,
  exportStockTxCsv,
  exportTicketsCsv,
  fetchPmSchedules,
} from "@/lib/phase3-repository";
import type {
  InventoryItem,
  PmSchedule,
  ProcurementRequest,
  RepairTicket,
  StockTransaction,
} from "@/types/repair";

export default function ExecutiveDashboardPage() {
  const [tickets, setTickets] = useState<RepairTicket[]>([]);
  const [procurements, setProcurements] = useState<ProcurementRequest[]>([]);
  const [stockTxs, setStockTxs] = useState<StockTransaction[]>([]);
  const [pmList, setPmList] = useState<PmSchedule[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetchTickets(),
      fetchProcurements(),
      fetchStockTransactions(),
      fetchPmSchedules(),
      fetchInventory(),
    ])
      .then(([t, pr, st, pm, inv]) => {
        setTickets(t);
        setProcurements(pr);
        setStockTxs(st);
        setPmList(pm);
        setInventory(inv);
      })
      .finally(() => setLoading(false));
  }, []);

  const metrics = useMemo(() => {
    const total = tickets.length;
    const open = tickets.filter(
      (t) =>
        t.status === "pending" ||
        t.status === "assigned" ||
        t.status === "in_progress"
    ).length;
    const waitingPr = tickets.filter(
      (t) => t.status === "waiting_procurement"
    ).length;
    const completedList = tickets.filter((t) => t.status === "completed");
    const completed = completedList.length;

    // MTTR (Mean Time To Repair in hours)
    const durations = completedList
      .filter((t) => t.completedAt)
      .map(
        (t) =>
          (new Date(t.completedAt!).getTime() -
            new Date(t.createdAt).getTime()) /
          (1000 * 60 * 60)
      )
      .filter((hrs) => hrs >= 0);
    const mttrHours =
      durations.length > 0
        ? durations.reduce((a, b) => a + b, 0) / durations.length
        : 0;

    // Average Rating
    const rated = tickets.filter((t) => t.rating !== null);
    const avgRating =
      rated.length > 0
        ? rated.reduce((sum, t) => sum + (t.rating?.score ?? 0), 0) /
          rated.length
        : 0;

    // Budget Summary
    const prApprovedTotal = procurements
      .filter((p) => p.status === "approved")
      .reduce((s, p) => s + p.totalAmount, 0);
    const prPendingTotal = procurements
      .filter(
        (p) =>
          p.status === "pending_approver_1" ||
          p.status === "pending_procurement" ||
          p.status === "pending_finance"
      )
      .reduce((s, p) => s + p.totalAmount, 0);
    const partsCostTotal = tickets.reduce(
      (sum, t) =>
        sum + t.usedParts.reduce((s, p) => s + p.qty * p.unitPrice, 0),
      0
    );

    // PM Overdue count
    const todayStr = new Date().toISOString().slice(0, 10);
    const pmOverdue = pmList.filter((p) => p.nextDueDate < todayStr).length;

    return {
      total,
      open,
      waitingPr,
      completed,
      mttrHours,
      avgRating,
      ratedCount: rated.length,
      prApprovedTotal,
      prPendingTotal,
      partsCostTotal,
      pmOverdue,
    };
  }, [tickets, procurements, pmList]);

  // Category Breakdown
  const categoryStats = useMemo(() => {
    const maxCount = Math.max(
      1,
      ...REPAIR_CATEGORIES.map(
        (c) => tickets.filter((t) => t.category === c.id).length
      )
    );
    return REPAIR_CATEGORIES.map((c) => {
      const count = tickets.filter((t) => t.category === c.id).length;
      return {
        ...c,
        count,
        percent: Math.round((count / maxCount) * 100),
      };
    });
  }, [tickets]);

  // Top 5 Rooms
  const topRooms = useMemo(() => {
    const map: Record<string, { label: string; roomCode: string; count: number }> =
      {};
    for (const t of tickets) {
      const key = t.location.id;
      if (!map[key]) {
        map[key] = {
          roomCode: t.location.roomCode,
          label: `ห้อง ${t.location.roomCode} ${t.location.name}`,
          count: 0,
        };
      }
      map[key].count++;
    }
    const sorted = Object.values(map)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    const maxCount = Math.max(1, sorted[0]?.count ?? 1);
    return sorted.map((r) => ({
      ...r,
      percent: Math.round((r.count / maxCount) * 100),
    }));
  }, [tickets]);

  // Rating Distribution (5 -> 1)
  const ratingDist = useMemo(() => {
    const rated = tickets.filter((t) => t.rating !== null);
    const total = Math.max(1, rated.length);
    return [5, 4, 3, 2, 1].map((star) => {
      const count = rated.filter((t) => t.rating?.score === star).length;
      return { star, count, percent: Math.round((count / total) * 100) };
    });
  }, [tickets]);

  const recentReviews = useMemo(
    () =>
      tickets
        .filter((t) => t.rating !== null)
        .sort(
          (a, b) =>
            new Date(b.rating!.ratedAt).getTime() -
            new Date(a.rating!.ratedAt).getTime()
        )
        .slice(0, 4),
    [tickets]
  );

  const triageAlerts = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const sevenDaysStr = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const urgentOpenTickets = tickets
      .filter(
        (t) =>
          t.status !== "completed" &&
          t.status !== "cancelled" &&
          (t.priority === "urgent" || t.priority === "high")
      )
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      .slice(0, 4);

    const pendingProcurements = procurements
      .filter(
        (p) =>
          p.status === "pending_approver_1" ||
          p.status === "pending_procurement" ||
          p.status === "pending_finance"
      )
      .slice(0, 4);

    const lowStockItems = inventory
      .filter((item) => item.qtyOnHand <= item.minStock)
      .slice(0, 4);

    const dueSoonPms = pmList
      .filter((pm) => pm.isActive && pm.nextDueDate <= sevenDaysStr)
      .map((pm) => ({
        ...pm,
        isOverdue: pm.nextDueDate < todayStr,
      }))
      .slice(0, 4);

    const totalAlertCount =
      urgentOpenTickets.length +
      pendingProcurements.length +
      lowStockItems.length +
      dueSoonPms.length;

    return {
      urgentOpenTickets,
      pendingProcurements,
      lowStockItems,
      dueSoonPms,
      totalAlertCount,
    };
  }, [tickets, procurements, inventory, pmList]);

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#1E1F24] flex items-center gap-2">
              <BarChart3 className="w-6 h-6 text-[#222428]" />
              Admin &amp; Executive Dashboard
            </h1>
            <p className="font-body text-sm text-stone-600 mt-0.5">
              ภาพรวมงานแจ้งซ่อมบำรุง งบประมาณจัดหา คะแนนความพึงพอใจ และแผน PM
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/qr-codes"
              className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-4 py-2 text-xs font-semibold text-[#222428] hover:bg-[#F3F4F6] transition-colors"
            >
              <QrCode className="w-4 h-4 text-[#222428]" />
              พิมพ์ QR หน้าห้อง
            </Link>
            <Link
              href="/pm"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#222428] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E1F24] transition-colors"
            >
              <CalendarClock className="w-4 h-4" />
              แผน PM {metrics.pmOverdue > 0 && `(${metrics.pmOverdue} เกินกำหนด)`}
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="space-y-4 animate-pulse">
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {[1, 2, 3, 4, 5].map((n) => (
                <div
                  key={n}
                  className="bg-white rounded-xl border border-surface-200 p-4 space-y-2"
                >
                  <div className="h-3.5 w-24 bg-surface-200 rounded" />
                  <div className="h-7 w-16 bg-surface-100 rounded" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-8 bg-white rounded-2xl border border-surface-200 h-72" />
              <div className="lg:col-span-4 bg-white rounded-2xl border border-surface-200 h-72" />
            </div>
          </div>
        ) : (
          <>
            {/* Executive KPI Row — Alternating Pastel Cards (rounded-[24px]) */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              {/* ฟ้าอ่อน = งานใหม่ / ทั้งหมด */}
              <div className="rounded-[24px] bg-[#EDF4FF] border border-[#DBEAFE] p-4 sm:p-5">
                <p className="text-xs text-[#1E3A8A] font-semibold">ใบงานทั้งหมด</p>
                <p className="text-2xl sm:text-3xl font-bold text-[#1E1F24] mt-1">
                  {metrics.total}
                </p>
                <p className="font-body text-[11px] text-[#1E40AF]/80 mt-0.5">
                  ค้างดำเนินการ {metrics.open} งาน
                </p>
              </div>

              {/* เหลืองครีม = กำลังซ่อม / รอจัดซื้อ */}
              <div className="rounded-[24px] bg-[#FDF7DF] border border-[#FEF08A] p-4 sm:p-5">
                <p className="text-xs text-[#854D0E] font-semibold flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  กำลังดำเนินการ
                </p>
                <p className="text-2xl sm:text-3xl font-bold text-[#1E1F24] mt-1">
                  {metrics.open}
                </p>
                <p className="font-body text-[11px] text-[#854D0E]/80 mt-0.5">
                  รอจัดซื้อ {metrics.waitingPr} งาน
                </p>
              </div>

              {/* ชมพูอ่อน = เร่งด่วน / รออนุมัติ */}
              <div className="rounded-[24px] bg-[#FCEEF2] border border-[#FCE7F3] p-4 sm:p-5">
                <p className="text-xs text-[#9D174D] font-semibold flex items-center gap-1">
                  <ShoppingCart className="w-3.5 h-3.5" />
                  เร่งด่วน / รออนุมัติ
                </p>
                <p className="text-2xl sm:text-3xl font-bold text-[#1E1F24] mt-1">
                  {triageAlerts.urgentOpenTickets.length +
                    triageAlerts.pendingProcurements.length}
                </p>
                <p className="font-body text-[11px] text-[#9D174D]/80 mt-0.5">
                  รออนุมัติ ฿{metrics.prPendingTotal.toLocaleString()}
                </p>
              </div>

              {/* เทาอ่อน = เสร็จสิ้น */}
              <div className="rounded-[24px] bg-[#F3F4F6] border border-[#E5E7EB] p-4 sm:p-5">
                <p className="text-xs text-[#222428] font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  เสร็จสิ้น
                </p>
                <p className="text-2xl sm:text-3xl font-bold text-[#1E1F24] mt-1">
                  {metrics.completed}
                </p>
                <p className="font-body text-[11px] text-stone-600 mt-0.5">
                  {metrics.total > 0
                    ? `${Math.round((metrics.completed / metrics.total) * 100)}% ของทั้งหมด`
                    : "0%"}
                </p>
              </div>

              {/* ความพึงพอใจ */}
              <div className="rounded-[24px] bg-white border border-stone-200/80 p-4 sm:p-5 col-span-2 lg:col-span-1">
                <p className="text-xs text-amber-700 font-semibold flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  ความพึงพอใจเฉลี่ย
                </p>
                <p className="text-2xl sm:text-3xl font-bold text-[#1E1F24] mt-1">
                  {metrics.ratedCount > 0
                    ? `${metrics.avgRating.toFixed(1)} / 5`
                    : "-"}
                </p>
                <p className="font-body text-[11px] text-stone-500 mt-0.5">
                  จาก {metrics.ratedCount} การประเมิน
                </p>
              </div>
            </div>

            {/* Main Analytics + Triage Alert Rail (12-Column Astryx Split) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
              {/* Left 8 Columns: Charts, Budget & Satisfaction */}
              <div className="lg:col-span-8 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Category Distribution Chart */}
                  <div className="bg-white rounded-[24px] border border-stone-200/80 p-5 space-y-4 shadow-xs">
                    <h2 className="text-sm font-bold text-[#1E1F24] flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-[#222428]" />
                      จำนวนงานแจ้งซ่อมแยกตามหมวดหมู่
                    </h2>
                    <div className="space-y-3">
                      {categoryStats.map((cat) => (
                        <div key={cat.id} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-stone-800">
                              {cat.label}
                            </span>
                            <span className="font-bold text-[#1E1F24]">
                              {cat.count} งาน
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full bg-[#F3F4F6] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#222428] transition-[width]"
                              style={{ width: `${cat.percent}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Top 5 Rooms */}
                  <div className="bg-white rounded-[24px] border border-stone-200/80 p-5 space-y-4 shadow-xs">
                    <h2 className="text-sm font-bold text-stone-900">
                      Top 5 ห้องที่แจ้งซ่อมบ่อยที่สุด (ชั้น 5)
                    </h2>
                    {topRooms.length === 0 ? (
                      <p className="text-xs text-stone-500">ยังไม่มีข้อมูล</p>
                    ) : (
                      <div className="space-y-3">
                        {topRooms.map((room, idx) => (
                          <div key={room.roomCode} className="space-y-1">
                            <div className="flex items-center justify-between text-xs gap-2">
                              <span className="font-medium text-stone-800 truncate">
                                {idx + 1}. {room.label}
                              </span>
                              <span className="font-bold text-kku-700 shrink-0">
                                {room.count} ครั้ง
                              </span>
                            </div>
                            <div className="h-2.5 w-full rounded-full bg-surface-100 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-amber-500 transition-[width]"
                                style={{ width: `${room.percent}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Budget & Cost Summary */}
                <div className="bg-white rounded-2xl border border-surface-200 p-5 space-y-4 shadow-sm">
                  <h2 className="text-sm font-bold text-stone-900">
                    สรุปงบประมาณจัดหา &amp; มูลค่าการเบิกอะไหล่ห้อง 015
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5">
                      <p className="text-[11px] font-medium text-emerald-800">
                        จัดซื้อ/จัดจ้าง (อนุมัติแล้ว)
                      </p>
                      <p className="text-lg font-bold text-emerald-900 mt-1">
                        ฿{metrics.prApprovedTotal.toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-xl bg-purple-50 border border-purple-200 p-3.5">
                      <p className="text-[11px] font-medium text-purple-800">
                        อยู่ระหว่างรออนุมัติ
                      </p>
                      <p className="text-lg font-bold text-purple-900 mt-1">
                        ฿{metrics.prPendingTotal.toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-xl bg-surface-50 border border-surface-200 p-3.5">
                      <p className="text-[11px] font-medium text-stone-600">
                        มูลค่าเบิกคลัง 015
                      </p>
                      <p className="text-lg font-bold text-stone-900 mt-1">
                        ฿{metrics.partsCostTotal.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {/* Export Buttons */}
                  <div className="pt-3 border-t border-surface-100 space-y-2">
                    <p className="text-xs font-semibold text-stone-700">
                      ดาวน์โหลดรายงาน (.CSV รองรับภาษาไทยเปิดใน Excel ได้ทันที)
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => exportTicketsCsv(tickets)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 text-white px-3 py-1.5 text-xs font-semibold hover:bg-stone-800"
                      >
                        <Download className="w-3.5 h-3.5" />
                        รายงานใบแจ้งซ่อม ({tickets.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => exportStockTxCsv(stockTxs)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-surface-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-surface-100"
                      >
                        <Download className="w-3.5 h-3.5" />
                        ประวัติเบิกสต็อก ({stockTxs.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => exportProcurementsCsv(procurements)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-surface-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-surface-100"
                      >
                        <Download className="w-3.5 h-3.5" />
                        รายงานจัดซื้อ/จัดจ้าง ({procurements.length})
                      </button>
                    </div>
                  </div>
                </div>

                {/* Satisfaction Breakdown */}
                <div className="bg-white rounded-2xl border border-surface-200 p-5 space-y-4 shadow-sm">
                  <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                    <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                    ผลการประเมินความพึงพอใจจากผู้แจ้งซ่อม
                  </h2>

                  <div className="space-y-2">
                    {ratingDist.map((row) => (
                      <div
                        key={row.star}
                        className="flex items-center gap-2 text-xs"
                      >
                        <span className="w-12 font-semibold text-stone-700">
                          {row.star} ดาว
                        </span>
                        <div className="flex-1 h-2 rounded-full bg-surface-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-amber-400"
                            style={{ width: `${row.percent}%` }}
                          />
                        </div>
                        <span className="w-10 text-right text-stone-500">
                          {row.count}
                        </span>
                      </div>
                    ))}
                  </div>

                  {recentReviews.length > 0 && (
                    <div className="pt-3 border-t border-surface-100 space-y-2">
                      <p className="text-xs font-semibold text-stone-600">
                        ความเห็นล่าสุด:
                      </p>
                      {recentReviews.map((t) => (
                        <div
                          key={t.id}
                          className="rounded-lg bg-surface-50 px-3 py-2 text-xs"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-stone-800">
                              {t.ticketNo} • {t.requester.fullName}
                            </span>
                            <span className="text-amber-600 font-bold">
                              ★ {t.rating?.score}/5
                            </span>
                          </div>
                          {t.rating?.comment && (
                            <p className="text-stone-600 mt-0.5">
                              &ldquo;{t.rating.comment}&rdquo;
                            </p>
                          )}
                          <p className="text-[10px] text-stone-400 mt-0.5">
                            {formatThaiDateTime(t.rating?.ratedAt ?? null)}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right 4 Columns: Sticky Triage Alert Rail */}
              <aside className="lg:col-span-4 lg:sticky lg:top-20 bg-white rounded-[24px] border border-stone-200/80 p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-100">
                  <h2 className="text-sm font-bold text-[#1E1F24] flex items-center gap-2">
                    <BellRing className="w-4 h-4 text-[#222428]" />
                    สิ่งที่ต้องติดตามวันนี้ (Alert Rail)
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      triageAlerts.totalAlertCount > 0
                        ? "bg-rose-50 text-rose-700 border border-rose-200"
                        : "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    }`}
                  >
                    {triageAlerts.totalAlertCount} รายการ
                  </span>
                </div>

                {triageAlerts.totalAlertCount === 0 ? (
                  <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-4 text-center space-y-1.5">
                    <CheckCircle2 className="w-7 h-7 text-emerald-600 mx-auto" />
                    <p className="text-xs font-bold text-emerald-900">
                      ทุกส่วนงานอยู่ในสถานะปกติ
                    </p>
                    <p className="text-[11px] text-emerald-800">
                      ไม่มีงานเร่งด่วนค้าง ใบจัดหารออนุมัติ อะไหล่ใกล้หมด หรือรอบ PM เกินกำหนด
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4 max-h-[68vh] overflow-y-auto pr-0.5">
                    {/* 1. Urgent/High Open Tickets */}
                    {triageAlerts.urgentOpenTickets.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold text-rose-700">
                          <span className="flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            งานเร่งด่วนค้างดำเนินการ (
                            {triageAlerts.urgentOpenTickets.length})
                          </span>
                          <Link
                            href="/tech"
                            className="text-[11px] text-kku-700 hover:underline font-semibold"
                          >
                            คิวช่าง →
                          </Link>
                        </div>
                        <div className="space-y-1.5">
                          {triageAlerts.urgentOpenTickets.map((t) => (
                            <Link
                              key={t.id}
                              href={`/tickets/${t.id}`}
                              className="block rounded-xl border border-rose-200 bg-rose-50/40 hover:bg-rose-50 p-2.5 transition-colors"
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="font-mono text-[11px] font-bold text-kku-700">
                                  {t.ticketNo}
                                </span>
                                <span
                                  className={`text-[10px] font-semibold px-1.5 py-0.5 rounded border ${
                                    PRIORITY_META[t.priority].badgeClass
                                  }`}
                                >
                                  {PRIORITY_META[t.priority].label}
                                </span>
                              </div>
                              <p className="text-xs font-semibold text-stone-900 truncate mt-1">
                                {t.title}
                              </p>
                              <p className="text-[11px] text-stone-500 truncate">
                                ห้อง {t.location.roomCode} •{" "}
                                {STATUS_META[t.status].label}
                              </p>
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 2. Pending Procurements */}
                    {triageAlerts.pendingProcurements.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold text-purple-800">
                          <span className="flex items-center gap-1.5">
                            <ShoppingCart className="w-3.5 h-3.5" />
                            ใบจัดหารออนุมัติ (
                            {triageAlerts.pendingProcurements.length})
                          </span>
                          <Link
                            href="/procurements"
                            className="text-[11px] text-kku-700 hover:underline font-semibold"
                          >
                            อนุมัติ →
                          </Link>
                        </div>
                        <div className="space-y-1.5">
                          {triageAlerts.pendingProcurements.map((pr) => (
                            <Link
                              key={pr.id}
                              href="/procurements"
                              className="block rounded-xl border border-purple-200 bg-purple-50/40 hover:bg-purple-50 p-2.5 transition-colors"
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="font-mono text-[11px] font-bold text-purple-800">
                                  {pr.prNo}
                                </span>
                                <span className="text-[11px] font-bold text-stone-900">
                                  ฿{pr.totalAmount.toLocaleString()}
                                </span>
                              </div>
                              <p className="text-xs font-semibold text-stone-800 truncate mt-0.5">
                                {pr.subject}
                              </p>
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 3. Low Stock Room 015 */}
                    {triageAlerts.lowStockItems.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold text-amber-800">
                          <span className="flex items-center gap-1.5">
                            <Package className="w-3.5 h-3.5" />
                            อะไหล่คลัง 015 ใกล้หมด (
                            {triageAlerts.lowStockItems.length})
                          </span>
                          <Link
                            href="/inventory"
                            className="text-[11px] text-kku-700 hover:underline font-semibold"
                          >
                            คลัง 015 →
                          </Link>
                        </div>
                        <div className="space-y-1.5">
                          {triageAlerts.lowStockItems.map((inv) => (
                            <Link
                              key={inv.id}
                              href="/inventory"
                              className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/40 hover:bg-amber-50 p-2.5 transition-colors"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-stone-900 truncate">
                                  {inv.name}
                                </p>
                                <p className="text-[10px] font-mono text-stone-500">
                                  {inv.sku} • ขั้นต่ำ {inv.minStock} {inv.unit}
                                </p>
                              </div>
                              <span className="shrink-0 rounded-full bg-amber-100 text-amber-900 px-2 py-0.5 text-[11px] font-bold">
                                เหลือ {inv.qtyOnHand}
                              </span>
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* 4. Overdue / Due-Soon PM */}
                    {triageAlerts.dueSoonPms.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs font-bold text-kku-800">
                          <span className="flex items-center gap-1.5">
                            <CalendarClock className="w-3.5 h-3.5" />
                            แผน PM ถึงกำหนด ({triageAlerts.dueSoonPms.length})
                          </span>
                          <Link
                            href="/pm"
                            className="text-[11px] text-kku-700 hover:underline font-semibold inline-flex items-center gap-0.5"
                          >
                            ดูแผน PM
                            <ArrowRight className="w-3 h-3" />
                          </Link>
                        </div>
                        <div className="space-y-1.5">
                          {triageAlerts.dueSoonPms.map((pm) => (
                            <Link
                              key={pm.id}
                              href="/pm"
                              className="block rounded-xl border border-surface-200 bg-surface-50 hover:bg-surface-100 p-2.5 transition-colors"
                            >
                              <div className="flex items-center justify-between gap-1.5">
                                <span className="text-xs font-semibold text-stone-900 truncate">
                                  {pm.title}
                                </span>
                                <span
                                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    pm.isOverdue
                                      ? "bg-rose-100 text-rose-800"
                                      : "bg-amber-100 text-amber-800"
                                  }`}
                                >
                                  {pm.isOverdue ? "เกินกำหนด" : pm.nextDueDate}
                                </span>
                              </div>
                              <p className="text-[11px] text-stone-500 truncate mt-0.5">
                                {pm.roomLabel} • ผู้รับผิดชอบ {pm.assigneeName}
                              </p>
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </aside>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
