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
  Search,
  Star,
  Wrench,
} from "lucide-react";
import {
  CATEGORY_MAP,
  formatThaiDateTime,
  PRIORITY_META,
  STATUS_META,
} from "@/lib/constants";
import {
  fetchTicketById,
  fetchTicketLogs,
  rateRepairTicket,
} from "@/lib/repository";
import type { OasUser, RepairTicket, TicketLog } from "@/types/repair";

export default function PublicTrackTicketPage() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const justCreated = searchParams.get("created") === "1";

  const [ticket, setTicket] = useState<RepairTicket | null>(null);
  const [logs, setLogs] = useState<TicketLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [rateScore, setRateScore] = useState(5);
  const [rateComment, setRateComment] = useState("");
  const [verifyEmail, setVerifyEmail] = useState("");
  const [rateSaving, setRateSaving] = useState(false);
  const [rateError, setRateError] = useState<string | null>(null);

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

  const handlePublicRate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket) return;
    const email = verifyEmail.trim().toLowerCase();
    if (!email) {
      setRateError("กรุณากรอกอีเมลที่ใช้แจ้งซ่อมเพื่อยืนยันตัวตน");
      return;
    }
    setRateSaving(true);
    setRateError(null);
    try {
      const res = await fetch("/api/public-report", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ticketNo: ticket.ticketNo,
          email,
          score: rateScore,
          comment: rateComment,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        mode?: "firebase" | "demo";
        error?: string;
        rating?: RepairTicket["rating"];
      };
      if (!res.ok || !data.ok) {
        setRateError(data.error || "ไม่สามารถบันทึกคะแนนได้");
        return;
      }
      if (data.mode === "firebase" && data.rating) {
        setTicket({ ...ticket, rating: data.rating });
      } else {
        // Demo Mode fallback
        if (ticket.requester.email.toLowerCase() !== email) {
          setRateError("อีเมลไม่ตรงกับผู้แจ้งซ่อมของใบงานนี้");
          return;
        }
        const updated = await rateRepairTicket(
          ticket,
          rateScore,
          rateComment,
          { email, fullName: ticket.requester.fullName } as OasUser
        );
        setTicket(updated);
      }
    } finally {
      setRateSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-50 pb-12">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-surface-200">
        <div className="max-w-3xl mx-auto px-3 sm:px-4 min-h-[56px] py-2 flex items-center justify-between gap-2">
          <Link href="/report" className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-kku-600 text-white flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" />
            </div>
            <div className="leading-tight min-w-0">
              <p className="font-bold text-stone-900 text-sm truncate">
                OAS KKU Repair
              </p>
              <p className="text-[10px] text-stone-500 truncate">
                ติดตามสถานะใบแจ้งซ่อม
              </p>
            </div>
          </Link>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Link
              href="/track"
              aria-label="ค้นหาใบงาน"
              className="inline-flex items-center gap-1 rounded-full border border-surface-200 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-surface-100 whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">ค้นหาใบงาน</span>
            </Link>
            <Link
              href="/report"
              className="inline-flex items-center gap-1 rounded-full bg-kku-600 text-white px-3 py-1.5 text-xs font-semibold hover:bg-kku-700 whitespace-nowrap shrink-0"
            >
              <PlusCircle className="w-3.5 h-3.5 shrink-0" />
              <span>แจ้งซ่อม</span>
              <span className="hidden sm:inline">ใหม่</span>
            </Link>
            <Link
              href="/login"
              aria-label="เข้าสู่ระบบเจ้าหน้าที่"
              className="inline-flex items-center gap-1 rounded-full border border-surface-200 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-surface-100 whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">เจ้าหน้าที่</span>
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

            {/* Public Rating Panel (เมื่อซ่อมเสร็จสิ้นแล้ว) */}
            {ticket.status === "completed" && (
              <div className="bg-white rounded-2xl border border-surface-200 p-5 shadow-sm space-y-3">
                <h2 className="text-sm font-bold text-stone-900 flex items-center gap-1.5">
                  <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                  ประเมินความพึงพอใจการซ่อม
                </h2>
                {ticket.rating ? (
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-amber-600">
                      ★ {ticket.rating.score} / 5 ดาว
                    </p>
                    {ticket.rating.comment && (
                      <p className="text-xs text-stone-600">
                        &ldquo;{ticket.rating.comment}&rdquo;
                      </p>
                    )}
                    <p className="text-[11px] text-stone-400">
                      ขอบคุณสำหรับการประเมินเมื่อ{" "}
                      {formatThaiDateTime(ticket.rating.ratedAt)}
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handlePublicRate} className="space-y-3">
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRateScore(n)}
                          aria-label={`ให้ ${n} ดาว`}
                          className="p-1"
                        >
                          <Star
                            className={`w-7 h-7 ${
                              n <= rateScore
                                ? "fill-amber-400 text-amber-500"
                                : "text-stone-300"
                            }`}
                          />
                        </button>
                      ))}
                      <span className="text-xs font-semibold text-stone-700 ml-2">
                        {rateScore} ดาว
                      </span>
                    </div>
                    <input
                      type="email"
                      required
                      value={verifyEmail}
                      onChange={(e) => setVerifyEmail(e.target.value)}
                      placeholder="ยืนยันอีเมลที่ใช้แจ้งซ่อมใบงานนี้ *"
                      className="w-full rounded-xl border border-surface-200 px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      value={rateComment}
                      onChange={(e) => setRateComment(e.target.value)}
                      placeholder="ข้อเสนอแนะเพิ่มเติม (ไม่บังคับ)..."
                      className="w-full rounded-xl border border-surface-200 px-3 py-2 text-xs"
                    />
                    {rateError && (
                      <p className="text-xs text-red-600">{rateError}</p>
                    )}
                    <button
                      type="submit"
                      disabled={rateSaving}
                      className="rounded-full bg-kku-600 text-white px-5 py-2 text-xs font-semibold hover:bg-kku-700 disabled:opacity-60"
                    >
                      {rateSaving ? "กำลังบันทึก..." : "ส่งคะแนนประเมิน"}
                    </button>
                  </form>
                )}
              </div>
            )}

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
