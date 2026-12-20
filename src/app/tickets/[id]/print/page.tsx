"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Image as ImageIcon, Printer } from "lucide-react";
import { CATEGORY_MAP, resolveOfficialFullName } from "@/lib/constants";
import { fetchTicketById, fetchTicketLogs, fetchUsers } from "@/lib/repository";
import { SEED_USERS } from "@/lib/seed-data";
import type { OasUser, RepairTicket, TicketLog } from "@/types/repair";

const THAI_MONTHS = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];

export default function PrintRepairApprovalPage() {
  const params = useParams<{ id: string }>();
  const [ticket, setTicket] = useState<RepairTicket | null>(null);
  const [logs, setLogs] = useState<TicketLog[]>([]);
  const [users, setUsers] = useState<OasUser[]>(SEED_USERS);
  const [customRequesterName, setCustomRequesterName] = useState("");
  const [loading, setLoading] = useState(true);
  const [includePhotosPage, setIncludePhotosPage] = useState(false);

  useEffect(() => {
    if (!params?.id) return;
    let active = true;
    Promise.all([
      fetchTicketById(params.id),
      fetchTicketLogs(params.id),
      fetchUsers(),
    ])
      .then(([t, l, u]) => {
        if (!active) return;
        setTicket(t);
        setLogs(l);
        const list = u.length > 0 ? u : SEED_USERS;
        setUsers(list);
        if (t) {
          setCustomRequesterName(
            resolveOfficialFullName(list, {
              email: t.requester.email,
              lineUserId: t.requester.lineUserId,
              fallbackName: t.requester.fullName,
            })
          );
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
        กำลังเตรียมแบบฟอร์ม ความต้องการ/ซ่อมแซม อุปกรณ์...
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

  const createdDate = new Date(ticket.createdAt);
  const day = Number.isNaN(createdDate.getTime())
    ? ""
    : String(createdDate.getDate());
  const month = Number.isNaN(createdDate.getTime())
    ? ""
    : THAI_MONTHS[createdDate.getMonth()] || "";
  const year = Number.isNaN(createdDate.getTime())
    ? ""
    : String(createdDate.getFullYear() + 543);

  const category = CATEGORY_MAP[ticket.category];
  const subject = `ขอแจ้งซ่อมบำรุง ${category.label} (${ticket.ticketNo})`;
  const recipient = "รักษาการผู้อำนวยการกองบริหารงานสำนัก";
  const requesterName =
    customRequesterName.trim() ||
    resolveOfficialFullName(users, {
      email: ticket.requester.email,
      lineUserId: ticket.requester.lineUserId,
      fallbackName: ticket.requester.fullName,
    });
  const officialAssigneeName = resolveOfficialFullName(users, {
    email: ticket.assignee?.email,
    lineUserId: ticket.assignee?.lineUserId,
    fallbackName: ticket.assignee?.fullName,
  });
  const requesterPosition = ticket.requester.position || "";
  const requesterDivision =
    ticket.requester.departmentSub && ticket.requester.departmentSub !== "-"
      ? ticket.requester.departmentSub
      : ticket.requester.departmentMain || "กองบริหารงานสำนักบริการวิชาการ";

  const approvalLog = [...logs]
    .reverse()
    .find(
      (l) =>
        l.toStatus === "assigned" &&
        (l.actionBy === "praysu@kku.ac.th" || l.note.includes("อนุมัติ"))
    );
  const isApproved =
    Boolean(approvalLog) ||
    (ticket.status !== "pending" && ticket.status !== "cancelled");

  const equipmentLabel = ticket.asset
    ? `${ticket.asset.name} (ห้อง ${ticket.location.roomCode})`
    : ticket.equipmentType
    ? `${ticket.equipmentType} (ห้อง ${ticket.location.roomCode})`
    : `อุปกรณ์/ระบบ ห้อง ${ticket.location.roomCode} ${ticket.location.name}`;
  const assetNumber = ticket.assetNumber || ticket.asset?.assetCode || "-";
  const symptomText = ticket.description?.trim()
    ? `${ticket.title} (${ticket.description.trim()})`
    : ticket.title;

  const firstRow = {
    responsiblePerson: officialAssigneeName || requesterName,
    equipmentName: equipmentLabel,
    assetNumber,
    symptom: symptomText,
  };

  // Keep 8 item rows matching the official OAS A4 PDF form from Borrow_OAS
  const displayRows = [
    firstRow,
    ...Array.from({ length: 7 }, () => ({
      responsiblePerson: "",
      equipmentName: "",
      assetNumber: "",
      symptom: "",
    })),
  ];

  return (
    <div className="min-h-screen bg-stone-200/80 py-5 px-3 sm:px-4 print:bg-white print:p-0">
      <style
        dangerouslySetInnerHTML={{
          __html: `
          .repair-paper { box-sizing: border-box; width: 210mm; min-width: 210mm; min-height: 297mm; padding: 25.5mm 14.5mm 20mm; color: #000; background: #fff; font: 16pt/1.25 "TH Sarabun New", "TH Sarabun PSK", var(--font-sarabun), "Sarabun", serif; }
          .repair-paper * { box-sizing: border-box; }
          .repair-title { border: 0.5pt solid #000; text-align: center; font-weight: bold; line-height: 7mm; }
          .repair-date { text-align: right; padding-right: 11mm; margin-top: 3mm; }
          .repair-body { margin: 5mm 11mm 0; }
          .repair-body p { margin: 0 0 2mm; }
          .repair-requester { margin-top: 5mm !important; text-indent: 13mm; }
          .repair-value { border-bottom: 1px dotted #000; padding: 0 1.5mm; }
          .repair-table { width: calc(100% - 7mm); margin: 7mm 3.5mm 0; border-collapse: collapse; table-layout: fixed; font-size: 14pt; line-height: 1.15; }
          .repair-table th, .repair-table td { border: 0.5pt solid #000; padding: 1mm 1.5mm; overflow-wrap: anywhere; }
          .repair-table th { text-align: center; font-weight: bold; height: 13mm; }
          .repair-table td { height: 7.2mm; vertical-align: top; }
          .repair-signature { margin: 7mm 0 0; text-align: right; padding-right: 25mm; }
          .repair-signature-name { margin-top: 3mm; padding-right: 18mm; font-weight: bold; }
          .repair-approval { border: 0.5pt solid #000; margin: 15mm 3.5mm 0; padding: 1.5mm 9mm 5mm; break-inside: avoid; }
          .repair-approval-title { text-align: center; font-weight: bold; }
          .repair-approval-option { margin-top: 1mm; }
          .repair-approval-sign { text-align: center; margin-top: 2.5mm; }
          .repair-approval-name, .repair-approval-position { text-align: center; margin-top: 1mm; font-weight: bold; }
          @page { size: A4 portrait; margin: 0; }
          @media print {
            .repair-paper { margin: 0 !important; box-shadow: none !important; page-break-after: auto; }
            .repair-table tr { break-inside: avoid; }
          }
        `,
        }}
      />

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
          <label className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-stone-300 px-2.5 py-1.5 text-xs text-stone-700">
            <span className="font-semibold shrink-0">ชื่อ-สกุลจริงผู้แจ้ง:</span>
            <input
              type="text"
              value={customRequesterName}
              onChange={(e) => setCustomRequesterName(e.target.value)}
              placeholder="ระบุชื่อ-สกุลจริง"
              className="w-40 border-b border-stone-300 bg-transparent px-1 py-0.5 text-xs font-semibold text-stone-900 focus:border-kku-600 focus:outline-none"
            />
          </label>
          {ticket.photosBefore && ticket.photosBefore.length > 0 && (
            <button
              type="button"
              onClick={() => setIncludePhotosPage((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                includePhotosPage
                  ? "bg-stone-900 text-white border-stone-900"
                  : "bg-white text-stone-700 border-stone-300 hover:bg-stone-50"
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              {includePhotosPage
                ? "ซ่อนหน้าภาพถ่ายแนบ"
                : `แนบภาพจุดชำรุด (${ticket.photosBefore.length} ภาพ)`}
            </button>
          )}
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

      {/* Exact Official OAS A4 Form matching Borrow_OAS RepairFormModal */}
      <div className="overflow-x-auto print:overflow-visible">
        <div
          id="printable-repair-form"
          className="repair-paper mx-auto shadow-lg select-text"
        >
          <div className="repair-title">แบบฟอร์ม ความต้องการ/ซ่อมแซม อุปกรณ์</div>
          <div className="repair-date">
            วันที่ <span className="repair-value">{day || "........"}</span> เดือน{" "}
            <span className="repair-value">{month || "...................."}</span>{" "}
            พ.ศ. <span className="repair-value">{year || "............"}</span>
          </div>
          <div className="repair-body">
            <p>
              <b>เรื่อง</b> &nbsp;{subject}
            </p>
            <p>
              <b>เรียน</b> {recipient}
            </p>
            <p className="repair-requester">
              <b>ข้าพเจ้า</b>{" "}
              <span className="repair-value">
                {requesterName || "................................"}
              </span>{" "}
              <b>ตำแหน่ง</b>{" "}
              <span className="repair-value">
                {requesterPosition || "................................"}
              </span>
              <br />
              ส่วน{" "}
              <span className="repair-value">
                {requesterDivision || "................................................"}
              </span>{" "}
              มีความประสงค์จะซ่อมแซม/จัดหาทดแทน
            </p>
          </div>

          <table className="repair-table">
            <colgroup>
              <col style={{ width: "7.5%" }} />
              <col style={{ width: "24.5%" }} />
              <col style={{ width: "25%" }} />
              <col style={{ width: "24.5%" }} />
              <col style={{ width: "18.5%" }} />
            </colgroup>
            <thead>
              <tr>
                <th>
                  ลำดับ
                  <br />
                  ที่
                </th>
                <th>ผู้รับผิดชอบ</th>
                <th>อุปกรณ์</th>
                <th>หมายเลขครุภัณฑ์</th>
                <th>
                  รายละเอียด / อาการ
                  <br />
                  ความผิดปกติ
                </th>
              </tr>
            </thead>
            <tbody>
              {displayRows.map((row, idx) => (
                <tr key={idx}>
                  <td style={{ textAlign: "center" }}>
                    {row.equipmentName || row.assetNumber || row.symptom
                      ? `${idx + 1}.`
                      : ""}
                  </td>
                  <td>{row.responsiblePerson}</td>
                  <td style={{ textAlign: "center" }}>{row.equipmentName}</td>
                  <td style={{ textAlign: "center" }}>{row.assetNumber}</td>
                  <td style={{ textAlign: "center" }}>{row.symptom}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="repair-signature">
            <div>
              ลงชื่อ ........................................................ เจ้าหน้าที่ผู้รับผิดชอบ
            </div>
            <div className="repair-signature-name">
              ( {requesterName || "........................................................"} )
            </div>
          </div>

          <div className="repair-approval">
            <div className="repair-approval-title">
              สำหรับผู้อำนวยการกองบริหารงานฯ
            </div>
            <div className="repair-approval-option">
              ({isApproved ? " ✓ " : " \u00A0 "}) อนุมัติ
            </div>
            <div className="repair-approval-option">
              ({ticket.status === "cancelled" ? " ✓ " : " \u00A0 "}) ไม่อนุมัติ{" "}
              ................................................ ................................
            </div>
            <div className="repair-approval-sign">
              ลงชื่อ ........................................................
            </div>
            <div className="repair-approval-name">
              ( นายประหยัด สืบเมืองซ้าย )
            </div>
            <div className="repair-approval-position">
              รักษาการผู้อำนวยการกองบริหารงานสำนัก
            </div>
          </div>
        </div>
      </div>

      {/* Optional Page 2: Evidence Photos Before Repair */}
      {includePhotosPage &&
        ticket.photosBefore &&
        ticket.photosBefore.length > 0 && (
          <div className="overflow-x-auto print:overflow-visible mt-4 print:mt-0">
            <div className="repair-paper mx-auto shadow-lg">
              <div className="repair-title">
                ภาพถ่ายจุดชำรุดประกอบใบขอแจ้งซ่อม ({ticket.ticketNo})
              </div>
              <div className="grid grid-cols-2 gap-4 mt-6">
                {ticket.photosBefore.slice(0, 4).map((url, idx) => (
                  <div
                    key={url}
                    className="border border-black p-2 flex flex-col items-center justify-center"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={`ภาพจุดชำรุด ${idx + 1}`}
                      className="max-h-[85mm] w-auto object-contain"
                    />
                    <span className="mt-2 text-[14pt]">
                      ภาพที่ {idx + 1} — ห้อง {ticket.location.roomCode}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
    </div>
  );
}
