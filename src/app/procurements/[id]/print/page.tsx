"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Download, FileText, Printer } from "lucide-react";
import {
  formatThaiDateTime,
  formatThaiFullDate,
  PROCUREMENT_STATUS_META,
  resolveOfficialFullName,
} from "@/lib/constants";
import {
  computeProcurementTotals,
  fetchProcurementById,
} from "@/lib/phase2-repository";
import { SEED_USERS } from "@/lib/seed-data";
import type { ProcurementRequest } from "@/types/repair";

function formatMoneyCell(val: number | null | undefined): string {
  if (val === null || val === undefined) return "";
  return val.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function getShortThaiDateSlash(iso?: string): string {
  if (!iso) return ".........../...................../...............";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return ".........../...................../...............";
  }
  const day = d.getDate();
  const month = new Intl.DateTimeFormat("th-TH", { month: "short" }).format(d);
  const year = d.getFullYear() + 543;
  return `${day} / ${month} / ${year}`;
}

export default function PrintProcurementMemoPage() {
  const params = useParams<{ id: string }>();
  const [pr, setPr] = useState<ProcurementRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [showDigitalStamps, setShowDigitalStamps] = useState(false);
  const [downloadingDocx, setDownloadingDocx] = useState(false);
  const autoPrintFired = useRef(false);

  useEffect(() => {
    if (!params?.id) return;
    fetchProcurementById(params.id)
      .then((res) => setPr(res))
      .finally(() => setLoading(false));
  }, [params?.id]);

  useEffect(() => {
    if (!pr || autoPrintFired.current) return;
    if (typeof window === "undefined") return;
    const qs = new URLSearchParams(window.location.search);
    if (qs.get("autoprint") === "1") {
      autoPrintFired.current = true;
      const timer = window.setTimeout(() => {
        window.print();
      }, 350);
      return () => window.clearTimeout(timer);
    }
  }, [pr]);

  const handleDownloadDocx = async () => {
    if (!pr) return;
    setDownloadingDocx(true);
    try {
      const res = await fetch("/api/export-procurement-docx", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ procurement: pr }),
      });
      if (!res.ok) {
        const msg = await res.text();
        throw new Error(msg || "ไม่สามารถสร้างไฟล์ Word (.docx) ได้");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeName =
        pr.prNo && pr.prNo !== "DRAFT" ? pr.prNo : `draft-${Date.now()}`;
      a.download = `ใบขอให้จัดหาพัสดุ_${safeName}.docx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(
        err instanceof Error
          ? err.message
          : "เกิดข้อผิดพลาดในการดาวน์โหลดไฟล์ Word"
      );
    } finally {
      setDownloadingDocx(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-stone-500">
        กำลังเตรียมเอกสารใบขอให้จัดหาพัสดุ/จัดจ้าง...
      </div>
    );
  }

  if (!pr) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-stone-700 font-medium">
          ไม่พบข้อมูลใบขอจัดหานี้ (หากเป็นโหมดพิมพ์ด่วน กรุณากลับไปคีย์รายการใหม่)
        </p>
        <Link
          href="/procurements"
          className="text-sm text-kku-600 font-semibold hover:underline"
        >
          ← กลับหน้ารายการขอจัดซื้อ/จัดจ้าง
        </Link>
      </div>
    );
  }

  const isDraft = pr.id === "draft" || pr.prNo === "DRAFT";
  const vatMode = pr.vatMode ?? "none";
  const isBlankQuote = vatMode === "blank";
  const computed = computeProcurementTotals(pr.items, vatMode);
  const subtotalAmount =
    pr.subtotalAmount !== undefined ? pr.subtotalAmount : computed.subtotalAmount;
  const vatAmount =
    pr.vatAmount !== undefined ? pr.vatAmount : computed.vatAmount;
  const totalAmount = isBlankQuote ? null : pr.totalAmount ?? computed.totalAmount;

  const deptLabel =
    pr.departmentSub && pr.departmentSub.trim() && pr.departmentSub !== "-"
      ? pr.departmentSub.trim()
      : "กองบริหารงานสำนักฯ";
  const tel = pr.requesterTel || "50400";
  const sarabanText = `${pr.sarabanPrefix || "อว 660206.1/"}${pr.docSeq || ""}`;
  const docDateText = pr.docDateText || formatThaiFullDate(pr.createdAt);
  const materialType =
    pr.materialTypeLabel ||
    (pr.type === "hire_contractor" ? "ค่าจ้างเหมา" : "วัสดุ/อะไหล่ซ่อมบำรุง");
  const usageText = pr.usageFor || pr.reason || pr.subject;
  const neededDate = pr.neededDateText || "....................";
  const coSignerName = pr.coSignerName || "นายประหยัด สืบเมืองซ้าย";
  const coSignerPosition =
    pr.coSignerPosition || "รักษาการผู้อำนวยการกองบริหารงานฯ";

  const officialCreatedByName = resolveOfficialFullName(SEED_USERS, {
    email: pr.createdBy,
    fallbackName: pr.createdByName,
  });

  const committee = pr.committeeMembers ?? [];
  const committee1 = committee[0] || officialCreatedByName || "";
  const committee2 = committee[1] || "";
  const committee3 = committee[2] || "";

  const step1 = [...pr.approvals].reverse().find((a) => a.step === 1);
  const step2 = [...pr.approvals].reverse().find((a) => a.step === 2);
  const step3 = [...pr.approvals].reverse().find((a) => a.step === 3);

  const totalDataRows = Math.max(8, pr.items.length);
  const blankRowsCount = Math.max(0, totalDataRows - pr.items.length);

  let mainSeq = 0;

  return (
    <div className="min-h-screen bg-stone-200/80 py-5 px-3 sm:px-4 print:bg-white print:p-0">
      {/* Toolbar (hidden when printing) */}
      <div className="max-w-[210mm] mx-auto mb-3.5 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/procurements"
            className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            <ArrowLeft className="w-4 h-4" />
            กลับหน้ารายการใบขอจัดหา
          </Link>
          {pr.ticketId && (
            <Link
              href={`/tickets/${pr.ticketId}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              <FileText className="w-3.5 h-3.5" />
              ใบงาน {pr.ticketNo}
            </Link>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-stone-700 bg-white border border-stone-300 px-3 py-2 rounded-lg">
            {isDraft ? (
              <strong>โหมดพิมพ์ด่วน (ไม่ได้บันทึกเข้าระบบ)</strong>
            ) : (
              <>
                <span className="font-mono font-bold text-purple-800 mr-1.5">
                  {pr.prNo}
                </span>
                สถานะ: <strong>{PROCUREMENT_STATUS_META[pr.status].label}</strong>
              </>
            )}
          </span>

          {!isDraft && (
            <label className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-stone-300 px-3 py-2 text-xs font-medium text-stone-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showDigitalStamps}
                onChange={(e) => setShowDigitalStamps(e.target.checked)}
                className="rounded border-stone-400"
              />
              แสดงตราอนุมัติจากระบบบนฟอร์ม
            </label>
          )}

          <button
            type="button"
            disabled={downloadingDocx}
            onClick={handleDownloadDocx}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 text-white px-3.5 py-2 text-xs font-semibold hover:bg-sky-800 disabled:opacity-60 shadow-sm"
          >
            <Download className="w-4 h-4" />
            {downloadingDocx ? "กำลังสร้าง .docx..." : "ดาวน์โหลด Word (.docx)"}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-kku-600 text-white px-4 py-2 text-xs font-semibold hover:bg-kku-700 shadow-sm"
          >
            <Printer className="w-4 h-4" />
            พิมพ์ / บันทึก PDF (A4 หน้าเดียว)
          </button>
        </div>
      </div>

      {/* Exact 1-Page Official OAS KKU Procurement Form Sheet */}
      <article className="kku-pr-form-sheet w-full max-w-[210mm] min-h-[296mm] mx-auto bg-white text-black shadow-lg print:shadow-none px-[14mm] py-[9mm] text-[12pt] leading-[1.26]">
        {/* Top Header Row: KKU Emblem + Centered Title */}
        <div className="relative flex items-end justify-center min-h-[68px] mb-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/kku-emblem.gif"
            alt="ตรามหาวิทยาลัยขอนแก่น"
            className="absolute left-0 top-0 w-[38px] h-[68px] object-contain"
          />
          <h1 className="text-[15.5pt] font-bold tracking-wide pb-1">
            ใบขอให้จัดหาพัสดุ/จัดจ้าง
          </h1>
          {!isDraft && (
            <span className="absolute right-0 top-0 text-[9.5pt] text-stone-500 font-mono">
              {pr.prNo}
            </span>
          )}
        </div>

        {/* Saraban Header Lines */}
        <div className="space-y-0.5 mb-1">
          <p>
            <span className="font-bold">ส่วนงาน</span> {deptLabel}{" "}
            สำนักบริการวิชาการ โทร. {tel}
          </p>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p>
              <span className="font-bold">ที่</span> {sarabanText}
            </p>
            <p className="pr-8">
              <span className="font-bold">วันที่</span> {docDateText}
            </p>
          </div>
        </div>

        {/* Section (1) */}
        <div className="space-y-0.5 mb-1.5">
          <p>
            <span className="font-bold">(1) เรื่อง</span>{" "}
            <span className="ml-2">ขอให้จัดหาพัสดุ/จัดจ้าง</span>
          </p>
          <p>
            <span className="font-bold">เรียน</span>{" "}
            <span className="ml-1">
              ผู้อำนวยการสำนักบริการวิชาการ (ผ่านผู้อำนวยการกองบริหารงานสำนักฯ)
            </span>
          </p>
          <p className="indent-10 text-justify leading-[1.25]">
            ด้วยข้าพเจ้ามีความจำเป็นต้องใช้วัสดุ/จ้างเหมา {materialType}{" "}
            สำหรับ {usageText} โดยต้องการใช้วัสดุ/จ้างเหมา วันที่ {neededDate}{" "}
            ดังรายละเอียดต่อไปนี้
          </p>
        </div>

        {/* 7-Column Items Table matching Official OAS Word Form */}
        <table className="w-full border-collapse border border-black text-[11.2pt] leading-[1.18] mb-1.5">
          <thead>
            <tr>
              <th className="border border-black px-1 py-1 text-center font-bold w-[7%]">
                ลำดับ
              </th>
              <th className="border border-black px-1.5 py-1 text-center font-bold w-[42%]">
                รายการ
              </th>
              <th className="border border-black px-1 py-1 text-center font-bold w-[7.5%]">
                จำนวน
              </th>
              <th className="border border-black px-1 py-1 text-center font-bold w-[8.5%]">
                หน่วยนับ
              </th>
              <th className="border border-black px-1 py-1 text-center font-bold w-[12%]">
                ราคาต่อหน่วย
              </th>
              <th className="border border-black px-1 py-1 text-center font-bold w-[11.5%]">
                งบประมาณ
              </th>
              <th className="border border-black px-1 py-1 text-center font-bold w-[11.5%]">
                หมายเหตุ
              </th>
            </tr>
          </thead>
          <tbody>
            {pr.items.map((item, idx) => {
              if (!item.isSubItem) mainSeq += 1;
              const isHeaderOnly =
                item.qty <= 0 && item.unitPrice <= 0 && item.totalPrice <= 0;
              const label = item.spec
                ? `${item.name} (${item.spec})`
                : item.name;

              return (
                <tr key={idx}>
                  <td className="border border-black px-1 py-[2.5px] text-center align-top">
                    {item.isSubItem ? "" : mainSeq}
                  </td>
                  <td
                    className={`border border-black px-1.5 py-[2.5px] align-top ${
                      item.isSubItem ? "pl-3.5 text-[10.5pt]" : ""
                    }`}
                  >
                    {label}
                  </td>
                  <td className="border border-black px-1 py-[2.5px] text-center align-top">
                    {item.qty > 0 ? item.qty : ""}
                  </td>
                  <td className="border border-black px-1 py-[2.5px] text-center align-top">
                    {item.qty > 0 || item.unit ? item.unit : ""}
                  </td>
                  <td className="border border-black px-1 py-[2.5px] text-right align-top">
                    {isBlankQuote || isHeaderOnly || item.unitPrice <= 0
                      ? ""
                      : formatMoneyCell(item.unitPrice)}
                  </td>
                  <td className="border border-black px-1 py-[2.5px] text-right align-top">
                    {isBlankQuote || isHeaderOnly || item.totalPrice <= 0
                      ? ""
                      : formatMoneyCell(item.totalPrice)}
                  </td>
                  <td className="border border-black px-1 py-[2.5px] text-center align-top text-[10pt]">
                    {item.note || ""}
                  </td>
                </tr>
              );
            })}

            {Array.from({ length: blankRowsCount }).map((_, idx) => (
              <tr key={`blank-${idx}`}>
                <td className="border border-black px-1 py-[2.5px] h-[20px]">
                  &nbsp;
                </td>
                <td className="border border-black px-1.5 py-[2.5px]">&nbsp;</td>
                <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
                <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
                <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
                <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
                <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
              </tr>
            ))}

            {/* 3 Summary Rows */}
            <tr>
              <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
              <td className="border border-black px-1.5 py-[2.5px]">
                ราคาก่อนรวมภาษีมูลค่าเพิ่ม
              </td>
              <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
              <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
              <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
              <td className="border border-black px-1 py-[2.5px] text-right">
                {isBlankQuote ? "" : formatMoneyCell(subtotalAmount)}
              </td>
              <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
            </tr>
            <tr>
              <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
              <td className="border border-black px-1.5 py-[2.5px]">
                ภาษีมูลค่าเพิ่ม
              </td>
              <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
              <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
              <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
              <td
                className={`border border-black px-1 py-[2.5px] ${
                  vatMode === "none" ? "text-center" : "text-right"
                }`}
              >
                {isBlankQuote
                  ? ""
                  : vatMode === "none"
                  ? "-"
                  : formatMoneyCell(vatAmount)}
              </td>
              <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
            </tr>
            <tr>
              <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
              <td className="border border-black px-1.5 py-[2.5px] font-bold">
                รวมเป็นเงินทั้งสิ้น
              </td>
              <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
              <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
              <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
              <td className="border border-black px-1 py-[2.5px] text-right font-bold">
                {isBlankQuote ? "" : formatMoneyCell(totalAmount)}
              </td>
              <td className="border border-black px-1 py-[2.5px]">&nbsp;</td>
            </tr>
          </tbody>
        </table>

        {/* Closing + Dual Signer Row */}
        <div className="mb-1.5">
          <p className="indent-10 mb-2">จึงเรียนมาเพื่อโปรดพิจารณา</p>
          <div className="grid grid-cols-12 gap-2 pt-1 text-[11.5pt]">
            <div className="col-span-5 text-center">
              <p className="whitespace-nowrap">
                ลงชื่อ.........................................เจ้าของเรื่อง
              </p>
              <p>({officialCreatedByName})</p>
            </div>
            <div className="col-span-7 text-center">
              <p className="whitespace-nowrap">
                ลงชื่อ...................................... {coSignerPosition}
              </p>
              <p>({coSignerName})</p>
            </div>
          </div>
        </div>

        {/* Horizontal Divider + Section (2) & Inspection Committee */}
        <div className="border-t border-black grid grid-cols-12 text-[11.2pt] leading-[1.24]">
          {/* Left: (2) ความเห็นของผู้อำนวยการบริหารงานสำนักฯ */}
          <div className="col-span-6 border-r border-black pr-2 py-1.5 space-y-0.5">
            <p className="font-bold">
              (2) ความเห็นของผู้อำนวยการบริหารงานสำนักฯ
            </p>
            <p>
              ({" "}
              <span className="font-bold">
                {showDigitalStamps && step1?.decision === "approved" ? "✓" : "\u00A0"}
              </span>{" "}
              ) พิจารณาเห็นชอบ
            </p>
            <p className="pl-5">
              (&nbsp;&nbsp;) เงินแผ่นดิน (ม.ในกำกับ)&nbsp;&nbsp; ({" "}
              <span className="font-bold">
                {showDigitalStamps && step1?.decision === "approved" ? "✓" : "\u00A0"}
              </span>{" "}
              ) เงินรายได้
            </p>
            <p className="pl-5">(&nbsp;&nbsp;) อื่นๆ........................</p>
            <p className="pl-2">
              ({" "}
              <span className="font-bold">
                {showDigitalStamps && step1?.decision === "rejected" ? "✓" : "\u00A0"}
              </span>{" "}
              ) พิจารณาไม่เห็นชอบเพราะ...............................
            </p>
            <div className="pt-1 text-center">
              <p>
                ลงชื่อ{" "}
                {showDigitalStamps && step1
                  ? resolveOfficialFullName(SEED_USERS, {
                      email: step1.actorEmail,
                      fallbackName: step1.actorName,
                    })
                  : ".........................................................."}
              </p>
              <p>ผู้อำนวยการกองบริหารงานสำนักฯ</p>
              <p>
                วันที่{" "}
                {showDigitalStamps && step1
                  ? getShortThaiDateSlash(step1.actedAt)
                  : ".........../...................../..............."}
              </p>
            </div>
          </div>

          {/* Right: คณะกรรมการตรวจรับ */}
          <div className="col-span-6 pl-2.5 py-1.5 space-y-0.5">
            <p className="font-bold text-center">
              คณะกรรมการตรวจรับ ดังรายชื่อต่อไปนี้
            </p>
            <p>คณะกรรมการตรวจรับและคณะกรรมการกำหนดราคากลาง</p>
            <p className="text-[10.8pt]">
              **วงเงินไม่เกิน 100,000 บาท &nbsp; กรรมการ 1 คน
            </p>
            <p className="text-[10.8pt]">
              **วงเงินเกิน 100,000 บาท &nbsp;&nbsp;&nbsp;&nbsp; กรรมการ 3 คน
            </p>
            <div className="pt-1 space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <span>1. {committee1}</span>
                <span className="shrink-0">ประธานกรรมการ</span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span>2. {committee2}</span>
                <span className="shrink-0">กรรมการ</span>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span>3. {committee3}</span>
                <span className="shrink-0">กรรมการ</span>
              </div>
            </div>
          </div>
        </div>

        {/* Horizontal Divider + Sections (3) & (4) */}
        <div className="border-t border-black grid grid-cols-12 text-[11.2pt] leading-[1.24]">
          {/* Left: (3) เจ้าหน้าที่พัสดุ */}
          <div className="col-span-6 pr-2 py-1.5 space-y-0.5">
            <p>
              <span className="font-bold">(3)</span> ที่ อว
              660206................ลงวันที่.......................................
            </p>
            <p>
              <span className="font-bold">เรียน</span>{" "}
              ผู้อำนวยการสำนักบริการวิชาการ
            </p>
            <p className="pl-7">เพื่อตรวจสอบยอดเงินก่อนเสนออนุมัติ</p>
            <p className="pl-7">
              จำนวนเงิน{" "}
              {showDigitalStamps &&
              step2 &&
              !isBlankQuote &&
              totalAmount !== null
                ? `${formatMoneyCell(totalAmount)} บาท`
                : "......................................บาท"}
            </p>
            <div className="pt-2 text-center">
              <p>
                {showDigitalStamps && step2
                  ? `(${resolveOfficialFullName(SEED_USERS, {
                      email: step2.actorEmail,
                      fallbackName: step2.actorName,
                    })})`
                  : "......................................................................"}
              </p>
              <p>เจ้าหน้าที่พัสดุ</p>
              <p>
                {showDigitalStamps && step2
                  ? getShortThaiDateSlash(step2.actedAt)
                  : "............/........................./...................."}
              </p>
            </div>
          </div>

          {/* Right: (4) เจ้าหน้าที่การเงิน */}
          <div className="col-span-6 pl-2.5 py-1.5 space-y-0.5">
            <p>
              <span className="font-bold">(4) เรียน</span>{" "}
              ผู้อำนวยการสำนักบริการวิชาการ
            </p>
            <p className="pl-5">
              ได้ตรวจสอบยอดเงินแล้ว สามารถดำเนินการได้โดยใช้
            </p>
            <p className="pl-5">(&nbsp;&nbsp;) เงินงบประมาณแผ่นดิน</p>
            <p className="pl-5">
              ({" "}
              <span className="font-bold">
                {showDigitalStamps && step3?.decision === "approved" ? "✓" : "\u00A0"}
              </span>{" "}
              ) เงินรายได้
            </p>
            <div className="pt-2 text-center">
              <p>
                {showDigitalStamps && step3
                  ? `(${resolveOfficialFullName(SEED_USERS, {
                      email: step3.actorEmail,
                      fallbackName: step3.actorName,
                    })})`
                  : "......................................................................"}
              </p>
              <p>เจ้าหน้าที่การเงิน</p>
              <p>
                {showDigitalStamps && step3
                  ? getShortThaiDateSlash(step3.actedAt)
                  : "........../........................./..............."}
              </p>
            </div>
          </div>
        </div>

        {/* Horizontal Divider + Bottom-Right Director Budget Approval */}
        <div className="border-t border-black grid grid-cols-12 text-[11.2pt] leading-[1.24] pt-1.5">
          <div className="col-span-6" />
          <div className="col-span-6 pl-2.5 space-y-0.5">
            <p>(&nbsp;&nbsp;&nbsp;) &nbsp;อนุมัติงบประมาณตามเสนอ</p>
            <p>
              (&nbsp;&nbsp;&nbsp;) &nbsp;ไม่อนุมัติ
              เพราะ.......................................................
            </p>
            <div className="pt-2 text-center space-y-0.5">
              <p>............................................................</p>
              <p>(...........................................................)</p>
              <p>วันที่....................................................</p>
            </div>
          </div>
        </div>

        {showDigitalStamps && pr.approvals.length > 0 && (
          <div className="mt-2 pt-1.5 border-t border-dashed border-stone-400 text-[9.5pt] text-stone-600 print:hidden">
            บันทึกการอนุมัติดิจิทัลในระบบ:{" "}
            {pr.approvals
              .map(
                (a) =>
                  `${a.roleLabel} (${a.decision === "approved" ? "อนุมัติ" : "ตีกลับ"}: ${a.actorName} ${formatThaiDateTime(a.actedAt)})`
              )
              .join(" • ")}
          </div>
        )}
      </article>
    </div>
  );
}
