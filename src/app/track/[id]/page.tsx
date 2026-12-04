"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  LogIn,
  MapPin,
  PlusCircle,
  Wrench,
} from "lucide-react";
import {
  CATEGORY_MAP,
  formatThaiDateTime,
  PRIORITY_META,
  STATUS_META,
} from "@/lib/constants";
import { fetchTicketById, fetchTicketLogs } from "@/lib/repository";
import type { RepairTicket, TicketLog } from "@/types/repair";

export default function PublicTrackTicketPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const justCreated = searchParams.get("created") === "1";

  const [ticket, setTicket] = useState<RepairTicket | null>(null);
  const [logs, setLogs] = useState<TicketLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!params?.id) return;
    const id = params.id;

    fetch(`/api/public-report?ticketNo=${encodeURIComponent(id)}`)
      .then((r) => r.json())
      .then(async (res) => {
        if (res?.ok && res.mode === "firebase" && res.ticket) {
          setTicket(res.ticket as RepairTicket);
          setLogs((res.logs ?? []) as TicketLog[]);
          return;
        }
        // Fallback to Demo store
        const [t, l] = await Promise.all([
          fetchTicketById(id),
          fetchTicketLogs(id),
        ]);
        setTicket(t);
        setLogs(l);
      })
      .finally(() => setLoading(false));
  }, [params?.id]);

  return (
    <div className="min-h-screen bg-surface-50 pb-12">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-surface-200">
        <div className="max-w-3xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <Link href="/report" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-kku-600 text-white flex items-center justify-center">
              <Wrench className="w-4 h-4" />
            </div>
            <div className="leading-tight">
              <p className="font-bold text-stone-900 text-sm">OAS KKU Repair</p>
              <p className="text-[10px] text-stone-500">ติดตามสถานะใบแจ้งซ่อม</p>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <Link
              href="/report"
              className="inline-flex items-center gap-1 rounded-lg bg-kku-600 text-white px-3 py-1.5 text-xs font-semibold hover:bg-kku-700"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              แจ้งซ่อมใหม่
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-1 rounded-lg border border-surface-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-surface-100"
            >
              <LogIn className="w-3.5 h-3.5" />
              เจ้าหน้าที่
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-6 space-y-5">
        {loading ? (
          <div className="bg-white rounded-2xl border border-surface-200 p-10 text-center text-sm text-stone-500">
            กำลังตรวจสอบสถานะใบแจ้งซ่อม...
          </div>
        ) : !ticket ? (
          <div className="bg-white rounded-2xl border border-surface-200 p-10 text-center space-y-3">
            <p className="font-semibold text-stone-800">
              ไม่พบใบแจ้งซ่อมเลขที่ {params?.id}
            </p>
            <Link
              href="/report"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-kku-600"
            >
              <PlusCircle className="w-4 h-4" />
              สร้างใบแจ้งซ่อมใหม่
            </Link>
          </div>
        ) : (
          <>
            {justCreated && (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3 text-sm text-emerald-950">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">
                    ส่งใบแจ้งซ่อม {ticket.ticketNo} เรียบร้อยแล้ว!
                  </p>
                  <p className="text-xs text-emerald-800 mt-0.5">
                    ระบบจ่ายงานอัตโนมัติให้{" "}
                    <strong>{ticket.assignee?.fullName ?? "เจ้าหน้าที่"}</strong>{" "}
                    และจะส่งอัปเดตไปยังอีเมล{" "}
                    <strong>{ticket.requester.email}</strong> (คุณสามารถบันทึกลิงก์หน้านี้ไว้ติดตามสถานะได้ตลอดเวลา)
                  </p>
                </div>
              </div>
            )}

            <div className="bg-white rounded-2xl border border-surface-200 p-5 sm:p-6 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold text-kku-700 bg-kku-50 border border-kku-200 px-3 py-1 rounded-lg">
                  {ticket.ticketNo}
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border ${
                    STATUS_META[ticket.status].badgeClass
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      STATUS_META[ticket.status].dotClass
                    }`}
                  />
                  {STATUS_META[ticket.status].label}
                </span>
              </div>

              <div>
                <h1 className="text-lg font-bold text-stone-900">
                  {ticket.title}
                </h1>
                <p className="text-sm text-stone-600 mt-1.5 whitespace-pre-line">
                  {ticket.description}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-surface-100 text-xs">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-kku-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-stone-500">สถานที่</p>
                    <p className="font-semibold text-stone-900">
                      ห้อง {ticket.location.roomCode} {ticket.location.name}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Wrench className="w-4 h-4 text-kku-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-stone-500">ช่างผู้รับผิดชอบ</p>
                    <p className="font-semibold text-stone-900">
                      {ticket.assignee?.fullName ?? "รอจ่ายงาน"}
                    </p>
                    {ticket.assignee && (
                      <p className="text-stone-500">
                        โทรภายใน {ticket.assignee.tel}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <Clock className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-stone-500">วันที่แจ้งซ่อม</p>
                    <p className="font-medium text-stone-900">
                      {formatThaiDateTime(ticket.createdAt)}
                    </p>
                  </div>
                </div>
                <div>
                  <p className="text-stone-500">หมวดหมู่ / ความเร่งด่วน</p>
                  <p className="font-medium text-stone-900">
                    {CATEGORY_MAP[ticket.category].shortLabel} •{" "}
                    {PRIORITY_META[ticket.priority].label}
                  </p>
                </div>
              </div>
            </div>

            {/* Timeline */}
            <div className="bg-white rounded-2xl border border-surface-200 p-5 shadow-sm">
              <h2 className="text-sm font-bold text-stone-900 mb-3">
                ความคืบหน้าการดำเนินการ (Timeline)
              </h2>
              {logs.length === 0 ? (
                <p className="text-xs text-stone-500">ยังไม่มีบันทึก</p>
              ) : (
                <ol className="relative border-l-2 border-surface-200 ml-2 space-y-4">
                  {logs.map((log) => (
                    <li key={log.id} className="pl-5 relative">
                      <span className="w-2.5 h-2.5 rounded-full bg-kku-600 absolute -left-[6px] top-1.5 ring-4 ring-white" />
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <p className="text-xs font-semibold text-stone-900">
                          {log.actorName}
                        </p>
                        <time className="text-[11px] text-stone-400">
                          {formatThaiDateTime(log.createdAt)}
                        </time>
                      </div>
                      <p className="text-xs text-stone-600 mt-0.5">
                        {log.note}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
