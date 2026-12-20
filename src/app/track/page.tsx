"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  Home,
  LogIn,
  MapPin,
  PlusCircle,
  Search,
  UserCheck,
  UserCircle,
  Wrench,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import {
  CATEGORY_MAP,
  formatThaiDateTime,
  STATUS_META,
} from "@/lib/constants";
import { fetchTickets } from "@/lib/repository";
import type { RepairTicket, TicketStatus } from "@/types/repair";

type StatusTab = "active" | "completed" | "all";

const PROGRESS_STEPS = [
  { key: "received", label: "รับเรื่อง" },
  { key: "assigned", label: "มอบหมายช่าง" },
  { key: "in_progress", label: "กำลังซ่อม" },
  { key: "completed", label: "เสร็จสิ้น" },
] as const;

const OTHER_CARD_PASTELS = [
  "bg-[#FDF7DF] border-[#FEF08A]",
  "bg-[#FCEEF2] border-[#FCE7F3]",
  "bg-[#F3F4F6] border-[#E5E7EB]",
];

function getStepIndex(status: TicketStatus): number {
  switch (status) {
    case "pending":
      return 0;
    case "assigned":
      return 1;
    case "in_progress":
    case "waiting_procurement":
    case "approved_procurement":
      return 2;
    case "completed":
      return 3;
    case "cancelled":
    default:
      return -1;
  }
}

function isTicketCompletedOrClosed(status: TicketStatus): boolean {
  return status === "completed" || status === "cancelled";
}

