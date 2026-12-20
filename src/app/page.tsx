"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ChevronRight,
  Clock,
  Droplets,
  Laptop,
  Lightbulb,
  MapPin,
  PlusCircle,
  Star,
  UserCheck,
  Wind,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { formatThaiDateTime, STATUS_META } from "@/lib/constants";
import { fetchTickets } from "@/lib/repository";
import type { RepairTicket, TicketStatus } from "@/types/repair";

const QUICK_CATEGORIES = [
  {
    label: "ไฟฟ้า / แสงสว่าง",
    href: "/report?cat=electrical",
    icon: Lightbulb,
    cardClass:
      "bg-[#FDF7DF] hover:bg-[#FEF08A]/70 border-[#FEF08A] text-[#854D0E]",
  },
  {
    label: "แอร์ / ปรับอากาศ",
    href: "/report?cat=ac",
    icon: Wind,
    cardClass:
      "bg-[#EDF4FF] hover:bg-[#DBEAFE]/70 border-[#DBEAFE] text-[#1E3A8A]",
  },
  {
    label: "ประปา / สุขภัณฑ์",
    href: "/report?cat=sanitary",
    icon: Droplets,
    cardClass:
      "bg-[#FCEEF2] hover:bg-[#FCE7F3]/80 border-[#FCE7F3] text-[#9D174D]",
  },
  {
    label: "ไอที / คอมพิวเตอร์",
    href: "/report?cat=it_computer",
    icon: Laptop,
    cardClass:
      "bg-[#F3F4F6] hover:bg-[#E5E7EB]/80 border-[#E5E7EB] text-[#222428]",
  },
] as const;

const PROGRESS_STEPS = [
  { key: "received", label: "รับเรื่อง" },
  { key: "assigned", label: "มอบหมายช่าง" },
  { key: "in_progress", label: "กำลังซ่อม" },
  { key: "completed", label: "เสร็จสิ้น" },
] as const;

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

