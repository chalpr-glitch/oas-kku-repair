"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  ChevronRight,
  Droplets,
  Laptop,
  Lightbulb,
  Search,
  Star,
  Wind,
  Wrench,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { TicketCard } from "@/components/TicketCard";
import { useAuth } from "@/context/AuthContext";
import {
  isApprover1User,
  isFinanceUser,
  isProcurementUser,
  isStockManagerUser,
  isTechnicianUser,
} from "@/lib/constants";
import { fetchTickets } from "@/lib/repository";
import type { RepairCategory, RepairTicket } from "@/types/repair";

type FilterTab = "mine" | "all" | "active" | "completed";
type CategoryFilter = "all" | RepairCategory;

const CATEGORY_CAPSULES: Array<{
  id: CategoryFilter;
  label: string;
  pastelClass: string;
}> = [
  {
    id: "all",
    label: "ทั้งหมด",
    pastelClass: "bg-[#F3F4F6] text-[#222428] border-[#E5E7EB]",
  },
  {
    id: "ac",
    label: "แอร์ / ปรับอากาศ",
    pastelClass: "bg-[#EDF4FF] text-[#1E40AF] border-[#DBEAFE]",
  },
  {
    id: "it_computer",
    label: "คอมฯ / Wi-Fi / IT",
    pastelClass: "bg-[#FCEEF2] text-[#9D174D] border-[#FCE7F3]",
  },
  {
    id: "electrical",
    label: "ไฟฟ้า / หลอดไฟ",
    pastelClass: "bg-[#FDF7DF] text-[#854D0E] border-[#FEF08A]",
  },
  {
    id: "sanitary",
    label: "ห้องน้ำ / ประปา",
    pastelClass: "bg-[#EDF4FF] text-[#1D4ED8] border-[#DBEAFE]",
  },
];

const PASTEL_TILE_VARIANTS = [
  "bg-[#EDF4FF] hover:bg-[#DBEAFE]/70 border-[#DBEAFE] text-[#1E3A8A]",
  "bg-[#FCEEF2] hover:bg-[#FCE7F3]/80 border-[#FCE7F3] text-[#831843]",
  "bg-[#FDF7DF] hover:bg-[#FEF08A]/60 border-[#FEF08A] text-[#713F12]",
  "bg-[#F3F4F6] hover:bg-[#E5E7EB]/80 border-[#E5E7EB] text-[#222428]",
];

const REPAIR_TILES = [
  { label: "แอร์ / ปรับอากาศ", href: "/report?cat=ac", icon: Wind },
  { label: "คอมฯ / Wi-Fi / IT", href: "/report?cat=it_computer", icon: Laptop },
  { label: "ไฟฟ้า / หลอดไฟ", href: "/report?cat=electrical", icon: Lightbulb },
  { label: "ห้องน้ำ / ประปา", href: "/report?cat=sanitary", icon: Droplets },
];

