"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import {
  CATEGORY_MAP,
  formatThaiDateTime,
  formatThaiFullDate,
  PRIORITY_META,
  STATUS_META,
} from "@/lib/constants";
import { fetchProcurementById } from "@/lib/phase2-repository";
import { fetchTicketById, fetchTicketLogs } from "@/lib/repository";
import type {
  ProcurementRequest,
  RepairTicket,
  TicketLog,
} from "@/types/repair";

export default function PrintRepairApprovalPage() {
  const params = useParams<{ id: string }>();
  const [ticket, setTicket] = useState<RepairTicket | null>(null);
  const [logs, setLogs] = useState<TicketLog[]>([]);
  const [procurement, setProcurement] = useState<ProcurementRequest | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [showSystemApproval, setShowSystemApproval] = useState(true);

  useEffect(() => {
    if (!params?.id) return;
    let active = true;
    Promise.all([fetchTicketById(params.id), fetchTicketLogs(params.id)])
      .then(async ([t, l]) => {
        if (!active) return;
        setTicket(t);
        setLogs(l);
        if (t?.procurementId) {
          const pr = await fetchProcurementById(t.procurementId);
          if (active) setProcurement(pr);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params?.id]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-stone-500">
        กำลังเตรียมเอกสารใบขออนุมัติแจ้งซ่อม...
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-stone-700 font-medium">ไม่พบข้อมูลใบแจ้งซ่อมนี้</p>
        <Link
          href="/"
          className="text-sm text-kku-600 font-semibold hover:underline"
        >
          ← กลับหน้าหลัก
        </Link>
      </div>
    );
  }

  const category = CATEGORY_MAP[ticket.category];
  const priority = PRIORITY_META[ticket.priority];
  const status = STATUS_META[ticket.status];
  const docDateText = formatThaiFullDate(ticket.createdAt);
  const deptLabel =
    ticket.requester.departmentSub && ticket.requester.departmentSub !== "-"
      ? ticket.requester.departmentSub
      : ticket.requester.departmentMain || "กองบริหารงานสำนัก";
  const approvalLog = [...logs]
    .reverse()
    .find(
      (l) =>
        l.toStatus === "assigned" &&
        (l.actionBy === "praysu@kku.ac.th" ||
          l.note.includes("อนุมัติ"))
    );
  const techCheckNote =
    logs.find((l) => l.toStatus === "in_progress" || l.toStatus === "waiting_procurement")
      ?.note || "-";

  return (
    <div className="min-h-screen bg-stone-200/80 py-5 px-3 sm:px-4 print:bg-white print:p-0">
      {/* Print Toolbar */}
      <div className="max-w-[210mm] mx-auto mb-3.5 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href={`/tickets/${ticket.id}`}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
        >
          <ArrowLeft className="w-4 h-4" />
          กลับใบงาน {ticket.ticketNo}
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-stone-300 px-3 py-2 text-xs font-medium text-stone-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showSystemApproval}
              onChange={(e) => setShowSystemApproval(e.target.checked)}
              className="rounded border-stone-400"
            />
            แสดงประวัติอนุมัติจากระบบ
          </label>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-kku-600 text-white px-4 py-2 text-xs font-semibold hover:bg-kku-700 shadow-sm"
          >
            <Printer className="w-4 h-4" />
            พิมพ์ / บันทึก PDF (A4)
          </button>
        </div>
      </div>

      {/* Official A4 Repair Approval Sheet */}
      <article className="memo-a4-sheet w-full max-w-[210mm] min-h-[296mm] mx-auto bg-white text-black shadow-lg print:shadow-none px-[15mm] py-[10mm] text-[12.5pt] leading-[1.3]">
        {/* Header with KKU Emblem */}
        <div className="relative flex items-end justify-center min-h-[66px] mb-1.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/kku-emblem.gif"
            alt="ตรามหาวิทยาลัยขอนแก่น"
            className="absolute left-0 top-0 w-[38px] h-[66px] object-contain"
          />
          <div className="text-center">
            <h1 className="text-[16pt] font-bold tracking-wide">
              ใบขออนุมัติแจ้งซ่อมบำรุง
            </h1>
            <p className="text-[10.5pt] text-stone-700">
              (เอกสารประกอบการขอจัดหาพัสดุ / จ้างเหมาซ่อมบำรุง)
            </p>
          </div>
          <span className="absolute right-0 top-0 text-[10pt] font-mono font-bold border border-black px-2 py-0.5">
            {ticket.ticketNo}
          </span>
        </div>

        {/* Saraban Info */}
        <div className="space-y-0.5 mb-2 border-b border-black pb-1.5">
          <p>
            <span className="font-bold">ส่วนงาน</span> {deptLabel}{" "}
            สำนักบริการวิชาการ โทร. {ticket.requester.tel || "-"}
          </p>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p>
              <span className="font-bold">ที่</span>{" "}
              {ticket.requester.sarabanPrefix || "อว 660206.1/"}...........
            </p>
            <p className="pr-4">
              <span className="font-bold">วันที่</span> {docDateText}
            </p>
          </div>
          <p>
            <span className="font-bold">เรื่อง</span>{" "}
            ขออนุมัติซ่อมบำรุง / จัดหาอะไหล่และจ้างเหมา (อ้างอิง{" "}
            {ticket.ticketNo})
          </p>
          <p>
            <span className="font-bold">เรียน</span>{" "}
            ผู้อำนวยการสำนักบริการวิชาการ (ผ่านรักษาการผู้อำนวยการกองบริหารงานสำนัก)
          </p>
        </div>

        <p className="indent-10 text-justify mb-2">
          ด้วยผู้แจ้งซ่อมมีความประสงค์ขออนุมัติดำเนินการซ่อมบำรุงครุภัณฑ์/อาคารสถานที่ภายในอาคารพิมล กลกิจ ชั้น 5 สำนักบริการวิชาการ เพื่อให้อยู่ในสภาพพร้อมใช้งาน โดยมีรายละเอียดดังต่อไปนี้
        </p>

        {/* Details Table */}
        <table className="w-full border-collapse border border-black text-[11.5pt] leading-[1.25] mb-3">
          <tbody>
            <tr>
              <td className="border border-black px-2.5 py-1.5 font-bold w-[28%] bg-stone-50">
                เลขที่ใบแจ้งซ่อม
              </td>
              <td className="border border-black px-2.5 py-1.5 font-mono font-bold">
                {ticket.ticketNo} (สถานะ: {status.label} • ความเร่งด่วน: {priority.label})
              </td>
            </tr>
            <tr>
              <td className="border border-black px-2.5 py-1.5 font-bold bg-stone-50">
                ผู้แจ้งซ่อม / ตำแหน่ง
              </td>
              <td className="border border-black px-2.5 py-1.5">
                {ticket.requester.fullName} ({ticket.requester.position || "-"})
              </td>
            </tr>
            <tr>
              <td className="border border-black px-2.5 py-1.5 font-bold bg-stone-50">
                สถานที่ / ห้อง
              </td>
              <td className="border border-black px-2.5 py-1.5">
                ห้อง {ticket.location.roomCode} — {ticket.location.name} ({ticket.location.building} ชั้น {ticket.location.floor})
              </td>
            </tr>
            <tr>
              <td className="border border-black px-2.5 py-1.5 font-bold bg-stone-50">
                หมวดหมู่งานซ่อม
              </td>
              <td className="border border-black px-2.5 py-1.5">
                {category.label}
              </td>
            </tr>
            {ticket.asset && (
              <tr>
                <td className="border border-black px-2.5 py-1.5 font-bold bg-stone-50">
                  ครุภัณฑ์ที่ชำรุด
                </td>
                <td className="border border-black px-2.5 py-1.5">
                  {ticket.asset.name} {ticket.asset.brandModel ? `(${ticket.asset.brandModel})` : ""} • รหัส{" "}
                  <span className="font-mono font-bold">{ticket.asset.assetCode}</span>
                </td>
              </tr>
            )}
            <tr>
              <td className="border border-black px-2.5 py-1.5 font-bold bg-stone-50">
                อาการชำรุดที่พบ
              </td>
              <td className="border border-black px-2.5 py-1.5">
                <p className="font-bold">{ticket.title}</p>
                {ticket.description && (
                  <p className="text-[11pt] mt-0.5 whitespace-pre-line">
                    {ticket.description}
                  </p>
                )}
              </td>
            </tr>
            <tr>
              <td className="border border-black px-2.5 py-1.5 font-bold bg-stone-50">
                ผลตรวจเบื้องต้นของช่าง
              </td>
              <td className="border border-black px-2.5 py-1.5">
                {techCheckNote} (ผู้รับผิดชอบ: {ticket.assignee?.fullName ?? "รอจ่ายงาน"})
              </td>
            </tr>
            {procurement && (
              <tr>
                <td className="border border-black px-2.5 py-1.5 font-bold bg-stone-50">
                  เอกสารจัดหาที่แนบคู่
                </td>
                <td className="border border-black px-2.5 py-1.5">
                  ใบขอให้จัดหาพัสดุ/จัดจ้าง เลขที่ <span className="font-mono font-bold">{procurement.prNo}</span> • วงเงินประมาณการ{" "}
                  <strong>{procurement.totalAmount.toLocaleString("th-TH", { minimumFractionDigits: 2 })} บาท</strong>
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Photos Before (Evidence for Procurement Attachment) */}
        <div className="mb-3">
          <p className="font-bold text-[11.5pt] mb-1.5">
            ภาพถ่ายจุดชำรุดประกอบการพิจารณา ({ticket.photosBefore?.length ?? 0} ภาพ):
          </p>
          {ticket.photosBefore && ticket.photosBefore.length > 0 ? (
            <div className="grid grid-cols-2 gap-2.5">
              {ticket.photosBefore.slice(0, 4).map((url, idx) => (
                <div
                  key={url}
                  className="border border-black/40 p-1 flex flex-col items-center justify-center bg-stone-50"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={`ภาพจุดชำรุด ${idx + 1}`}
                    className="max-h-[42mm] w-auto object-contain"
                  />
                  <span className="text-[9.5pt] text-stone-600 mt-0.5">
                    ภาพที่ {idx + 1} (ก่อนซ่อม)
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="border border-dashed border-stone-400 py-4 text-center text-[10.5pt] text-stone-500">
              (ไม่มีภาพถ่ายแนบในระบบ)
            </div>
          )}
        </div>

        {/* Signatures Grid */}
        <div className="grid grid-cols-2 gap-6 pt-3 text-[11.5pt]">
          <div className="text-center space-y-5">
            <p className="font-bold">ผู้แจ้งซ่อม / ผู้ขออนุมัติ</p>
            <p>ลงชื่อ ......................................................</p>
            <p className="text-[11pt]">
              ({ticket.requester.fullName})
              <br />
              วันที่ {formatThaiFullDate(ticket.createdAt)}
            </p>
          </div>

          <div className="text-center space-y-5">
            <p className="font-bold">ช่างผู้ตรวจสอบ / ผู้รับผิดชอบ</p>
            <p>ลงชื่อ ......................................................</p>
            <p className="text-[11pt]">
              ({ticket.assignee?.fullName || "..................................................."})
              <br />
              วันที่ {ticket.assignedAt ? formatThaiFullDate(ticket.assignedAt) : "....................................."}
            </p>
          </div>
        </div>

        {/* Supervisor Approval Box */}
        <div className="mt-5 border border-black p-3 text-[11.5pt]">
          <p className="font-bold mb-1">
            ความเห็นรักษาการผู้อำนวยการกองบริหารงานสำนัก / ผู้อนุมัติ:
          </p>
          {showSystemApproval && approvalLog ? (
            <div className="text-[10.5pt] bg-stone-50 border border-stone-300 px-3 py-1.5 mb-2">
              ✓ <strong>อนุมัติรับทราบและจ่ายงานผ่านระบบแล้ว</strong> โดย{" "}
              {approvalLog.actorName} เมื่อ {formatThaiDateTime(approvalLog.createdAt)}
            </div>
          ) : (
            <div className="flex items-center gap-6 my-2 text-[11pt]">
              <span>[ &nbsp; ] อนุมัติให้ดำเนินการซ่อม / จัดหา</span>
              <span>[ &nbsp; ] ไม่อนุมัติ / ชะลอการดำเนินการ</span>
            </div>
          )}
          <div className="flex justify-end pt-4 pr-6 text-center">
            <div>
              <p>ลงชื่อ ..................................................................</p>
              <p className="mt-1">(นายประหยัด สืบเมืองซ้าย)</p>
              <p className="text-[10.5pt]">
                รักษาการผู้อำนวยการกองบริหารงานสำนัก
              </p>
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
