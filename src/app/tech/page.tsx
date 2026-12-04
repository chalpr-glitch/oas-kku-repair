"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Play,
  Wrench,
  ChevronRight,
  MapPin,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import {
  CATEGORY_MAP,
  formatThaiDateTime,
  isTechnicianUser,
  PRIORITY_META,
  STATUS_META,
} from "@/lib/constants";
import { fetchTickets, updateTicketStatus } from "@/lib/repository";
import type { RepairTicket, TicketStatus } from "@/types/repair";

type TechFilter = "active" | "assigned" | "in_progress" | "waiting_procurement" | "completed";

export default function TechWorkbenchPage() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<RepairTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<TechFilter>("active");
  const [showAll, setShowAll] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadTickets = () => {
    setLoading(true);
    fetchTickets()
      .then((list) => setTickets(list))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadTickets();
  }, []);

  const scopedTickets = useMemo(() => {
    if (!user) return [];
    if (showAll) return tickets;
    return tickets.filter(
      (t) => t.assignee?.email.toLowerCase() === user.email.toLowerCase()
    );
  }, [tickets, user, showAll]);

  const filteredTickets = useMemo(() => {
    return scopedTickets.filter((t) => {
      if (filter === "active") {
        return t.status !== "completed" && t.status !== "cancelled";
      }
      return t.status === filter;
    });
  }, [scopedTickets, filter]);

  const counts = useMemo(() => {
    return {
      assigned: scopedTickets.filter(
        (t) => t.status === "assigned" || t.status === "pending"
      ).length,
      inProgress: scopedTickets.filter((t) => t.status === "in_progress").length,
      waitingPr: scopedTickets.filter(
        (t) => t.status === "waiting_procurement"
      ).length,
      completed: scopedTickets.filter((t) => t.status === "completed").length,
    };
  }, [scopedTickets]);

  const handleQuickAccept = async (ticket: RepairTicket) => {
    if (!user) return;
    setBusyId(ticket.id);
    try {
      const updated = await updateTicketStatus(ticket, "in_progress", user, {
        note: "ช่างรับงานและเริ่มเข้าตรวจสอบหน้างาน",
      });
      setTickets((prev) =>
        prev.map((t) => (t.id === updated.id ? updated : t))
      );
    } finally {
      setBusyId(null);
    }
  };

  if (!isTechnicianUser(user)) {
    return (
      <AppShell>
        <div className="bg-white rounded-2xl border border-surface-200 p-8 text-center space-y-3 max-w-lg mx-auto">
          <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
          <h1 className="text-lg font-bold text-stone-900">
            เฉพาะเจ้าหน้าที่ช่างซ่อมบำรุง / ผู้ดูแลระบบ
          </h1>
          <p className="text-sm text-stone-600">
            บัญชีปัจจุบันของคุณไม่มีสิทธิ์เข้าถึงคิวงานช่าง (หากกำลังทดสอบใน Demo Mode สามารถสลับบัญชีเป็น นายชาลี พรหมอินทร์ หรือ นายทิวากร กาเจริญ ได้ที่แถบด้านบน)
          </p>
          <Link
            href="/"
            className="inline-flex items-center rounded-xl bg-kku-600 px-4 py-2 text-sm font-semibold text-white hover:bg-kku-700"
          >
            กลับหน้าภาพรวม
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-stone-900 flex items-center gap-2">
              <Wrench className="w-6 h-6 text-kku-600" />
              คิวรับงานช่างซ่อมบำรุง
            </h1>
            <p className="text-sm text-stone-600 mt-0.5">
              ผู้รับผิดชอบ: {user?.fullName} ({user?.position})
            </p>
          </div>

          <label className="inline-flex items-center gap-2 text-sm text-stone-700 bg-white border border-surface-200 rounded-xl px-3.5 py-2 cursor-pointer self-start">
            <input
              type="checkbox"
              checked={showAll}
              onChange={(e) => setShowAll(e.target.checked)}
              className="rounded border-stone-300 text-kku-600 focus:ring-kku-500"
            />
            แสดงงานทั้งหมดในสำนักฯ
          </label>
        </div>

        {/* Counters */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white rounded-xl border border-surface-200 p-4">
            <span className="text-xs font-medium text-blue-700 flex items-center gap-1.5">
              <Clock className="w-4 h-4" />
              รอรับงาน
            </span>
            <p className="text-2xl font-bold text-blue-700 mt-1">
              {counts.assigned}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-surface-200 p-4">
            <span className="text-xs font-medium text-amber-700 flex items-center gap-1.5">
              <Wrench className="w-4 h-4" />
              กำลังซ่อม
            </span>
            <p className="text-2xl font-bold text-amber-700 mt-1">
              {counts.inProgress}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-surface-200 p-4">
            <span className="text-xs font-medium text-purple-700">
              รอจัดซื้อ/จัดจ้าง
            </span>
            <p className="text-2xl font-bold text-purple-700 mt-1">
              {counts.waitingPr}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-surface-200 p-4">
            <span className="text-xs font-medium text-emerald-700 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              ปิดงานแล้ว
            </span>
            <p className="text-2xl font-bold text-emerald-700 mt-1">
              {counts.completed}
            </p>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(
            [
              { id: "active", label: "งานค้างดำเนินการ" },
              { id: "assigned", label: "รอช่างรับงาน" },
              { id: "in_progress", label: "กำลังซ่อม" },
              { id: "waiting_procurement", label: "รอจัดซื้อ/จัดจ้าง" },
              { id: "completed", label: "เสร็จสิ้น" },
            ] as Array<{ id: TechFilter; label: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition-colors ${
                filter === f.id
                  ? "bg-kku-600 text-white border-kku-600"
                  : "bg-white text-stone-600 border-surface-200 hover:bg-surface-100"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Queue List */}
        {loading ? (
          <div className="bg-white rounded-xl border border-surface-200 p-10 text-center text-sm text-stone-500">
            กำลังโหลดคิวงานช่าง...
          </div>
        ) : filteredTickets.length === 0 ? (
          <div className="bg-white rounded-xl border border-surface-200 p-10 text-center text-sm text-stone-500">
            ไม่มีใบงานในสถานะที่เลือก
          </div>
        ) : (
          <div className="space-y-3">
            {filteredTickets.map((ticket) => {
              const status = STATUS_META[ticket.status as TicketStatus];
              const priority = PRIORITY_META[ticket.priority];
              const category = CATEGORY_MAP[ticket.category];
              const canQuickAccept =
                ticket.status === "assigned" || ticket.status === "pending";

              return (
                <div
                  key={ticket.id}
                  className="bg-white rounded-xl border border-surface-200 p-4 space-y-3 hover:border-kku-300 transition-colors"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-kku-700 bg-kku-50 border border-kku-200 px-2 py-0.5 rounded">
                        {ticket.ticketNo}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-0.5 rounded-full border ${status.badgeClass}`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${status.dotClass}`}
                        />
                        {status.label}
                      </span>
                      {ticket.priority !== "normal" && (
                        <span
                          className={`text-xs font-medium px-2 py-0.5 rounded-full border ${priority.badgeClass}`}
                        >
                          {priority.label}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-stone-400">
                      {formatThaiDateTime(ticket.createdAt)}
                    </span>
                  </div>

                  <div>
                    <Link
                      href={`/tickets/${ticket.id}`}
                      className="font-semibold text-stone-900 hover:text-kku-700 text-base"
                    >
                      {ticket.title}
                    </Link>
                    <p className="text-sm text-stone-600 mt-1 line-clamp-2">
                      {ticket.description}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-surface-100">
                    <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600">
                      <span className="inline-flex items-center gap-1 font-medium text-stone-800">
                        <MapPin className="w-3.5 h-3.5 text-kku-600" />
                        ห้อง {ticket.location.roomCode} {ticket.location.name}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 border text-[11px] font-medium ${category.accentClass}`}
                      >
                        {category.shortLabel}
                      </span>
                      <span>
                        ผู้แจ้ง: {ticket.requester.fullName} (โทร.{" "}
                        {ticket.requester.tel})
                      </span>
                    </div>

                    <div className="flex items-center gap-2 ml-auto">
                      {canQuickAccept && (
                        <button
                          type="button"
                          disabled={busyId === ticket.id}
                          onClick={() => handleQuickAccept(ticket)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 text-white px-3 py-1.5 text-xs font-semibold hover:bg-amber-700 disabled:opacity-60"
                        >
                          <Play className="w-3.5 h-3.5" />
                          {busyId === ticket.id
                            ? "กำลังรับงาน..."
                            : "รับงาน (เริ่มซ่อม)"}
                        </button>
                      )}
                      <Link
                        href={`/tickets/${ticket.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-surface-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-surface-100"
                      >
                        จัดการใบงาน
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
    </AppShell>
  );
}
