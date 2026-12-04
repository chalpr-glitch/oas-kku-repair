"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import {
  formatThaiDateTime,
  formatThaiFullDate,
  numberToThaiBahtText,
  PROCUREMENT_STATUS_META,
  PROCUREMENT_TYPE_LABELS,
} from "@/lib/constants";
import { fetchProcurementById } from "@/lib/phase2-repository";
import type { ProcurementRequest } from "@/types/repair";

export default function PrintProcurementMemoPage() {
  const params = useParams<{ id: string }>();
  const [pr, setPr] = useState<ProcurementRequest | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!params?.id) return;
    fetchProcurementById(params.id)
      .then((res) => setPr(res))
      .finally(() => setLoading(false));
  }, [params?.id]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-stone-500">
        กำลังเตรียมเอกสารบันทึกข้อความ...
      </div>
    );
  }

  if (!pr) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3">
        <p className="text-stone-700 font-medium">ไม่พบข้อมูลใบขอจัดหานี้</p>
        <Link
          href="/procurements"
          className="text-sm text-kku-600 font-semibold hover:underline"
        >
          ← กลับหน้ารายการขอจัดซื้อ/จัดจ้าง
        </Link>
      </div>
    );
  }

  const step1 = [...pr.approvals].reverse().find((a) => a.step === 1);
  const step2 = [...pr.approvals].reverse().find((a) => a.step === 2);
  const step3 = [...pr.approvals].reverse().find((a) => a.step === 3);

  return (
    <div className="min-h-screen bg-stone-200/80 py-6 px-4 print:bg-white print:p-0">
      {/* Toolbar (hidden when printing) */}
      <div className="max-w-[210mm] mx-auto mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href="/procurements"
          className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-stone-300 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50"
        >
          <ArrowLeft className="w-4 h-4" />
          กลับหน้ารายการใบขอจัดหา
        </Link>
        <div className="flex items-center gap-2">
          <span className="text-xs text-stone-600 bg-white border border-stone-300 px-3 py-2 rounded-lg">
            สถานะ: <strong>{PROCUREMENT_STATUS_META[pr.status].label}</strong>
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg bg-kku-600 text-white px-4 py-2 text-xs font-semibold hover:bg-kku-700 shadow-sm"
          >
            <Printer className="w-4 h-4" />
            พิมพ์ / บันทึกเป็น PDF (A4)
          </button>
        </div>
      </div>

      {/* Official A4 Thai Government Memo Sheet */}
      <article className="memo-a4-sheet max-w-[210mm] min-h-[297mm] mx-auto bg-white text-black shadow-lg print:shadow-none px-[20mm] py-[18mm] leading-[1.55]">
        {/* Header: บันทึกข้อความ */}
        <div className="relative flex items-end justify-center pb-3 mb-4 border-b-2 border-black">
          <div className="absolute left-0 bottom-2 text-xs leading-tight text-stone-600">
            <div className="w-12 h-12 border border-stone-400 rounded-full flex items-center justify-center text-[10px] font-bold text-stone-700">
              ตราครุฑ
            </div>
          </div>
          <h1 className="text-[24pt] font-bold tracking-wide leading-none">
            บันทึกข้อความ
          </h1>
          <div className="absolute right-0 bottom-2 text-[10pt] text-stone-600 font-mono">
            {pr.prNo}
          </div>
        </div>

        {/* Official Saraban Fields */}
        <div className="space-y-1.5 text-[14pt] mb-5">
          <div className="flex gap-2">
            <span className="font-bold shrink-0">ส่วนราชการ</span>
            <span>
              สำนักบริการวิชาการ มหาวิทยาลัยขอนแก่น ({pr.departmentMain} —{" "}
              {pr.departmentSub})
            </span>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex gap-2">
              <span className="font-bold shrink-0">ที่</span>
              <span>
                {pr.sarabanPrefix}
                <span className="inline-block w-16 border-b border-dotted border-black ml-1" />
              </span>
            </div>
            <div className="flex gap-2">
              <span className="font-bold shrink-0">วันที่</span>
              <span>{formatThaiFullDate(pr.createdAt)}</span>
            </div>
          </div>
          <div className="flex gap-2 border-b border-black pb-2">
            <span className="font-bold shrink-0">เรื่อง</span>
            <span className="font-semibold">{pr.subject}</span>
          </div>
        </div>

        {/* Salutation & Body */}
        <div className="space-y-3 text-[14pt]">
          <p>
            <span className="font-bold">เรียน</span>{" "}
            ผู้อำนวยการสำนักบริการวิชาการ (ผ่านหัวหน้าพัสดุ / เจ้าหน้าที่พัสดุ / เจ้าหน้าที่การเงิน)
          </p>

          <p className="indent-12 text-justify">
            ด้วยระบบแจ้งซ่อมบำรุง สำนักบริการวิชาการ มหาวิทยาลัยขอนแก่น ได้รับแจ้งเหตุชำรุดตามใบแจ้งซ่อมเลขที่{" "}
            <strong>{pr.ticketNo}</strong> ณ <strong>{pr.roomLabel}</strong> อาคารพิมล กลกิจ ชั้น 5
            จากการเข้าตรวจสอบหน้างานพบความจำเป็นต้องดำเนินการ{" "}
            <strong>{PROCUREMENT_TYPE_LABELS[pr.type]}</strong> เนื่องจาก {pr.reason}
          </p>

          <p className="indent-12 text-justify">
            ในการนี้ จึงใคร่ขออนุมัติดำเนินการจัดซื้อ/จัดจ้างตามรายการประมาณการด้านล่าง
            โดยขอเบิกจ่ายจากงบประมาณ <strong>{pr.budgetSource}</strong>{" "}
            รวมเป็นเงินทั้งสิ้น{" "}
            <strong>
              {pr.totalAmount.toLocaleString("th-TH", {
                minimumFractionDigits: 2,
              })}{" "}
              บาท
            </strong>{" "}
            ({numberToThaiBahtText(pr.totalAmount)}) ดังรายละเอียดต่อไปนี้
          </p>

          {/* Items Table */}
          <table className="w-full border-collapse border border-black text-[13pt] my-4">
            <thead>
              <tr className="bg-stone-100 print:bg-stone-100">
                <th className="border border-black px-2 py-1.5 text-center w-12">
                  ลำดับ
                </th>
                <th className="border border-black px-2 py-1.5 text-left">
                  รายการวัสดุ / รายละเอียดงานซ่อมบำรุง
                </th>
                <th className="border border-black px-2 py-1.5 text-center w-20">
                  จำนวน
                </th>
                <th className="border border-black px-2 py-1.5 text-right w-28">
                  ราคา/หน่วย
                </th>
                <th className="border border-black px-2 py-1.5 text-right w-28">
                  จำนวนเงิน
                </th>
              </tr>
            </thead>
            <tbody>
              {pr.items.map((item, idx) => (
                <tr key={idx}>
                  <td className="border border-black px-2 py-1.5 text-center align-top">
                    {idx + 1}
                  </td>
                  <td className="border border-black px-2 py-1.5 align-top">
                    <div className="font-semibold">{item.name}</div>
                    {item.spec && (
                      <div className="text-[11.5pt] text-stone-700">
                        {item.spec}
                      </div>
                    )}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-center align-top whitespace-nowrap">
                    {item.qty} {item.unit}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-right align-top">
                    {item.unitPrice.toLocaleString("th-TH", {
                      minimumFractionDigits: 2,
                    })}
                  </td>
                  <td className="border border-black px-2 py-1.5 text-right align-top">
                    {item.totalPrice.toLocaleString("th-TH", {
                      minimumFractionDigits: 2,
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-bold bg-stone-50">
                <td
                  colSpan={4}
                  className="border border-black px-2 py-1.5 text-right"
                >
                  รวมเป็นเงินทั้งสิ้น ({numberToThaiBahtText(pr.totalAmount)})
                </td>
                <td className="border border-black px-2 py-1.5 text-right">
                  {pr.totalAmount.toLocaleString("th-TH", {
                    minimumFractionDigits: 2,
                  })}
                </td>
              </tr>
            </tfoot>
          </table>

          {/* Damage Photos (if attached) */}
          {pr.photos.length > 0 && (
            <div className="my-3">
              <p className="font-bold text-[13pt] mb-1.5">
                ภาพถ่ายจุดชำรุดประกอบการพิจารณา:
              </p>
              <div className="grid grid-cols-3 gap-2">
                {pr.photos.slice(0, 3).map((src, idx) => (
                  <div
                    key={idx}
                    className="border border-stone-400 p-1 rounded"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={`ภาพจุดชำรุด ${idx + 1}`}
                      className="w-full h-32 object-cover"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <p className="indent-12">จึงเรียนมาเพื่อโปรดพิจารณาอนุมัติ</p>

          {/* Requester Signature */}
          <div className="grid grid-cols-2 pt-4">
            <div />
            <div className="text-center space-y-1">
              <p>ลงชื่อ..........................................................</p>
              <p>({pr.createdByName})</p>
              <p className="text-[12.5pt]">{pr.createdByPosition}</p>
              <p className="text-[12pt] text-stone-600">ผู้ขอจัดหา / ผู้ตรวจสอบหน้างาน</p>
            </div>
          </div>

          {/* 3-Level Digital Approval Audit Table */}
          <div className="pt-4 mt-4 border-t border-black">
            <p className="font-bold text-[13pt] mb-2">
              ความเห็นและการอนุมัติตามสายงาน (ระบบอิเล็กทรอนิกส์ OAS KKU Repair):
            </p>
            <div className="grid grid-cols-3 gap-3 text-[11.5pt]">
              {[
                {
                  title: "1. หัวหน้าพัสดุ / ผอ.กองฯ",
                  rec: step1,
                  fallbackName: "นายประหยัด สืบเมืองซ้าย",
                },
                {
                  title: "2. เจ้าหน้าที่พัสดุ",
                  rec: step2,
                  fallbackName: "นางประคอง / น.ส.สมยงค์",
                },
                {
                  title: "3. เจ้าหน้าที่การเงิน",
                  rec: step3,
                  fallbackName: "น.ส.กาญจนา / น.ส.วาสนา",
                },
              ].map((col, idx) => (
                <div
                  key={idx}
                  className="border border-stone-500 p-2.5 rounded min-h-[108px] flex flex-col justify-between"
                >
                  <div>
                    <p className="font-bold">{col.title}</p>
                    {col.rec ? (
                      <p className="mt-1">
                        [{col.rec.decision === "approved" ? "✓ อนุมัติ" : "✕ ตีกลับ"}]{" "}
                        {col.rec.comment}
                      </p>
                    ) : (
                      <p className="mt-1 text-stone-500">[ ] รอพิจารณา</p>
                    )}
                  </div>
                  <div className="pt-2 border-t border-dotted border-stone-400 text-[10.5pt]">
                    <p className="font-semibold">
                      {col.rec ? col.rec.actorName : col.fallbackName}
                    </p>
                    <p className="text-stone-600">
                      {col.rec ? formatThaiDateTime(col.rec.actedAt) : "วันที่ ....../....../......"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </article>
    </div>
  );
}
