"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  Cpu,
  DoorOpen,
  Droplets,
  Laptop,
  Lightbulb,
  Map,
  MapPin,
  Package,
  QrCode,
  Search,
  ShieldCheck,
  Star,
  Wind,
  Wrench,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { InteractiveFloorPlan } from "@/components/InteractiveFloorPlan";
import { TicketCard } from "@/components/TicketCard";
import { useAuth } from "@/context/AuthContext";
import {
  isApprover1User,
  isFinanceUser,
  isProcurementUser,
  isStockManagerUser,
  isTechnicianUser,
} from "@/lib/constants";
import { fetchLocations, fetchTickets } from "@/lib/repository";
import type { OasLocation, RepairTicket } from "@/types/repair";

type FilterTab = "mine" | "all" | "active" | "completed";

const REPAIR_TILES = [
  { label: "แอร์ / ปรับอากาศ", href: "/report?cat=ac", icon: Wind },
  { label: "คอมฯ / Wi-Fi / IT", href: "/report?cat=it_computer", icon: Laptop },
  { label: "ไฟฟ้า / หลอดไฟ", href: "/report?cat=electrical", icon: Lightbulb },
  { label: "ห้องน้ำ / ประปา", href: "/report?cat=sanitary", icon: Droplets },
  { label: "ประตู / อาคาร", href: "/report?cat=other", icon: DoorOpen },
  { label: "ผัง 3D ชั้น 5", href: "/floor-plan", icon: Map },
];

const STAFF_EXTRA_TILES = [
  { label: "ทะเบียนครุภัณฑ์", href: "/assets", icon: Cpu },
  { label: "QR หน้าห้อง", href: "/qr-codes", icon: QrCode },
];