export default function HomePage() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<RepairTicket[]>([]);
  const [loading, setLoading] = useState(true);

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

  const activeMine = useMemo(() => {
    if (!user) return [];
    const emailLower = user.email.toLowerCase();
    return tickets
      .filter(
        (t) =>
          t.requester.email.toLowerCase() === emailLower &&
          t.status !== "completed" &&
          t.status !== "cancelled"
      )
      .slice(0, 2);
  }, [tickets, user]);

  const unratedCompletedMine = useMemo(() => {
    if (!user) return [];
    const emailLower = user.email.toLowerCase();
    return tickets.filter(
      (t) =>
        t.requester.email.toLowerCase() === emailLower &&
        t.status === "completed" &&
        t.rating === null
    );
  }, [tickets, user]);

  return (
    <AppShell>
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Pending Rating Callout (Compact Pill) */}
        {unratedCompletedMine.length > 0 && (
          <div className="rounded-3xl bg-[#FDF7DF] border border-[#FEF08A] px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Star className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" />
              <p className="text-xs font-semibold text-[#1E1F24] truncate">
                งานซ่อม {unratedCompletedMine[0].ticketNo} เสร็จแล้ว รอคุณให้คะแนน
              </p>
            </div>
            <Link
              href={`/tickets/${unratedCompletedMine[0].id}`}
              className="shrink-0 rounded-full bg-[#222428] text-white px-3.5 py-1.5 text-[11px] font-semibold hover:bg-[#1E1F24]"
            >
              ให้คะแนน ★
            </Link>
          </div>
        )}

        {/* Section 2: 4 Main Repair Categories (Quick Action Grid) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h1 className="text-base sm:text-lg font-bold text-[#1E1F24]">
              แจ้งซ่อมด่วน
            </h1>
            <Link
              href="/report"
              className="text-xs font-semibold text-[#222428] hover:underline inline-flex items-center gap-0.5"
            >
              ทั้งหมด
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
            {QUICK_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              return (
                <Link
                  key={cat.href}
                  href={cat.href}
                  className={`rounded-[24px] border px-3 py-3 flex flex-col items-center justify-center text-center gap-2 shadow-2xs transition-colors ${cat.cardClass}`}
                >
                  <div className="w-8 h-8 rounded-full bg-white/90 text-[#222428] flex items-center justify-center shadow-2xs">
                    <Icon className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                  <span className="text-xs font-semibold leading-tight">
                    {cat.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Section 3: Active Repair Status (Max 1-2 latest active items of user) */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#1E1F24]">
              สถานะงานซ่อมล่าสุดของฉัน
            </h2>
            <Link
              href="/track"
              className="text-xs font-semibold text-[#222428] hover:underline inline-flex items-center gap-0.5"
            >
              รายการแจ้งซ่อมของฉัน
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {loading ? (
            <div className="rounded-[24px] bg-white border border-stone-200/80 p-6 text-center text-xs text-stone-500">
              กำลังโหลดสถานะงานซ่อม...
            </div>
          ) : activeMine.length === 0 ? (
            <div className="rounded-[24px] bg-[#EDF4FF]/60 border border-[#DBEAFE] px-4 py-5 flex items-center justify-between gap-3">
              <p className="font-body text-xs sm:text-sm text-stone-600">
                ไม่มีรายการแจ้งซ่อมที่กำลังดำเนินการ
              </p>
              <Link
                href="/report"
                className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[#222428] text-white px-3.5 py-1.5 text-xs font-semibold hover:bg-[#1E1F24]"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                แจ้งซ่อม
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {activeMine.map((t) => {
                const stepIdx = getStepIndex(t.status);
                return (
                  <Link
                    key={t.id}
                    href={`/tickets/${t.id}`}
                    className="block rounded-[24px] bg-[#EDF4FF] border border-[#DBEAFE] hover:border-[#93C5FD] p-4 sm:p-5 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[11px] font-bold text-[#1E3A8A] bg-white border border-[#DBEAFE] px-2.5 py-0.5 rounded-full">
                          {t.ticketNo}
                        </span>
                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white text-[#1E1F24] border border-[#DBEAFE]">
                          {STATUS_META[t.status].label}
                        </span>
                      </div>
                      <ChevronRight className="w-4 h-4 text-[#222428] shrink-0" />
                    </div>

                    <p className="font-bold text-[#1E1F24] text-sm sm:text-base leading-snug line-clamp-1">
                      {t.title}
                    </p>

                    <div className="font-body flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-xs text-stone-600">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#1E3A8A]" />
                        ห้อง {t.location.roomCode}
                      </span>
                      {t.assignee?.fullName && (
                        <span className="inline-flex items-center gap-1">
                          <UserCheck className="w-3 h-3 text-[#1E3A8A]" />
                          {t.assignee.fullName}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#1E3A8A]" />
                        {formatThaiDateTime(t.createdAt)}
                      </span>
                    </div>

                    {/* 4-Step Progress Stepper */}
                    <div className="mt-3.5 pt-3 border-t border-[#DBEAFE]">
                      <div className="grid grid-cols-4 gap-1 relative">
                        {PROGRESS_STEPS.map((step, idx) => {
                          const reached = idx <= stepIdx;
                          return (
                            <div
                              key={step.key}
                              className="relative flex flex-col items-center text-center"
                            >
                              {idx < PROGRESS_STEPS.length - 1 && (
                                <div
                                  className={`absolute top-2.5 left-1/2 w-full h-0.5 ${
                                    idx < stepIdx
                                      ? "bg-[#222428]"
                                      : "bg-[#CBD5E1]"
                                  }`}
                                  aria-hidden="true"
                                />
                              )}
                              <div
                                className={`relative z-10 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                                  reached
                                    ? "bg-[#222428] text-white"
                                    : "bg-white border-2 border-[#CBD5E1] text-stone-400"
                                }`}
                              >
                                {idx < stepIdx ? "✓" : idx + 1}
                              </div>
                              <span
                                className={`mt-1 text-[10px] leading-tight ${
                                  reached
                                    ? "font-bold text-[#1E1F24]"
                                    : "font-medium text-stone-500"
                                }`}
                              >
                                {step.label}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