export default function HomePage() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<RepairTicket[]>([]);
  const [loading, setLoading] = useState(true);

  const isStaffOps =
    isTechnicianUser(user) ||
    isStockManagerUser(user) ||
    isApprover1User(user) ||
    isProcurementUser(user) ||
    isFinanceUser(user);

  const [tab, setTab] = useState<FilterTab>("mine");
  const [tabInitialized, setTabInitialized] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>("all");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (user && !tabInitialized) {
      setTab(isStaffOps ? "all" : "mine");
      setTabInitialized(true);
    }
  }, [user, isStaffOps, tabInitialized]);

  useEffect(() => {
    let active = true;
    fetchTickets()
      .then((list) => {
        if (active) {
          setTickets(list);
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
      if (selectedCategory !== "all" && t.category !== selectedCategory) {
        return false;
      }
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
  }, [tickets, tab, selectedCategory, search, user]);

  return (
    <AppShell>
      <div className="space-y-6">
        {/* 1. Capsule Search Bar */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#1E1E1E] absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ค้นหาเลขใบงาน, ชื่อห้อง, อาการชำรุด หรือหมายเลขครุภัณฑ์..."
            aria-label="ค้นหาใบแจ้งซ่อม"
            className="w-full rounded-full bg-white border border-stone-200 pl-11 pr-4 py-3 text-sm text-stone-800 placeholder:text-stone-400 shadow-sm focus:outline-none focus:ring-2 focus:ring-[#1E1E1E]"
          />
        </div>

        {/* Category Capsule Pills (Charcoal #1E1E1E when selected, Pastel when unselected) */}
        <div
          className="flex items-center gap-2 overflow-x-auto pb-1"
          role="group"
          aria-label="หมวดหมู่งานซ่อม"
        >
          {CATEGORY_CAPSULES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-4 py-2 rounded-full text-xs font-semibold border whitespace-nowrap transition-colors ${
                  active
                    ? "bg-[#222428] text-white border-[#222428] shadow-sm"
                    : `${cat.pastelClass} hover:opacity-90`
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Pending Rating Callout */}
        {unratedCompletedMine.length > 0 && (
          <div className="rounded-3xl bg-[#FDF7DF] border border-[#FEF08A] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <Star className="w-5 h-5 text-amber-500 fill-amber-400 shrink-0 mt-0.5" />
              <div className="text-sm text-[#1E1F24]">
                <p className="font-bold">
                  มีงานซ่อมเสร็จแล้ว {unratedCompletedMine.length} รายการ รอคุณประเมินความพึงพอใจ
                </p>
                <p className="font-body text-xs text-stone-600 mt-0.5">
                  {unratedCompletedMine[0].ticketNo} —{" "}
                  {unratedCompletedMine[0].title}
                </p>
              </div>
            </div>
            <Link
              href={`/tickets/${unratedCompletedMine[0].id}`}
              className="inline-flex items-center justify-center gap-1 rounded-full bg-[#222428] text-white px-4 py-2 text-xs font-semibold hover:bg-[#1E1F24] shrink-0"
            >
              ให้คะแนน ★
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {/* 2. Dark Charcoal (#222428 / #1E1F24) Quick Repair Hero Banner */}
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#222428] to-[#1E1F24] p-6 sm:p-7 text-white shadow-md">
          <div
            className="pointer-events-none absolute -right-12 -top-12 w-52 h-52 rounded-full bg-[#EDF4FF]/10 blur-2xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute right-10 -bottom-16 w-44 h-44 rounded-full bg-[#FCEEF2]/10 blur-2xl"
            aria-hidden="true"
          />

          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
            <div className="space-y-3 max-w-lg">
              <p className="font-body text-xs font-medium text-stone-300">
                สวัสดีครับ, {user?.firstName || user?.fullName} • ชั้น 5 อาคารพิมล กลกิจ
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold leading-tight tracking-tight">
                แอร์ไม่เย็น หรืออุปกรณ์เสีย?
                <span className="block text-[#FDF7DF]">
                  แจ้งซ่อมด่วนถึงระบบทันที
                </span>
              </h1>
              <div className="font-body flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-300">
                <span className="inline-flex items-center gap-1">
                  <Zap className="w-3.5 h-3.5 text-[#FDF7DF]" />
                  จ่ายงานอัตโนมัติ (ช่าง IT / ช่างอาคาร)
                </span>
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#EDF4FF]" />
                  ติดตามสถานะ Real-time
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <Link
                  href="/report"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white text-[#1E1F24] px-5 py-2.5 text-sm font-bold hover:bg-[#F3F4F6] shadow-sm transition-colors"
                >
                  <Zap className="w-4 h-4 text-[#1E1F24]" />
                  แจ้งซ่อมด่วน
                </Link>
                {isTechnicianUser(user) && (
                  <Link
                    href="/tech"
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF4FF]/15 hover:bg-[#EDF4FF]/25 border border-[#EDF4FF]/30 text-white px-4 py-2.5 text-sm font-semibold transition-colors"
                  >
                    <Wrench className="w-4 h-4" />
                    คิวงานช่าง ({stats.pending + stats.inProgress})
                  </Link>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* 3. 4 Main Quick Services — Clean Pastel Cards */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-stone-900">
              บริการแจ้งซ่อมด่วน
            </h2>
            <Link
              href="/report"
              className="text-xs font-semibold text-[#222428] hover:underline inline-flex items-center gap-0.5"
            >
              แจ้งซ่อมทั้งหมด
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            {REPAIR_TILES.map((tile, idx) => {
              const Icon = tile.icon;
              const pastelStyle = PASTEL_TILE_VARIANTS[idx % PASTEL_TILE_VARIANTS.length];
              return (
                <Link
                  key={tile.label}
                  href={tile.href}
                  className={`group rounded-2xl border px-3 py-2.5 flex flex-col items-center justify-center text-center gap-1.5 shadow-2xs transition-colors ${pastelStyle}`}
                >
                  <div className="w-8 h-8 rounded-full bg-white/90 text-[#222428] flex items-center justify-center shadow-2xs">
                    <Icon className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </div>
                  <span className="text-xs font-semibold leading-tight line-clamp-2">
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
            <div className="flex items-center gap-1 bg-white p-1 rounded-full border border-stone-200 overflow-x-auto self-start sm:self-auto">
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
                      ? "bg-[#222428] text-white shadow-sm"
                      : "text-stone-600 hover:bg-[#F3F4F6]"
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="bg-white rounded-3xl border border-stone-200 p-10 text-center text-sm text-stone-500">
              กำลังโหลดรายการแจ้งซ่อม...
            </div>
          ) : filteredTickets.length === 0 ? (
            <div className="bg-[#EDF4FF]/70 rounded-3xl border border-[#DBEAFE] p-10 text-center space-y-3">
              <p className="font-body text-stone-700 font-medium text-sm">
                {tab === "mine"
                  ? "คุณยังไม่มีรายการแจ้งซ่อมในระบบ"
                  : "ไม่พบรายการใบแจ้งซ่อมในหมวดที่เลือก"}
              </p>
              <Link
                href="/report"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#222428] text-white px-4 py-2 text-xs font-semibold hover:bg-[#1E1F24]"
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
      </div>
    </AppShell>
  );
}
