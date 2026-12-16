"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Printer } from "lucide-react";
import { formatThaiFullDate } from "@/lib/constants";

export interface RequisitionRowItem {
  sku: string;
  name: string;
  qty: number;
  unit: string;
  unitPrice: number;
  note?: string;
}

interface RequisitionPrintSheetProps {
  backHref: string;
  backLabel: string;
  docTitle?: string;
  refNo: string;
  dateIso: string;
  departmentLabel: string;
  initialRequesterName: string;
  requesterPosition?: string;
  stockManagerName?: string;
  approverName?: string;
  purposeText: string;
  items: RequisitionRowItem[];
  isSample?: boolean;
}

export function RequisitionPrintSheet({
  backHref,
  backLabel,
  docTitle = "ใบเบิกพัสดุ / อะไหล่ซ่อมบำรุง",
  refNo,
  dateIso,
  departmentLabel,
  initialRequesterName,
  requesterPosition = "",
  stockManagerName = "นางประคอง ศรีจันทร์",
  approverName = "นายประหยัด สืบเมืองซ้าย",
  purposeText,
  items,
  isSample = false,
}: RequisitionPrintSheetProps) {
  const [requesterName, setRequesterName] = useState(initialRequesterName);
  const docDateText = formatThaiFullDate(dateIso);

  const totalRows = Math.max(8, items.length);
  const displayRows: Array<RequisitionRowItem | null> = [
    ...items,
    ...Array.from({ length: Math.max(0, totalRows - items.length) }, () => null),
  ];

  const grandTotal = items.reduce(
    (sum, item) => sum + item.qty * item.unitPrice,
    0
  );

  return (
    <div className="min-h-screen bg-stone-200/80 py-5 px-3 sm:px-4 print:bg-white print:p-0">
      {/* Print Toolbar */}
      <div className="max-w-[210mm] mx-auto mb-3.5 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
        >
          <ArrowLeft className="w-4 h-4" />
          {backLabel}
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          {isSample && (
            <span className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-lg">
              ตัวอย่างใบเบิกพัสดุ (จากคลังห้อง 015)
            </span>
          )}
          <label className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-stone-300 px-2.5 py-1.5 text-xs text-stone-700">
            <span className="font-semibold shrink-0">ชื่อ-สกุลจริงผู้ขอเบิก:</span>
            <input
              type="text"
              value={requesterName}
              onChange={(e) => setRequesterName(e.target.value)}
              placeholder="ระบุชื่อ-สกุลจริง"
              className="w-40 border-b border-stone-300 bg-transparent px-1 py-0.5 text-xs font-semibold text-stone-900 focus:border-kku-600 focus:outline-none"
            />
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

      {/* Official A4 Material Requisition Sheet */}
      <article className="memo-a4-sheet w-full max-w-[210mm] min-h-[296mm] mx-auto bg-white text-black shadow-lg print:shadow-none px-[15mm] py-[10mm] text-[12.5pt] leading-[1.3]">
        {/* Header with KKU Emblem */}
        <div className="relative flex items-end justify-center min-h-[66px] mb-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/kku-emblem.gif"
            alt="ตรามหาวิทยาลัยขอนแก่น"
            className="absolute left-0 top-0 w-[38px] h-[66px] object-contain"
          />
          <div className="text-center">
            <h1 className="text-[16pt] font-bold tracking-wide">
              {docTitle}
            </h1>
            <p className="text-[10.5pt] text-stone-700">
              สำนักบริการวิชาการ มหาวิทยาลัยขอนแก่น (คลังพัสดุห้อง 015)
            </p>
          </div>
          <span className="absolute right-0 top-0 text-[10pt] font-mono font-bold border border-black px-2 py-0.5">
            {refNo}
          </span>
        </div>

        {/* Saraban Lines */}
        <div className="space-y-0.5 mb-2 border-b border-black pb-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p>
              <span className="font-bold">ส่วนงานที่ขอเบิก</span> {departmentLabel}
            </p>
            <p className="pr-4">
              <span className="font-bold">วันที่</span> {docDateText}
            </p>
          </div>
          <p>
            <span className="font-bold">เรื่อง</span> ขอเบิกวัสดุ / อะไหล่ซ่อมบำรุง
          </p>
          <p>
            <span className="font-bold">เรียน</span>{" "}
            รักษาการผู้อำนวยการกองบริหารงานสำนัก (ผ่านเจ้าหน้าที่พัสดุ)
          </p>
        </div>

        <p className="indent-10 text-justify mb-3">
          ข้าพเจ้า{" "}
          <span className="font-bold">
            {requesterName || "................................................"}
          </span>{" "}
          {requesterPosition ? `ตำแหน่ง ${requesterPosition} ` : ""}
          มีความประสงค์ขอเบิกพัสดุ/อะไหล่จากคลัง Stock ห้อง 015 เพื่อใช้สำหรับ{" "}
          <span className="font-bold">{purposeText}</span> ดังรายการต่อไปนี้
        </p>

        {/* Items Table */}
        <table className="w-full border-collapse border border-black text-[11pt] leading-[1.2] mb-4">
          <thead>
            <tr className="bg-stone-50">
              <th className="border border-black px-1.5 py-1.5 text-center font-bold w-[7%]">
                ลำดับ
              </th>
              <th className="border border-black px-1.5 py-1.5 text-center font-bold w-[15%]">
                รหัสพัสดุ
              </th>
              <th className="border border-black px-2 py-1.5 text-center font-bold w-[34%]">
                รายการพัสดุ / อะไหล่
              </th>
              <th className="border border-black px-1.5 py-1.5 text-center font-bold w-[9%]">
                จำนวน
              </th>
              <th className="border border-black px-1.5 py-1.5 text-center font-bold w-[8%]">
                หน่วย
              </th>
              <th className="border border-black px-1.5 py-1.5 text-center font-bold w-[11%]">
                ราคา/หน่วย
              </th>
              <th className="border border-black px-1.5 py-1.5 text-center font-bold w-[11%]">
                จำนวนเงิน
              </th>
              <th className="border border-black px-1.5 py-1.5 text-center font-bold w-[15%]">
                หมายเหตุ
              </th>
            </tr>
          </thead>
          <tbody>
            {displayRows.map((row, idx) => (
              <tr key={idx} className="h-[7.5mm]">
                <td className="border border-black px-1.5 py-1 text-center">
                  {row ? idx + 1 : ""}
                </td>
                <td className="border border-black px-1.5 py-1 text-center font-mono text-[10pt]">
                  {row?.sku || ""}
                </td>
                <td className="border border-black px-2 py-1">
                  {row?.name || ""}
                </td>
                <td className="border border-black px-1.5 py-1 text-center">
                  {row ? row.qty : ""}
                </td>
                <td className="border border-black px-1.5 py-1 text-center">
                  {row?.unit || ""}
                </td>
                <td className="border border-black px-1.5 py-1 text-right">
                  {row
                    ? row.unitPrice.toLocaleString("th-TH", {
                        minimumFractionDigits: 2,
                      })
                    : ""}
                </td>
                <td className="border border-black px-1.5 py-1 text-right">
                  {row
                    ? (row.qty * row.unitPrice).toLocaleString("th-TH", {
                        minimumFractionDigits: 2,
                      })
                    : ""}
                </td>
                <td className="border border-black px-1.5 py-1 text-[10pt]">
                  {row?.note || ""}
                </td>
              </tr>
            ))}
            <tr className="font-bold bg-stone-50">
              <td
                colSpan={6}
                className="border border-black px-2 py-1.5 text-right"
              >
                รวมมูลค่าพัสดุที่เบิกทั้งสิ้น
              </td>
              <td className="border border-black px-1.5 py-1.5 text-right">
                {grandTotal.toLocaleString("th-TH", {
                  minimumFractionDigits: 2,
                })}
              </td>
              <td className="border border-black px-1.5 py-1.5">บาท</td>
            </tr>
          </tbody>
        </table>

        {/* 3 Signature Blocks */}
        <div className="grid grid-cols-3 gap-4 pt-4 text-[11pt] text-center">
          <div className="space-y-6 border border-black/40 p-3">
            <p className="font-bold">1. ผู้ขอเบิกพัสดุ</p>
            <p>ลงชื่อ ..........................................</p>
            <p>
              ({requesterName || "........................................"})
              <br />
              วันที่ {docDateText}
            </p>
          </div>

          <div className="space-y-6 border border-black/40 p-3">
            <p className="font-bold">2. เจ้าหน้าที่พัสดุ (ผู้จ่าย)</p>
            <p>ลงชื่อ ..........................................</p>
            <p>
              ({stockManagerName})
              <br />
              วันที่ ........../................../..........
            </p>
          </div>

          <div className="space-y-6 border border-black/40 p-3">
            <p className="font-bold">3. ผู้อนุมัติสั่งจ่าย</p>
            <p>ลงชื่อ ..........................................</p>
            <p>
              ({approverName})
              <br />
              รักษาการผู้อำนวยการกองบริหารงานสำนัก
            </p>
          </div>
        </div>
      </article>
    </div>
  );
}
