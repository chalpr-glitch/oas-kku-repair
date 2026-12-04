"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  FileText,
  Printer,
  RotateCcw,
  ShoppingCart,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import {
  canUserApproveStep,
  formatThaiDateTime,
  numberToThaiBahtText,
  PROCUREMENT_STATUS_META,
  PROCUREMENT_TYPE_LABELS,
} from "@/lib/constants";
import {
  actOnProcurement,
  fetchProcurements,
  resubmitProcurement,
} from "@/lib/phase2-repository";
import type { ProcurementRequest } from "@/types/repair";

const STEP_LABELS = [
  { step: 1, title: "1. หัวหน้าพัสดุ/ผอ.กองฯ", who: "นายประหยัด" },
  { step: 2, title: "2. เจ้าหน้าที่พัสดุ", who: "นางประคอง / น.ส.สมยงค์" },
  { step: 3, title: "3. เจ้าหน้าที่การเงิน", who: "น.ส.กาญจนา / น.ส.วาสนา" },
];

export default function ProcurementsPage() {
  const { user } = useAuth();
  const [list, setList] = useState<ProcurementRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"all" | "my_action" | "approved" | "rejected">(
    "all"
  );
  const [comments, setComments] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadData = () => {
    setLoading(true);
    fetchProcurements()
      .then((res) => setList(res))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const myActionCount = useMemo(
    () => list.filter((pr) => canUserApproveStep(user, pr.status)).length,
    [list, user]
  );

  const filtered = useMemo(() => {
    return list.filter((pr) => {
      if (tab === "my_action") return canUserApproveStep(user, pr.status);
      if (tab === "approved") return pr.status === "approved";
      if (tab === "rejected") return pr.status === "rejected";
      return true;
    });
  }, [list, tab, user]);

  const handleDecision = async (
    pr: ProcurementRequest,
    decision: "approved" | "rejected"
  ) => {
    if (!user) return;
    if (
      decision === "rejected" &&
      !comments[pr.id]?.trim() &&
      !window.confirm("ต้องการตีกลับโดยไม่ระบุหมายเหตุเพิ่มเติมใช่หรือไม่?")
    ) {
      return;
    }
    setBusyId(pr.id);
    try {
      const updated = await actOnProcurement(
        pr,
        decision,
        comments[pr.id] || "",
        user
      );
      setList((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      setComments((prev) => ({ ...prev, [pr.id]: "" }));
    } finally {
      setBusyId(null);
    }
  };

  const handleResubmit = async (pr: ProcurementRequest) => {
    if (!user) return;
    setBusyId(pr.id);
    try {
      const updated = await resubmitProcurement(
        pr,
        {
          subject: pr.subject,
          reason: pr.reason,
          budgetSource: pr.budgetSource,
        },
        user
      );
      setList((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-stone-900 flex items-center gap-2">
              <ShoppingCart className="w-6 h-6 text-kku-600" />
              ระบบขออนุมัติจัดซื้อ/จัดจ้าง (3 ระดับ) &amp; พิมพ์บันทึกข้อความ
            </h1>
            <p className="text-sm text-stone-600 mt-0.5">
              สายงานอนุมัติ: หัวหน้าพัสดุ/ผอ.กองฯ → เจ้าหน้าที่พัสดุ → เจ้าหน้าที่การเงิน (พิมพ์ใบจัดหา PDF ตามระเบียบสารบรรณ มข.)
            </p>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-surface-200 overflow-x-auto">
          {(
            [
              { id: "all", label: `ทั้งหมด (${list.length})` },
              {
                id: "my_action",
                label: `รออนุมัติที่ฉันต้องจัดการ (${myActionCount})`,
              },
              {
                id: "approved",
                label: `อนุมัติครบแล้ว (${
                  list.filter((p) => p.status === "approved").length
                })`,
              },
              {
                id: "rejected",
                label: `ตีกลับ (${
                  list.filter((p) => p.status === "rejected").length
                })`,
              },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                tab === t.id
                  ? "bg-kku-600 text-white"
                  : "text-stone-600 hover:bg-surface-100"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* List */}
        {loading ? (
          <div className="bg-white rounded-xl border border-surface-200 p-10 text-center text-sm text-stone-500">
            กำลังโหลดรายการใบขอจัดหา...
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-xl border border-surface-200 p-10 text-center space-y-2">
            <p className="text-sm font-medium text-stone-600">
              ไม่มีใบขอจัดหาในหมวดนี้
            </p>
            <p className="text-xs text-stone-500">
              ช่างซ่อมสามารถสร้างใบขอจัดหา (PR-69-XXXX) ได้จากหน้ารายละเอียดใบแจ้งซ่อม
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((pr) => {
              const meta = PROCUREMENT_STATUS_META[pr.status];
              const canApprove = canUserApproveStep(user, pr.status);
              const isCreator =
                user?.email.toLowerCase() === pr.createdBy.toLowerCase();

              return (
                <div
                  key={pr.id}
                  className="bg-white rounded-2xl border border-surface-200 p-5 space-y-4 shadow-sm"
                >
                  {/* Top Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-purple-800 bg-purple-50 border border-purple-200 px-2.5 py-0.5 rounded">
                        {pr.prNo}
                      </span>
                      <span
                        className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      <span className="text-xs text-stone-500 bg-surface-100 px-2 py-0.5 rounded">
                        {PROCUREMENT_TYPE_LABELS[pr.type]}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Link
                        href={`/tickets/${pr.ticketId}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-surface-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-surface-100"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        ใบงาน {pr.ticketNo}
                      </Link>
                      <Link
                        href={`/procurements/${pr.id}/print`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 text-white px-3 py-1.5 text-xs font-semibold hover:bg-stone-800"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        พิมพ์บันทึกข้อความ PDF
                      </Link>
                    </div>
                  </div>

                  {/* Subject & Meta */}
                  <div>
                    <h2 className="text-base font-bold text-stone-900">
                      {pr.subject}
                    </h2>
                    <p className="text-xs text-stone-600 mt-1">{pr.reason}</p>
                    <p className="text-xs text-stone-500 mt-1.5">
                      เลขสารบรรณ: <strong>{pr.sarabanPrefix}</strong> • สถานที่:{" "}
                      <strong>{pr.roomLabel}</strong> • ผู้ขอ:{" "}
                      {pr.createdByName} • {formatThaiDateTime(pr.createdAt)}
                    </p>
                  </div>

                  {/* Items Table */}
                  <div className="overflow-x-auto rounded-xl border border-surface-200">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-surface-50 text-stone-600 border-b border-surface-200">
                        <tr>
                          <th className="px-3 py-2 font-semibold">รายการ</th>
                          <th className="px-3 py-2 font-semibold text-right">
                            จำนวน
                          </th>
                          <th className="px-3 py-2 font-semibold text-right">
                            ราคา/หน่วย
                          </th>
                          <th className="px-3 py-2 font-semibold text-right">
                            รวม (บาท)
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-surface-100">
                        {pr.items.map((item, idx) => (
                          <tr key={idx}>
                            <td className="px-3 py-2">
                              <p className="font-medium text-stone-900">
                                {item.name}
                              </p>
                              {item.spec && (
                                <p className="text-[11px] text-stone-500">
                                  {item.spec}
                                </p>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right whitespace-nowrap">
                              {item.qty} {item.unit}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {item.unitPrice.toLocaleString()}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-stone-900">
                              {item.totalPrice.toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-surface-50 border-t border-surface-200 font-bold text-stone-900">
                        <tr>
                          <td colSpan={3} className="px-3 py-2 text-right">
                            รวมเป็นเงินทั้งสิ้น ({numberToThaiBahtText(pr.totalAmount)})
                          </td>
                          <td className="px-3 py-2 text-right text-kku-700">
                            ฿{pr.totalAmount.toLocaleString()}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* 3-Step Approval Progress */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    {STEP_LABELS.map((s) => {
                      const acted = [...pr.approvals]
                        .reverse()
                        .find((a) => a.step === s.step);
                      const isCurrent = meta.stepIndex === s.step;
                      return (
                        <div
                          key={s.step}
                          className={`rounded-xl border p-3 text-xs ${
                            acted?.decision === "approved"
                              ? "bg-emerald-50 border-emerald-200"
                              : acted?.decision === "rejected"
                              ? "bg-rose-50 border-rose-200"
                              : isCurrent
                              ? "bg-amber-50 border-amber-300"
                              : "bg-surface-50 border-surface-200"
                          }`}
                        >
                          <p className="font-bold text-stone-900">{s.title}</p>
                          <p className="text-[11px] text-stone-500">{s.who}</p>
                          {acted ? (
                            <div className="mt-1.5 pt-1.5 border-t border-black/5">
                              <p
                                className={`font-semibold ${
                                  acted.decision === "approved"
                                    ? "text-emerald-800"
                                    : "text-rose-700"
                                }`}
                              >
                                {acted.decision === "approved"
                                  ? "✓ อนุมัติแล้ว"
                                  : "✕ ตีกลับ"}{" "}
                                โดย {acted.actorName}
                              </p>
                              <p className="text-[11px] text-stone-600">
                                {acted.comment}
                              </p>
                              <p className="text-[10px] text-stone-400">
                                {formatThaiDateTime(acted.actedAt)}
                              </p>
                            </div>
                          ) : (
                            <p className="mt-1.5 text-[11px] text-stone-400">
                              {isCurrent ? "● กำลังรอพิจารณา" : "รอลำดับก่อนหน้า"}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Approver Action Bar */}
                  {canApprove && (
                    <div className="pt-3 border-t border-surface-100 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        value={comments[pr.id] ?? ""}
                        onChange={(e) =>
                          setComments((prev) => ({
                            ...prev,
                            [pr.id]: e.target.value,
                          }))
                        }
                        placeholder="ความเห็นผู้อนุมัติ / เหตุผลการตีกลับ..."
                        className="flex-1 rounded-xl border border-surface-200 px-3 py-2 text-xs"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === pr.id}
                          onClick={() => handleDecision(pr, "approved")}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-4 py-2 text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          อนุมัติขั้นตอนนี้
                        </button>
                        <button
                          type="button"
                          disabled={busyId === pr.id}
                          onClick={() => handleDecision(pr, "rejected")}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 text-rose-700 px-3.5 py-2 text-xs font-semibold hover:bg-rose-50 disabled:opacity-60"
                        >
                          <XCircle className="w-4 h-4" />
                          ตีกลับ
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Resubmit button if rejected and user is creator */}
                  {pr.status === "rejected" && isCreator && (
                    <div className="pt-3 border-t border-surface-100 flex items-center justify-between gap-2">
                      <p className="text-xs text-rose-700">
                        ใบขอจัดหานี้ถูกตีกลับ คุณสามารถส่งเข้าคิวอนุมัติลำดับที่ 1 ใหม่อีกครั้งได้
                      </p>
                      <button
                        type="button"
                        disabled={busyId === pr.id}
                        onClick={() => handleResubmit(pr)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-kku-600 text-white px-3.5 py-2 text-xs font-semibold hover:bg-kku-700"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        ส่งขออนุมัติใหม่
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