function RepairProgressStepper({ status }: { status: TicketStatus }) {
  const stepIndex = getStepIndex(status);

  if (status === "cancelled") {
    return (
      <div className="mt-3 pt-3 border-t border-black/5 flex items-center justify-between text-xs">
        <span className="font-semibold text-rose-700">สถานะ: ยกเลิกใบงาน</span>
      </div>
    );
  }

  return (
    <div className="mt-4 pt-3.5 border-t border-[#DBEAFE]">
      <div className="grid grid-cols-4 gap-1 relative">
        {PROGRESS_STEPS.map((step, idx) => {
          const reached = idx <= stepIndex;
          const isCurrent = idx === stepIndex;
          return (
            <div key={step.key} className="relative flex flex-col items-center text-center">
              {idx < PROGRESS_STEPS.length - 1 && (
                <div
                  className={`absolute top-2.5 left-1/2 w-full h-0.5 ${
                    idx < stepIndex ? "bg-[#1E1E1E]" : "bg-[#CBD5E1]"
                  }`}
                  aria-hidden="true"
                />
              )}
              <div
                className={`relative z-10 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold transition-colors ${
                  reached
                    ? "bg-[#1E1E1E] text-white"
                    : "bg-white border-2 border-[#CBD5E1] text-stone-400"
                } ${isCurrent ? "ring-4 ring-white/80" : ""}`}
              >
                {idx < stepIndex ? "✓" : idx + 1}
              </div>
              <span
                className={`mt-1.5 text-[10px] sm:text-[11px] leading-tight ${
                  reached ? "font-bold text-[#1E1E1E]" : "font-medium text-stone-500"
                }`}
              >
                {step.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function PublicTrackLookupPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [queryText, setQueryText] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<RepairTicket[] | null>(null);
  const [myTickets, setMyTickets] = useState<RepairTicket[]>([]);
  const [loadingMine, setLoadingMine] = useState(false);
  const [activeTab, setActiveTab] = useState<StatusTab>("active");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setMyTickets([]);
      return;
    }
    let active = true;
    setLoadingMine(true);
    fetchTickets()
      .then((all) => {
        if (!active) return;
        const emailLower = user.email.toLowerCase();
        const mine = all.filter(
          (t) => t.requester.email.toLowerCase() === emailLower
        );
        setMyTickets(mine);
      })
      .finally(() => {
        if (active) setLoadingMine(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = queryText.trim();
    if (!q) return;

    setError(null);
    setResults(null);

    // ถ้าพิมพ์เป็นเลขใบงาน เช่น REP-69-0001 -> พาไปหน้า /track/REP-69-0001 ทันที
    if (/^rep-\d{2}-\d{4}$/i.test(q)) {
      router.push(`/track/${q.toUpperCase()}`);
      return;
    }

    // ถ้าพิมพ์เป็นอีเมล -> ค้นหารายการแจ้งซ่อมของอีเมลนั้น
    if (!q.includes("@")) {
      setError(
        "กรุณาระบุเลขใบงาน (เช่น REP-69-0001) หรืออีเมลที่ใช้แจ้งซ่อม"
      );
      return;
    }

    setSearching(true);
    try {
      const res = await fetch(
        `/api/public-report?email=${encodeURIComponent(q.toLowerCase())}`
      );
      const data = (await res.json()) as {
        ok: boolean;
        mode?: "firebase" | "demo";
        tickets?: RepairTicket[];
      };

      if (data.ok && data.mode === "firebase") {
        setResults(data.tickets ?? []);
      } else {
        // Fallback Demo Mode
        const all = await fetchTickets();
        setResults(
          all.filter(
            (t) => t.requester.email.toLowerCase() === q.toLowerCase()
          )
        );
      }
    } catch {
      setError("ไม่สามารถค้นหาข้อมูลได้ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setSearching(false);
    }
  };

  // รายการที่จะแสดง: หากมีการค้นหาด้วยอีเมลให้แสดงผลการค้นหา, ไม่อย่างนั้นแสดงรายการของฉัน (เมื่อ Login)
  const displaySource = results !== null ? results : user ? myTickets : null;

  const filteredList = useMemo(() => {
    if (!displaySource) return [];
    return displaySource.filter((t) => {
      if (activeTab === "active") return !isTicketCompletedOrClosed(t.status);
      if (activeTab === "completed") return isTicketCompletedOrClosed(t.status);
      return true;
    });
  }, [displaySource, activeTab]);

  const featuredActiveTicket = useMemo(() => {
    if (activeTab === "completed") return null;
    return filteredList.find((t) => !isTicketCompletedOrClosed(t.status)) ?? null;
  }, [filteredList, activeTab]);

  const otherTickets = useMemo(() => {
    if (!featuredActiveTicket) return filteredList;
    return filteredList.filter((t) => t.id !== featuredActiveTicket.id);
  }, [filteredList, featuredActiveTicket]);

  const getTicketHref = (t: RepairTicket) =>
    user ? `/tickets/${t.id}` : `/track/${t.ticketNo}`;

  const trackContent = (
    <div className="max-w-2xl mx-auto space-y-5">
      {/* Header + Segmented Control Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#1E1F24]">
            ติดตามสถานะงานซ่อม
          </h1>
          <p className="font-body text-xs text-stone-500 mt-0.5">
            {results !== null
              ? `ผลการค้นหา (${results.length} รายการ)`
              : user
              ? "รายการแจ้งซ่อมของคุณ และค้นหาด้วยเลขใบงานหรืออีเมล"
              : "กรอกเลขใบงาน (REP-69-XXXX) หรืออีเมลที่ใช้แจ้งซ่อม"}
          </p>
        </div>

        <div
          role="tablist"
          aria-label="ตัวกรองสถานะใบแจ้งซ่อม"
          className="inline-flex items-center gap-1 rounded-full bg-white border border-stone-200 p-1 self-start sm:self-auto"
        >
          {(
            [
              { id: "active", label: "กำลังดำเนินการ" },
              { id: "completed", label: "เสร็จสิ้น" },
              { id: "all", label: "ทั้งหมด" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? "bg-[#222428] text-white shadow-xs"
                  : "text-stone-600 hover:bg-[#F3F4F6]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Capsule Search Bar */}
      <form
        onSubmit={handleSearch}
        className="bg-white rounded-3xl border border-stone-200/80 p-3 sm:p-4 shadow-xs space-y-2.5"
      >
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              required
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="ค้นหาเลขใบงาน REP-69-0001 หรืออีเมล..."
              aria-label="เลขใบงานหรืออีเมลที่ใช้แจ้งซ่อม"
              className="w-full rounded-full border border-stone-200 bg-stone-50/70 pl-10 pr-4 py-2.5 text-sm text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E1E1E]"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={searching}
              className="flex-1 sm:flex-none rounded-full bg-[#222428] text-white px-5 py-2.5 text-xs sm:text-sm font-semibold hover:bg-[#1E1F24] disabled:opacity-60 transition-colors whitespace-nowrap"
            >
              {searching ? "กำลังค้นหา…" : "ค้นหา"}
            </button>
            {results !== null && user && (
              <button
                type="button"
                onClick={() => {
                  setResults(null);
                  setQueryText("");
                  setError(null);
                }}
                className="rounded-full border border-stone-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 whitespace-nowrap"
              >
                ดูงานของฉัน
              </button>
            )}
          </div>
        </div>
        {error && <p className="text-xs text-red-600 px-2">{error}</p>}
      </form>

      {/* Ticket List */}
      {loadingMine && results === null ? (
        <div className="bg-white rounded-3xl border border-stone-200 p-10 text-center text-sm text-stone-500">
          กำลังโหลดรายการแจ้งซ่อมของคุณ...
        </div>
      ) : displaySource !== null ? (
        <div className="space-y-4">
          {filteredList.length === 0 ? (
            <div className="bg-[#EDF4FF]/70 rounded-[24px] border border-[#DBEAFE] p-10 text-center space-y-3">
              <p className="text-sm font-semibold text-stone-700">
                {activeTab === "active"
                  ? "ไม่มีใบแจ้งซ่อมที่กำลังดำเนินการ"
                  : activeTab === "completed"
                  ? "ยังไม่มีใบแจ้งซ่อมที่เสร็จสิ้น"
                  : "ไม่พบรายการใบแจ้งซ่อม"}
              </p>
              <Link
                href="/report"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#222428] text-white px-5 py-2.5 text-xs font-semibold hover:bg-[#1E1F24]"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                แจ้งซ่อมใหม่
              </Link>
            </div>
          ) : (
            <>
              {/* Featured Active Ticket — Pastel Light Blue Card + 4-Step Progress Stepper */}
              {featuredActiveTicket && (
                <Link
                  href={getTicketHref(featuredActiveTicket)}
                  className="block rounded-[24px] bg-[#EDF4FF] border border-[#DBEAFE] hover:border-[#93C5FD] p-4 sm:p-5 shadow-2xs transition-colors"
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#1E3A8A] bg-white border border-[#DBEAFE] px-2.5 py-0.5 rounded-full">
                        {featuredActiveTicket.ticketNo}
                      </span>
                      <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white text-[#1E1E1E] border border-[#DBEAFE]">
                        {STATUS_META[featuredActiveTicket.status].label}
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#1E1E1E] shrink-0 mt-0.5" />
                  </div>

                  <h2 className="font-bold text-[#1E1E1E] text-base leading-snug">
                    {featuredActiveTicket.title}
                  </h2>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2.5 text-xs text-stone-700">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#1E40AF]" />
                      ห้อง {featuredActiveTicket.location.roomCode}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Wrench className="w-3.5 h-3.5 text-[#1E40AF]" />
                      {CATEGORY_MAP[featuredActiveTicket.category].shortLabel}
                    </span>
                    {featuredActiveTicket.assignee?.fullName && (
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="w-3.5 h-3.5 text-[#1E40AF]" />
                        {featuredActiveTicket.assignee.fullName}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1 text-stone-600">
                      <Clock className="w-3.5 h-3.5 text-[#1E40AF]" />
                      {formatThaiDateTime(featuredActiveTicket.createdAt)}
                    </span>
                  </div>

                  <RepairProgressStepper status={featuredActiveTicket.status} />
                </Link>
              )}

              {/* Other Tickets — Alternating Pastel Cards (Cream Yellow, Soft Pink, Soft Gray) */}
              {otherTickets.length > 0 && (
                <div className="space-y-3">
                  {otherTickets.map((t, idx) => {
                    const pastelCard =
                      OTHER_CARD_PASTELS[idx % OTHER_CARD_PASTELS.length];
                    return (
                      <Link
                        key={t.id}
                        href={getTicketHref(t)}
                        className={`block rounded-3xl border p-4 sm:p-5 shadow-2xs hover:shadow-xs transition-shadow ${pastelCard}`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="font-mono text-xs font-bold text-[#1E1E1E] bg-white/90 border border-black/10 px-2.5 py-0.5 rounded-full">
                            {t.ticketNo}
                          </span>
                          <span
                            className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                              STATUS_META[t.status].badgeClass
                            }`}
                          >
                            {STATUS_META[t.status].label}
                          </span>
                        </div>

                        <p className="font-bold text-[#1E1E1E] text-sm sm:text-base leading-snug">
                          {t.title}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5 text-xs text-stone-600">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span>ห้อง {t.location.roomCode}</span>
                            <span>• {CATEGORY_MAP[t.category].shortLabel}</span>
                            {t.assignee?.fullName && (
                              <span>• ช่าง: {t.assignee.fullName}</span>
                            )}
                            <span>• {formatThaiDateTime(t.createdAt)}</span>
                          </div>
                          <span className="inline-flex items-center gap-0.5 font-semibold text-[#1E1E1E]">
                            {t.status === "completed" && (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 mr-0.5" />
                            )}
                            ดูรายละเอียด
                            <ChevronRight className="w-4 h-4" />
                          </span>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      ) : null}
    </div>
  );

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFA] text-sm text-stone-500">
        กำลังโหลดหน้าติดตามสถานะ...
      </div>
    );
  }

  if (user) {
    return <AppShell>{trackContent}</AppShell>;
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] pb-28 md:pb-10">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-stone-200">
        <div className="max-w-3xl mx-auto px-3 sm:px-4 min-h-[56px] py-2 flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#1E1E1E] text-white flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" />
            </div>
            <div className="leading-tight min-w-0">
              <p className="font-bold text-[#1E1E1E] text-sm truncate">
                OAS KKU Repair
              </p>
              <p className="text-[10px] text-stone-500 truncate">
                ติดตามสถานะงานซ่อม
              </p>
            </div>
          </Link>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Link
              href="/report"
              className="inline-flex items-center gap-1 rounded-full bg-[#1E1E1E] text-white px-3.5 py-1.5 text-xs font-semibold hover:bg-stone-800 whitespace-nowrap shrink-0"
            >
              <PlusCircle className="w-3.5 h-3.5 shrink-0" />
              <span>แจ้งซ่อม</span>
            </Link>
            <Link
              href="/login"
              aria-label="เข้าสู่ระบบเจ้าหน้าที่"
              className="inline-flex items-center gap-1 rounded-full border border-stone-200 px-3 py-1.5 text-xs font-semibold text-[#1E1E1E] hover:bg-stone-100 whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">เข้าสู่ระบบ</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-6">
        {trackContent}
      </main>

      <footer className="max-w-3xl mx-auto px-4 pt-2 pb-6 text-center text-[11px] text-stone-500 font-body">
        ข้อมูลใบแจ้งซ่อมใช้เพื่อการติดตามสถานะงานซ่อมเท่านั้น •{" "}
        <a
          href="https://pdpa.kku.ac.th"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-[#1E1F24]"
        >
          นโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA มข.)
        </a>
      </footer>

      {/* Floating Dark Charcoal (#1E1E1E) Mobile Bottom Navigation Bar */}
      <nav
        aria-label="เมนูนำทางหลัก"
        className="md:hidden fixed bottom-4 inset-x-4 z-30 max-w-md mx-auto rounded-full bg-[#1E1E1E] text-stone-300 shadow-2xl border border-white/10 px-2 py-1.5 print:hidden"
      >
        <div className="grid grid-cols-4 gap-1">
          <Link
            href="/"
            className="flex flex-col items-center justify-center py-1.5 rounded-full text-[11px] font-semibold text-stone-300 hover:text-white transition-colors"
          >
            <Home className="w-4 h-4 mb-0.5" />
            หน้าหลัก
          </Link>
          <Link
            href="/report"
            className="flex flex-col items-center justify-center py-1.5 rounded-full text-[11px] font-semibold text-stone-300 hover:text-white transition-colors"
          >
            <PlusCircle className="w-4 h-4 mb-0.5" />
            แจ้งซ่อม
          </Link>
          <Link
            href="/track"
            className="flex flex-col items-center justify-center py-1.5 rounded-full text-[11px] font-semibold bg-white text-[#1E1E1E] shadow-sm transition-colors"
          >
            <Clock className="w-4 h-4 mb-0.5" />
            ติดตาม
          </Link>
          <Link
            href="/profile"
            className="flex flex-col items-center justify-center py-1.5 rounded-full text-[11px] font-semibold text-stone-300 hover:text-white transition-colors"
          >
            <UserCircle className="w-4 h-4 mb-0.5" />
            บัญชี
          </Link>
        </div>
      </nav>
    </div>
  );
}