export default function HomePage() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<RepairTicket[]>([]);
  const [locations, setLocations] = useState<OasLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [showFloorPlan, setShowFloorPlan] = useState(false);

  const isStaffOps =
    isTechnicianUser(user) ||
    isStockManagerUser(user) ||
    isApprover1User(user) ||
    isProcurementUser(user) ||
    isFinanceUser(user);

  const visibleTiles = isStaffOps
    ? [...REPAIR_TILES, ...STAFF_EXTRA_TILES]
    : REPAIR_TILES;

  const [tab, setTab] = useState<FilterTab>("mine");
  const [tabInitialized, setTabInitialized] = useState(false);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (user && !tabInitialized) {
      setTab(isStaffOps ? "all" : "mine");
      setTabInitialized(true);
    }
  }, [user, isStaffOps, tabInitialized]);

  useEffect(() => {
    let active = true;
    Promise.all([fetchTickets(), fetchLocations()])
      .then(([list, locs]) => {
        if (active) {
          setTickets(list);
          setLocations(locs);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const unratedCompletedMine = useMemo(() => {
    if (!user) return [];
    return tickets.filter(
      (t) =>
        t.requester.email.toLowerCase() === user.email.toLowerCase() &&
        t.status === "completed" &&
        t.rating === null
    );
  }, [tickets, user]);

  const stats = useMemo(() => {
    const total = tickets.length;
    const pending = tickets.filter(
      (t) => t.status === "pending" || t.status === "assigned"
    ).length;
    const inProgress = tickets.filter(
      (t) =>
        t.status === "in_progress" ||
        t.status === "waiting_procurement" ||
        t.status === "approved_procurement"
    ).length;
    const completed = tickets.filter((t) => t.status === "completed").length;
    return { total, pending, inProgress, completed };
  }, [tickets]);

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (tab === "mine" && user) {
        if (t.requester.email.toLowerCase() !== user.email.toLowerCase()) {
          return false;
        }
      } else if (tab === "active") {
        if (t.status === "completed" || t.status === "cancelled") return false;
      } else if (tab === "completed") {
        if (t.status !== "completed") return false;
      }

      if (!q) return true;
      return (
        t.ticketNo.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.location.name.toLowerCase().includes(q) ||
        t.location.roomCode.toLowerCase().includes(q) ||
        t.requester.fullName.toLowerCase().includes(q) ||
        (t.asset?.assetCode?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [tickets, tab, search, user]);

  return (
    <AppShell>
      <div className="space-y-6">
        {/* 1. Soft Pill Search Bar (matching reference UI) */}
        <div className="relative">
          <Search className="w-4 h-4 text-kku-600 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาเลขใบงาน, ชื่อห้อง, อาการชำรุด หรือหมายเลขครุภัณฑ์..."
            aria-label="ค้นหาใบแจ้งซ่อม"
            className="w-full rounded-full bg-white border border-surface-200 pl-11 pr-4 py-3 text-sm text-stone-800 placeholder:text-stone-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-kku-500"
          />
        </div>

        {/* Pending Rating Callout */}
        {unratedCompletedMine.length > 0 && (
          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Star className="w-5 h-5 text-amber-500 fill-amber-400 shrink-0 mt-0.5" />
              <div className="text-sm text-amber-950">
                <p className="font-bold">
                  มีงานซ่อมเสร็จแล้ว {unratedCompletedMine.length} รายการ รอคุณประเมินความพึงพอใจ
                </p>
                <p className="text-xs text-amber-800 mt-0.5">
                  {unratedCompletedMine[0].ticketNo} —{" "}
                  {unratedCompletedMine[0].title}
                </p>
              </div>
            </div>
            <Link
              href={`/tickets/${unratedCompletedMine[0].id}`}
              className="inline-flex items-center justify-center gap-1 rounded-full bg-amber-600 text-white px-4 py-2 text-xs font-semibold hover:bg-amber-700 shrink-0"
            >
              ให้คะแนน ★
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {/* 2. Signature Forest-Green Gradient Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-kku-700 via-kku-600 to-kku-900 p-6 sm:p-7 text-white shadow-md">
          {/* Subtle decorative light orbs */}
          <div
            className="pointer-events-none absolute -right-12 -top-12 w-52 h-52 rounded-full bg-kku-400/20 blur-2xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute right-10 -bottom-16 w-44 h-44 rounded-full bg-emerald-300/15 blur-2xl"
            aria-hidden="true"
          />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-3 max-w-lg">
              <p className="text-xs font-medium text-kku-100/90">
                สวัสดีครับ, {user?.firstName || user?.fullName} • ชั้น 5 อาคารพิมล กลกิจ
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold leading-tight tracking-tight">
                แอร์ไม่เย็น หรืออุปกรณ์เสีย?
                <span className="block text-emerald-200">
                  แจ้งซ่อมด่วนถึงช่างทันที
                </span>
              </h1>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-kku-100">
                <span className="inline-flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-emerald-300" />
                  จ่ายงานอัตโนมัติ (ช่าง IT / ช่างอาคาร)
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                  ติดตามสถานะ Real-time
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <Link
                  href="/report"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white text-kku-800 px-5 py-2.5 text-sm font-bold hover:bg-kku-50 shadow-sm transition-colors"
                >
                  <Zap className="w-4 h-4 text-kku-600" />
                  แจ้งซ่อมด่วน
                </Link>
                <Link
                  href="/floor-plan"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 text-white px-4 py-2.5 text-sm font-semibold backdrop-blur transition-colors"
                >
                  <Map className="w-4 h-4" />
                  ดูผัง 3D ชั้น 5
                </Link>
                {isTechnicianUser(user) && (
                  <Link
                    href="/tech"
                    className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 hover:bg-emerald-400/30 border border-emerald-300/40 text-white px-4 py-2.5 text-sm font-semibold transition-colors"
                  >
                    <Wrench className="w-4 h-4" />
                    คิวงานช่าง ({stats.pending + stats.inProgress})
                  </Link>
                )}
              </div>
            </div>

            {/* Live Status Mini Card on Desktop */}
            <div className="hidden sm:grid grid-cols-2 gap-2.5 shrink-0 w-56">
              <div className="rounded-2xl bg-white/12 backdrop-blur border border-white/15 p-3">
                <p className="text-[11px] text-kku-100">รอช่างรับงาน</p>
                <p className="text-2xl font-bold mt-0.5">{stats.pending}</p>
              </div>
              <div className="rounded-2xl bg-white/12 backdrop-blur border border-white/15 p-3">
                <p className="text-[11px] text-kku-100">กำลังซ่อม</p>
                <p className="text-2xl font-bold mt-0.5">{stats.inProgress}</p>
              </div>
              <div className="rounded-2xl bg-white/12 backdrop-blur border border-white/15 p-3">
                <p className="text-[11px] text-kku-100">เสร็จสิ้น</p>
                <p className="text-2xl font-bold mt-0.5 text-emerald-200">
                  {stats.completed}
                </p>
              </div>
              <div className="rounded-2xl bg-white/12 backdrop-blur border border-white/15 p-3">
                <p className="text-[11px] text-kku-100">ใบงานทั้งหมด</p>
                <p className="text-2xl font-bold mt-0.5">{stats.total}</p>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Popular Services — 4x2 Soft Mint-Sage Icon Tile Grid */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-stone-900">
              บริการแจ้งซ่อมด่วน (Popular Services)
            </h2>
            <Link
              href="/report"
              className="text-xs font-semibold text-kku-600 hover:text-kku-700 inline-flex items-center gap-0.5"
            >
              แจ้งซ่อมทั้งหมด
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div
            className={`grid gap-2.5 sm:gap-3.5 ${
              isStaffOps ? "grid-cols-4" : "grid-cols-3 sm:grid-cols-6"
            }`}
          >
            {visibleTiles.map((tile) => {
              const Icon = tile.icon;
              return (
                <Link
                  key={tile.label}
                  href={tile.href}
                  className="group bg-white hover:bg-kku-50/70 rounded-2xl border border-surface-200 hover:border-kku-200 p-3 sm:p-4 flex flex-col items-center justify-center text-center gap-2 shadow-sm transition-colors"
                >
                  <div className="w-11 h-11 rounded-2xl bg-kku-50 group-hover:bg-kku-100 text-kku-600 flex items-center justify-center transition-colors">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] sm:text-xs font-semibold text-stone-800 leading-tight line-clamp-2">
                    {tile.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* 4. Ticket List Section */}
        <section className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <h2 className="text-base font-bold text-stone-900">
              รายการแจ้งซ่อมล่าสุด
            </h2>
            <div className="flex items-center gap-1 bg-white p-1 rounded-full border border-surface-200 overflow-x-auto self-start sm:self-auto">
              {(
                [
                  { id: "mine", label: "งานที่ฉันแจ้ง" },
                  { id: "all", label: "ทั้งหมดในสำนักฯ" },
                  { id: "active", label: "ยังไม่ปิดงาน" },
                  { id: "completed", label: "เสร็จสิ้น" },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                    tab === item.id
                      ? "bg-kku-600 text-white shadow-sm"
                      : "text-stone-600 hover:bg-surface-100"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="bg-white rounded-2xl border border-surface-200 p-10 text-center text-sm text-stone-500">
              กำลังโหลดรายการแจ้งซ่อม...
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="bg-white rounded-2xl border border-surface-200 p-10 text-center space-y-3">
              <p className="text-stone-600 font-medium text-sm">
                {tab === "mine"
                  ? "คุณยังไม่มีรายการแจ้งซ่อมในระบบ"
                  : "ไม่พบรายการใบแจ้งซ่อมในหมวดที่เลือก"}
              </p>
              <Link
                href="/report"
                className="inline-flex items-center gap-1.5 rounded-full bg-kku-600 text-white px-4 py-2 text-xs font-semibold hover:bg-kku-700"
              >
                <Zap className="w-3.5 h-3.5" />
                สร้างใบแจ้งซ่อมใหม่
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTickets.map((ticket) => (
                <TicketCard key={ticket.id} ticket={ticket} />
              ))}
            </div>
          )}
        </section>

        {/* Collapsible 3D Floor Plan Drawer */}
        {!loading && locations.length > 0 && (
          <section className="bg-white rounded-2xl border border-surface-200 px-4 py-3 space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setShowFloorPlan((v) => !v)}
                className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-stone-800 hover:text-kku-700"
              >
                <Map className="w-4 h-4 text-kku-600" />
                ดูผังสถานะงานซ่อม 3D ชั้น 5
                <span className="text-xs font-normal text-stone-500">
                  {showFloorPlan ? "(ซ่อนผัง)" : "(คลิกเพื่อกางดู)"}
                </span>
              </button>
              <Link
                href="/floor-plan"
                className="text-xs font-semibold text-kku-600 hover:text-kku-700 shrink-0"
              >
                เปิดเต็มจอ →
              </Link>
            </div>
            {showFloorPlan && (
              <InteractiveFloorPlan
                locations={locations}
                tickets={tickets}
                compact
              />
            )}
          </section>
        )}

        {/* 5. Trust / Service Highlights Strip (matching bottom strip of reference UI) */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2">
          {[
            { icon: ShieldCheck, label: "ช่างประจำสำนักฯ" },
            { icon: Clock, label: "จ่ายงานอัตโนมัติ" },
            { icon: Package, label: "สต็อกอะไหล่ห้อง 015" },
            { icon: MapPin, label: "ติดตามสถานะ Real-time" },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.label}
                className="bg-kku-50/80 border border-kku-100 rounded-2xl py-3.5 px-3 flex flex-col items-center justify-center text-center gap-1.5"
              >
                <Icon className="w-5 h-5 text-kku-700" />
                <span className="text-[11px] font-semibold text-stone-700">
                  {feat.label}
                </span>
              </div>
            );
          })}
        </section>
      </div>
    </AppShell>
  );
}
