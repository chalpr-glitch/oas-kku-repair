"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  QrCode,
  ShoppingCart,
  Star,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  formatThaiDateTime,
  REPAIR_CATEGORIES,
} from "@/lib/constants";
import { fetchTickets } from "@/lib/repository";
import {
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
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetchTickets(),
      fetchProcurements(),
      fetchStockTransactions(),
      fetchPmSchedules(),
    ])
      .then(([t, pr, st, pm]) => {
        setTickets(t);
        setProcurements(pr);
        setStockTxs(st);
        setPmList(pm);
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

  return (
    <AppShell>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-stone-900 flex items-center gap-2">
              <BarChart3 className="w-6 h-6 text-kku-600" />
              Executive Dashboard &amp; รายงานสรุปผล
            </h1>
            <p className="text-sm text-stone-600 mt-0.5">
              ภาพรวมประสิทธิภาพงานซ่อมบำรุง งบประมาณจัดหา คะแนนความพึงพอใจ และแผน PM
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/qr-codes"
              className="inline-flex items-center gap-1.5 rounded-xl border border-surface-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-surface-100"
            >
              <QrCode className="w-4 h-4 text-kku-600" />
              พิมพ์ QR หน้าห้อง
            </Link>
            <Link
              href="/pm"
              className="inline-flex items-center gap-1.5 rounded-xl border border-surface-200 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-surface-100"
            >
              <CalendarClock className="w-4 h-4 text-kku-600" />
              แผน PM {metrics.pmOverdue > 0 && `(${metrics.pmOverdue} เกินกำหนด)`}
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl border border-surface-200 p-12 text-center text-sm text-stone-500">
            กำลังประมวลผลข้อมูล Dashboard...
          </div>
        ) : (
          <>
            {/* Executive KPI Row */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="bg-white rounded-xl border border-surface-200 p-4">
                <p className="text-xs text-stone-500 font-medium">ใบงานทั้งหมด</p>
                <p className="text-2xl font-bold text-stone-900 mt-1">
                  {metrics.total}
                </p>
                <p className="text-[11px] text-stone-400 mt-0.5">
                  ค้างดำเนินการ {metrics.open} งาน
                </p>
              </div>

              <div className="bg-white rounded-xl border border-surface-200 p-4">
                <p className="text-xs text-emerald-700 font-medium flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  ปิดงานแล้ว
                </p>
                <p className="text-2xl font-bold text-emerald-700 mt-1">
                  {metrics.completed}
                </p>
                <p className="text-[11px] text-stone-400 mt-0.5">
                  {metrics.total > 0
                    ? `${Math.round((metrics.completed / metrics.total) * 100)}% ของทั้งหมด`
                    : "0%"}
                </p>
              </div>

              <div className="bg-white rounded-xl border border-surface-200 p-4">
                <p className="text-xs text-purple-700 font-medium flex items-center gap-1">
                  <ShoppingCart className="w-3.5 h-3.5" />
                  รอจัดซื้อ/จัดจ้าง
                </p>
                <p className="text-2xl font-bold text-purple-700 mt-1">
                  {metrics.waitingPr}
                </p>
                <p className="text-[11px] text-stone-400 mt-0.5">
                  รออนุมัติ ฿{metrics.prPendingTotal.toLocaleString()}
                </p>
              </div>

              <div className="bg-white rounded-xl border border-surface-200 p-4">
                <p className="text-xs text-blue-700 font-medium flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  ระยะเวลาปิดงานเฉลี่ย (MTTR)
                </p>
                <p className="text-2xl font-bold text-blue-700 mt-1">
                  {metrics.mttrHours > 0
                    ? `${metrics.mttrHours.toFixed(1)} ชม.`
                    : "-"}
                </p>
                <p className="text-[11px] text-stone-400 mt-0.5">
                  คำนวณจากงานที่ปิดแล้ว
                </p>
              </div>

              <div className="bg-white rounded-xl border border-surface-200 p-4 col-span-2 lg:col-span-1">
                <p className="text-xs text-amber-700 font-medium flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                  ความพึงพอใจเฉลี่ย
                </p>
                <p className="text-2xl font-bold text-amber-600 mt-1">
                  {metrics.ratedCount > 0
                    ? `${metrics.avgRating.toFixed(1)} / 5`
                    : "-"}
                </p>
                <p className="text-[11px] text-stone-400 mt-0.5">
                  จาก {metrics.ratedCount} การประเมิน
                </p>
              </div>
            </div>

            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Category Distribution Chart */}
              <div className="bg-white rounded-2xl border border-surface-200 p-5 space-y-4 shadow-sm">
                <h2 className="text-sm font-bold text-stone-900 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-kku-600" />
                  จำนวนงานแจ้งซ่อมแยกตามหมวดหมู่
                </h2>
                <div className="space-y-3">
                  {categoryStats.map((cat) => (
                    <div key={cat.id} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-stone-800">
                          {cat.label}
                        </span>
                        <span className="font-bold text-stone-900">
                          {cat.count} งาน
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-surface-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-kku-600 transition-all"
                          style={{ width: `${cat.percent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Top 5 Rooms */}
              <div className="bg-white rounded-2xl border border-surface-200 p-5 space-y-4 shadow-sm">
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
                            className="h-full rounded-full bg-amber-500 transition-all"
                            style={{ width: `${room.percent}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Budget + Satisfaction Row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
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
          </>
        )}
      </div>
    </AppShell>
  );
}
