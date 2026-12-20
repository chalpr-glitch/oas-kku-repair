"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  Phone,
  Plus,
  Printer,
  ShoppingCart,
  Star,
  Trash2,
  User,
  Wrench,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Breadcrumbs } from "@/components/AstryxPrimitives";
import { useAuth } from "@/context/AuthContext";
import {
  CATEGORY_MAP,
  canUserHandleCategory,
  formatThaiDateTime,
  isAdminUser,
  isApprover1User,
  PRIORITY_META,
  STATUS_META,
} from "@/lib/constants";
import {
  fetchTicketById,
  fetchTicketLogs,
  rateRepairTicket,
  updateTicketAssetNumber,
  updateTicketStatus,
  uploadTicketPhoto,
} from "@/lib/repository";
import {
  computeProcurementTotals,
  createStandaloneProcurement,
  fetchInventory,
  normalizeProcurementLineItems,
  withdrawPartForTicket,
} from "@/lib/phase2-repository";
import type {
  InventoryItem,
  ProcurementType,
  ProcurementVatMode,
  RepairTicket,
  TicketLog,
  TicketStatus,
} from "@/types/repair";

export default function TicketDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const justCreated = searchParams.get("created") === "1";
  const { user } = useAuth();

  const [ticket, setTicket] = useState<RepairTicket | null>(null);
  const [logs, setLogs] = useState<TicketLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);

  // Technician form states
  const [actionNote, setActionNote] = useState("");
  const [editAssetNumber, setEditAssetNumber] = useState("");
  const [savingAssetNumber, setSavingAssetNumber] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [afterPhotos, setAfterPhotos] = useState<
    Array<{ file: File; previewUrl: string }>
  >([]);

  // Rating states
  const [ratingScore, setRatingScore] = useState(5);
  const [ratingComment, setRatingComment] = useState("");
  const [ratingSaving, setRatingSaving] = useState(false);

  // Phase 2: Stock withdrawal states
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [selectedInvId, setSelectedInvId] = useState("");
  const [withdrawQty, setWithdrawQty] = useState("1");
  const [withdrawMsg, setWithdrawMsg] = useState<string | null>(null);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);

  // Phase 2: Create Procurement (PR) form states
  const [showPrForm, setShowPrForm] = useState(false);
  const [showPrAdvanced, setShowPrAdvanced] = useState(false);
  const [prType, setPrType] = useState<ProcurementType>("purchase_material");
  const [prMaterialType, setPrMaterialType] = useState("วัสดุไฟฟ้าและอะไหล่");
  const [prNeededDateText, setPrNeededDateText] = useState(() =>
    new Intl.DateTimeFormat("th-TH", {
      month: "long",
      year: "numeric",
    }).format(new Date())
  );
  const [prVatMode, setPrVatMode] = useState<ProcurementVatMode>("none");
  const [prSubject, setPrSubject] = useState("");
  const [prReason, setPrReason] = useState("");
  const [prBudgetSource, setPrBudgetSource] = useState(
    "เงินรายได้สำนักบริการวิชาการ ประจำปีงบประมาณ 2569"
  );
  const [prItems, setPrItems] = useState<
    Array<{
      name: string;
      spec: string;
      qty: number;
      unit: string;
      unitPrice: number;
    }>
  >([{ name: "", spec: "", qty: 1, unit: "รายการ", unitPrice: 0 }]);

  const loadData = async (id: string) => {
    setLoading(true);
    try {
      const [t, l, inv] = await Promise.all([
        fetchTicketById(id),
        fetchTicketLogs(id),
        fetchInventory(),
      ]);
      setTicket(t);
      setLogs(l);
      setInventory(inv);
      if (t) {
        setEditAssetNumber(t.assetNumber || t.asset?.assetCode || "");
        setPrSubject(
          `ขออนุมัติจัดซื้อ/จัดจ้างซ่อมบำรุง ห้อง ${t.location.roomCode} ${t.location.name} (อ้างอิง ${t.ticketNo})`
        );
        setPrReason(t.description?.trim() || t.title);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (params?.id) {
      loadData(params.id);
    }
  }, [params?.id]);

  const canManageAsTech = Boolean(
    ticket && canUserHandleCategory(user, ticket.category)
  );
  const canApproveRepair = Boolean(
    ticket &&
      ticket.status === "pending" &&
      (isApprover1User(user) || isAdminUser(user))
  );
  const isRequester =
    Boolean(user) &&
    Boolean(ticket) &&
    ticket?.requester.email.toLowerCase() === user?.email.toLowerCase();
  const completionNote =
    logs.find((l) => l.toStatus === "completed")?.note ?? null;

  const handleAfterFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).filter(
      (f) => f.type.startsWith("image/") && f.size <= 5 * 1024 * 1024
    );
    const next = files.slice(0, 4 - afterPhotos.length).map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setAfterPhotos((prev) => [...prev, ...next]);
    e.target.value = "";
  };

  const handleTransition = async (nextStatus: TicketStatus) => {
    if (!ticket || !user) return;
    setUpdating(true);
    setActionError(null);
    try {
      const uploadedAfter: string[] = [];
      if (nextStatus === "completed" && afterPhotos.length > 0) {
        for (const item of afterPhotos) {
          const url = await uploadTicketPhoto(ticket.id, "after", item.file);
          uploadedAfter.push(url);
        }
      }

      const updated = await updateTicketStatus(ticket, nextStatus, user, {
        note: actionNote || undefined,
        resolutionNote:
          nextStatus === "completed" ? actionNote || "ดำเนินการซ่อมเรียบร้อย" : undefined,
        photosAfter: uploadedAfter,
      });

      setTicket(updated);
      setActionNote("");
      setAfterPhotos([]);
      const freshLogs = await fetchTicketLogs(ticket.id);
      setLogs(freshLogs);
    } catch (err) {
      console.error("Ticket transition failed:", err);
      setActionError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถบันทึกสถานะใบงานได้ กรุณาลองใหม่อีกครั้ง"
      );
    } finally {
      setUpdating(false);
    }
  };

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket || !user) return;
    setRatingSaving(true);
    try {
      const updated = await rateRepairTicket(
        ticket,
        ratingScore,
        ratingComment,
        user
      );
      setTicket(updated);
      const freshLogs = await fetchTicketLogs(ticket.id);
      setLogs(freshLogs);
    } finally {
      setRatingSaving(false);
    }
  };

  const handleWithdrawPart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket || !user || !selectedInvId) return;
    const item = inventory.find((i) => i.id === selectedInvId);
    if (!item) return;

    setUpdating(true);
    setWithdrawError(null);
    setWithdrawMsg(null);
    try {
      const { updatedTicket, updatedItem, lowStockTriggered } =
        await withdrawPartForTicket(
          ticket,
          item,
          Number(withdrawQty),
          actionNote,
          user
        );
      setTicket(updatedTicket);
      setInventory((prev) =>
        prev.map((i) => (i.id === updatedItem.id ? updatedItem : i))
      );
      const freshLogs = await fetchTicketLogs(ticket.id);
      setLogs(freshLogs);
      setWithdrawQty("1");
      setWithdrawMsg(
        `เบิก ${item.name} สำเร็จ (คงเหลือ ${updatedItem.qtyOnHand} ${item.unit})${
          lowStockTriggered ? " • ส่งแจ้งเตือนสต็อกต่ำให้เจ้าหน้าที่พัสดุแล้ว!" : ""
        }`
      );
    } catch (err) {
      setWithdrawError(
        err instanceof Error ? err.message : "ไม่สามารถเบิกอะไหล่ได้"
      );
    } finally {
      setUpdating(false);
    }
  };

  const createPrForTicket = async (openPrintAfter: boolean) => {
    if (!ticket || !user) return;
    setUpdating(true);
    try {
      const { procurement, updatedTicket } = await createStandaloneProcurement(
        {
          type: prType,
          category: ticket.category,
          subject: prSubject,
          reason: prReason,
          usageFor: prReason,
          materialTypeLabel:
            prMaterialType.trim() ||
            (prType === "hire_contractor" ? "ค่าจ้างเหมา" : "วัสดุไฟฟ้าและอะไหล่"),
          neededDateText: prNeededDateText.trim(),
          vatMode: prVatMode,
          budgetSource: prBudgetSource,
          items: prItems.map((item) => ({
            ...item,
            unitPrice: prVatMode === "blank" ? 0 : item.unitPrice,
          })),
        },
        user,
        ticket
      );
      if (updatedTicket) {
        setTicket(updatedTicket);
      }
      setShowPrForm(false);
      const freshLogs = await fetchTicketLogs(ticket.id);
      setLogs(freshLogs);
      if (openPrintAfter) {
        router.push(`/procurements/${procurement.id}/print`);
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : "ไม่สามารถสร้างใบขอจัดหาได้");
    } finally {
      setUpdating(false);
    }
  };

  const handleCreateProcurement = async (e: React.FormEvent) => {
    e.preventDefault();
    await createPrForTicket(false);
  };

  if (loading) {
    return (
      <AppShell>
        <div className="max-w-3xl mx-auto space-y-4 animate-pulse">
          <div className="h-4 w-48 bg-surface-200 rounded" />
          <div className="bg-white rounded-2xl border border-surface-200 p-6 space-y-4">
            <div className="flex gap-2">
              <div className="h-6 w-24 bg-surface-200 rounded-full" />
              <div className="h-6 w-28 bg-surface-100 rounded-full" />
            </div>
            <div className="h-6 w-2/3 bg-surface-200 rounded" />
            <div className="h-16 w-full bg-surface-100 rounded-xl" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div className="h-14 bg-surface-100 rounded-xl" />
              <div className="h-14 bg-surface-100 rounded-xl" />
            </div>
          </div>
        </div>
      </AppShell>
    );
  }

  if (!ticket) {
    return (
      <AppShell>
        <div className="bg-white rounded-xl border border-surface-200 p-10 text-center space-y-3">
          <p className="text-stone-700 font-medium">ไม่พบข้อมูลใบแจ้งซ่อมนี้</p>
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-sm font-semibold text-kku-600"
          >
            <ArrowLeft className="w-4 h-4" />
            กลับหน้ารายการ
          </Link>
        </div>
      </AppShell>
    );
  }

  const status = STATUS_META[ticket.status];
  const priority = PRIORITY_META[ticket.priority];
  const category = CATEGORY_MAP[ticket.category];

  return (
    <AppShell>
      <div className="max-w-3xl mx-auto space-y-5">
        <Breadcrumbs
          items={[
            { label: "หน้าหลัก", href: "/" },
            { label: `ห้อง ${ticket.location.roomCode}`, href: "/floor-plan" },
            { label: ticket.ticketNo },
          ]}
        />

        {/* Back Header */}
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-stone-900"
          >
            <ArrowLeft className="w-4 h-4" />
            กลับรายการใบแจ้งซ่อม
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/tickets/${ticket.id}/print`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-surface-200 bg-white px-3 py-1 text-xs font-semibold text-stone-700 hover:bg-surface-100 shadow-sm"
            >
              <Printer className="w-3.5 h-3.5 text-kku-600" />
              พิมพ์ใบขออนุมัติแจ้งซ่อม
            </Link>
            <Link
              href={`/tickets/${ticket.id}/print-requisition`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-surface-200 bg-white px-3 py-1 text-xs font-semibold text-stone-700 hover:bg-surface-100 shadow-sm"
            >
              <Package className="w-3.5 h-3.5 text-kku-600" />
              พิมพ์ใบเบิกพัสดุ
            </Link>
            <span className="font-mono text-sm font-bold text-kku-700 bg-kku-50 border border-kku-200 px-3 py-1 rounded-lg">
              {ticket.ticketNo}
            </span>
          </div>
        </div>

        {/* Success banner right after submission */}
        {justCreated && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-start gap-3 text-sm text-emerald-900">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                บันทึกใบแจ้งซ่อม {ticket.ticketNo} เรียบร้อยแล้ว
              </p>
              <p className="text-xs text-emerald-800 mt-0.5">
                ระบบจ่ายงานอัตโนมัติให้{" "}
                <strong>{ticket.assignee?.fullName ?? "เจ้าหน้าที่"}</strong>{" "}
                และส่งแจ้งเตือนไปยัง Webhook (LINE/Email) แล้ว
              </p>
            </div>
          </div>
        )}

        {/* Ticket Overview Card */}
        <div className="bg-white rounded-2xl border border-surface-200 p-5 sm:p-6 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1 rounded-full border ${status.badgeClass}`}
            >
              <span className={`w-2 h-2 rounded-full ${status.dotClass}`} />
              {status.label}
            </span>
            <span
              className={`text-xs font-medium px-2.5 py-1 rounded-full border ${priority.badgeClass}`}
            >
              ความเร่งด่วน: {priority.label}
            </span>
            <span
              className={`text-xs font-medium px-2.5 py-1 rounded-full border ${category.accentClass}`}
            >
              {category.label}
            </span>
          </div>

          <div>
            <h1 className="text-xl font-bold text-stone-900">{ticket.title}</h1>
            <p className="text-sm text-stone-700 mt-2 whitespace-pre-line leading-relaxed">
              {ticket.description}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-surface-100 text-sm">
            <div className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-kku-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-stone-500">สถานที่</p>
                <p className="font-semibold text-stone-900">
                  ห้อง {ticket.location.roomCode} {ticket.location.name}
                </p>
                <p className="text-xs text-stone-500">
                  {ticket.location.building} ชั้น {ticket.location.floor}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-stone-500">วันที่แจ้งซ่อม</p>
                <p className="font-medium text-stone-900">
                  {formatThaiDateTime(ticket.createdAt)}
                </p>
                {ticket.completedAt && (
                  <p className="text-xs text-emerald-700">
                    ปิดงาน: {formatThaiDateTime(ticket.completedAt)}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <User className="w-4 h-4 text-stone-500 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-stone-500">ผู้แจ้งซ่อม</p>
                <p className="font-medium text-stone-900">
                  {ticket.requester.fullName}
                </p>
                <p className="text-xs text-stone-500 inline-flex items-center gap-1">
                  <Phone className="w-3 h-3" />
                  โทร. {ticket.requester.tel} • {ticket.requester.departmentMain}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <Wrench className="w-4 h-4 text-kku-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-xs text-stone-500">ผู้รับผิดชอบ (Auto-Assign)</p>
                <p className="font-semibold text-stone-900">
                  {ticket.assignee?.fullName ?? "รอจ่ายงาน"}
                </p>
                {ticket.assignee && (
                  <p className="text-xs text-stone-500">
                    {ticket.assignee.email} • โทร. {ticket.assignee.tel}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Before Photos */}
          {ticket.photosBefore.length > 0 && (
            <div className="pt-4 border-t border-surface-100">
              <p className="text-xs font-semibold text-stone-600 mb-2">
                รูปถ่ายจุดชำรุด (ก่อนซ่อม)
              </p>
              <div className="flex flex-wrap gap-2.5">
                {ticket.photosBefore.map((src, i) => (
                  <a
                    key={i}
                    href={src}
                    target="_blank"
                    rel="noreferrer"
                    className="w-28 h-28 rounded-xl overflow-hidden border border-surface-200 block"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={src}
                      alt={`รูปก่อนซ่อม ${i + 1}`}
                      width={112}
                      height={112}
                      className="w-full h-full object-cover"
                    />
                  </a>
                ))}
              </div>

            </div>
          )}

          {/* Linked Asset Badge & Technician/Admin Asset Number Editor */}
          {(ticket.asset || ticket.assetNumber || canManageAsTech || isAdminUser(user)) && (
            <div className="pt-3 border-t border-stone-100 space-y-2.5 bg-[#EDF4FF]/70 -mx-5 sm:-mx-6 px-5 sm:px-6 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-[#1E3A8A]">
                  <span className="font-semibold">เลขครุภัณฑ์ / รหัสเครื่อง:</span>{" "}
                  <span className="font-mono font-bold text-[#1E1F24]">
                    {ticket.assetNumber || ticket.asset?.assetCode || "รอช่างตรวจสอบ"}
                  </span>
                  {ticket.asset && (
                    <>
                      {" "}
                      — {ticket.asset.name}
                      {ticket.asset.brandModel && (
                        <span className="text-[#1E40AF]">
                          {" "}
                          ({ticket.asset.brandModel})
                        </span>
                      )}
                    </>
                  )}
                </div>
                {ticket.asset && !ticket.asset.id.startsWith("MANUAL-") && (
                  <Link
                    href={`/assets/${ticket.asset.id}`}
                    className="rounded-full border border-[#DBEAFE] bg-white px-3 py-1 text-xs font-semibold text-[#1E3A8A] hover:bg-stone-50"
                  >
                    ดูประวัติซ่อมเครื่องนี้ →
                  </Link>
                )}
              </div>

              {(canManageAsTech || isAdminUser(user)) && user && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    aria-label="แก้ไขเลขครุภัณฑ์ / รหัสเครื่อง"
                    value={editAssetNumber}
                    onChange={(e) => setEditAssetNumber(e.target.value)}
                    placeholder="กรอก/แก้ไขเลขครุภัณฑ์ เช่น 7440-001-0012/65"
                    className="flex-1 rounded-full border border-[#DBEAFE] bg-white px-3.5 py-1.5 text-xs font-mono text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#222428]"
                  />
                  <button
                    type="button"
                    disabled={savingAssetNumber}
                    onClick={async () => {
                      if (!ticket || !user || savingAssetNumber) return;
                      setSavingAssetNumber(true);
                      setActionError(null);
                      try {
                        const updated = await updateTicketAssetNumber(
                          ticket,
                          editAssetNumber,
                          user
                        );
                        setTicket(updated);
                        const latestLogs = await fetchTicketLogs(ticket.id);
                        setLogs(latestLogs);
                      } catch (err) {
                        setActionError(
                          err instanceof Error
                            ? err.message
                            : "ไม่สามารถบันทึกเลขครุภัณฑ์ได้"
                        );
                      } finally {
                        setSavingAssetNumber(false);
                      }
                    }}
                    className="rounded-full bg-[#222428] text-white px-4 py-1.5 text-xs font-semibold hover:bg-[#1E1F24] disabled:opacity-60 transition-colors shrink-0"
                  >
                    {savingAssetNumber ? "กำลังบันทึก..." : "บันทึกเลขครุภัณฑ์"}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Linked Procurement Badge (if created) */}
          {ticket.procurementId && (
            <div className="pt-3 border-t border-surface-100 flex flex-wrap items-center justify-between gap-2 bg-purple-50/70 -mx-5 sm:-mx-6 px-5 sm:px-6 py-3">
              <div className="text-xs text-purple-950">
                <span className="font-semibold">เอกสารขอจัดซื้อ/จัดจ้างที่เชื่อมโยง:</span>{" "}
                <span className="font-mono font-bold text-purple-800">
                  {ticket.procurementId}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/procurements"
                  className="rounded-lg border border-purple-200 bg-white px-2.5 py-1 text-xs font-semibold text-purple-800 hover:bg-purple-100"
                >
                  ติดตามสถานะอนุมัติ
                </Link>
                <Link
                  href={`/procurements/${ticket.procurementId}/print`}
                  className="inline-flex items-center gap-1 rounded-lg bg-stone-900 text-white px-2.5 py-1 text-xs font-semibold hover:bg-stone-800"
                >
                  <Printer className="w-3.5 h-3.5" />
                  พิมพ์ใบขอจัดหา (A4 / Word)
                </Link>
              </div>
            </div>
          )}

          {/* Used Parts from Stock Room 015 */}
          {ticket.usedParts.length > 0 && (
            <div className="pt-4 border-t border-surface-100 space-y-2">
              <p className="text-xs font-semibold text-stone-700 flex items-center gap-1.5">
                <Package className="w-4 h-4 text-kku-600" />
                อะไหล่ที่เบิกใช้จากคลังห้อง 015 ({ticket.usedParts.length} รายการ)
              </p>
              <div className="rounded-xl border border-surface-200 overflow-hidden">
                <table className="w-full text-xs text-left">
                  <thead className="bg-surface-50 text-stone-600 border-b border-surface-200">
                    <tr>
                      <th className="px-3 py-2 font-semibold">รายการ</th>
                      <th className="px-3 py-2 font-semibold text-right">จำนวน</th>
                      <th className="px-3 py-2 font-semibold text-right">มูลค่า (บาท)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-100">
                    {ticket.usedParts.map((p, idx) => (
                      <tr key={idx}>
                        <td className="px-3 py-2">
                          <span className="font-medium text-stone-900">{p.name}</span>{" "}
                          <span className="font-mono text-[10px] text-stone-400">
                            ({p.sku})
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right">
                          {p.qty} {p.unit}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold">
                          {(p.qty * p.unitPrice).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Resolution Note (from completion log) & After Photos */}
          {(completionNote || ticket.photosAfter.length > 0) && (
            <div className="pt-4 border-t border-surface-100 bg-emerald-50/60 -mx-5 sm:-mx-6 px-5 sm:px-6 py-4 space-y-3">
              <p className="text-xs font-semibold text-emerald-800">
                สรุปผลการดำเนินการซ่อม
              </p>
              {completionNote && (
                <p className="text-sm text-emerald-950">{completionNote}</p>
              )}
              {ticket.photosAfter.length > 0 && (
                <div className="flex flex-wrap gap-2.5">
                  {ticket.photosAfter.map((src, i) => (
                    <a
                      key={i}
                      href={src}
                      target="_blank"
                      rel="noreferrer"
                      className="w-28 h-28 rounded-xl overflow-hidden border border-emerald-200 block"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={src}
                        alt={`รูปหลังซ่อม ${i + 1}`}
                        width={112}
                        height={112}
                        className="w-full h-full object-cover"
                      />
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Requester Cancel Action (allowed by firestore.rules while pending/assigned) */}
        {isRequester &&
          !canManageAsTech &&
          (ticket.status === "pending" || ticket.status === "assigned") && (
            <div className="bg-white rounded-2xl border border-surface-200 p-4 flex items-center justify-between gap-3">
              <p className="text-xs text-stone-600">
                ใบงานนี้ยังไม่เริ่มดำเนินการซ่อม คุณสามารถยกเลิกใบแจ้งซ่อมได้
              </p>
              <button
                type="button"
                disabled={updating}
                onClick={() => {
                  if (window.confirm("ยืนยันการยกเลิกใบแจ้งซ่อมนี้?")) {
                    handleTransition("cancelled");
                  }
                }}
                className="shrink-0 inline-flex items-center gap-1.5 rounded-xl border border-rose-200 text-rose-700 px-3.5 py-2 text-xs font-semibold hover:bg-rose-50 disabled:opacity-60"
              >
                <XCircle className="w-4 h-4" />
                ยกเลิกใบแจ้งซ่อม
              </button>
            </div>
          )}

        {/* Supervisor Approval Panel (นายประหยัด สืบเมืองซ้าย รับทราบ/อนุมัติก่อนจ่ายงานช่าง) */}
        {ticket.status === "pending" && (
          <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-5 space-y-3 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold text-amber-950 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-amber-700" />
                  รอรักษาการผู้อำนวยการกองบริหารงานสำนัก รับทราบและอนุมัติซ่อมก่อนจ่ายงานช่าง
                </h2>
                <p className="text-xs text-amber-800 mt-0.5">
                  เมื่ออนุมัติแล้ว ระบบจะจ่ายงานและแจ้งเตือนไปยังช่างผู้รับผิดชอบในหมวด{" "}
                  <strong>{category.label}</strong> โดยอัตโนมัติ
                </p>
              </div>
            </div>

            {canApproveRepair && (
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => handleTransition("assigned")}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-4 py-2 text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 shadow-sm"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  อนุมัติรับทราบและจ่ายงานช่าง
                </button>
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => {
                    if (window.confirm("ยืนยันไม่อนุมัติ/ยกเลิกใบแจ้งซ่อมนี้?")) {
                      handleTransition("cancelled");
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-white text-rose-700 px-3.5 py-2 text-sm font-medium hover:bg-rose-50 disabled:opacity-60"
                >
                  <XCircle className="w-4 h-4" />
                  ไม่อนุมัติ / ยกเลิก
                </button>
              </div>
            )}
          </div>
        )}

        {/* Technician Action Panel */}
        {canManageAsTech &&
          ticket.status !== "pending" &&
          ticket.status !== "completed" &&
          ticket.status !== "cancelled" && (
            <div className="bg-white rounded-2xl border border-kku-200 p-5 space-y-4 shadow-sm">
              <h2 className="text-base font-bold text-stone-900 flex items-center gap-2">
                <Wrench className="w-4 h-4 text-kku-600" />
                ส่วนจัดการงานสำหรับช่างซ่อมบำรุง
              </h2>

              <div className="space-y-1.5">
                <label
                  htmlFor="tech-note"
                  className="block text-xs font-semibold text-stone-700"
                >
                  บันทึกการตรวจสอบ / รายละเอียดการซ่อม
                </label>
                <textarea
                  id="tech-note"
                  rows={3}
                  value={actionNote}
                  onChange={(e) => setActionNote(e.target.value)}
                  placeholder="ระบุผลการตรวจสอบ อะไหล่ที่ใช้ หรือสาเหตุที่ต้องจัดซื้อ/จ้างช่างภายนอก..."
                  className="w-full rounded-xl border border-surface-200 px-3.5 py-2 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-kku-500"
                />
              </div>

              {(ticket.status === "in_progress" ||
                ticket.status === "approved_procurement") && (
                <div className="space-y-2">
                  <span className="block text-xs font-semibold text-stone-700">
                    แนบรูปถ่ายหลังซ่อมเสร็จ (สำหรับปิดงาน)
                  </span>
                  <div className="flex flex-wrap gap-2.5">
                    {afterPhotos.map((p, idx) => (
                      <div
                        key={p.previewUrl}
                        className="relative w-20 h-20 rounded-xl overflow-hidden border border-surface-200"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.previewUrl}
                          alt="รูปหลังซ่อม"
                          width={80}
                          height={80}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setAfterPhotos((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="absolute top-1 right-1 bg-black/65 text-white p-1 rounded-full"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                    {afterPhotos.length < 4 && (
                      <label className="w-20 h-20 rounded-xl border-2 border-dashed border-surface-200 hover:border-kku-400 flex flex-col items-center justify-center gap-1 cursor-pointer text-stone-500 text-[11px]">
                        <Camera className="w-4 h-4" />
                        รูปหลังซ่อม
                        <input
                          type="file"
                          accept="image/*"
                          multiple
                          onChange={handleAfterFiles}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </div>
              )}

              {actionError && (
                <div
                  role="alert"
                  className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-800 flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{actionError}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                {ticket.status === "assigned" && (
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() => handleTransition("in_progress")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-600 text-white px-4 py-2 text-sm font-semibold hover:bg-amber-700 disabled:opacity-60"
                  >
                    <Wrench className="w-4 h-4" />
                    รับงานและเริ่มซ่อม
                  </button>
                )}

                {(ticket.status === "in_progress" ||
                  ticket.status === "approved_procurement") && (
                  <>
                    <button
                      type="button"
                      disabled={updating}
                      onClick={() => handleTransition("completed")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-4 py-2 text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      บันทึกปิดงานซ่อมเสร็จสิ้น
                    </button>
                    {ticket.status === "in_progress" && !ticket.procurementId && (
                      <button
                        type="button"
                        disabled={updating}
                        onClick={() => setShowPrForm((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-purple-600 text-white px-4 py-2 text-sm font-semibold hover:bg-purple-700 disabled:opacity-60"
                      >
                        <ShoppingCart className="w-4 h-4" />
                        สร้างใบขอจัดซื้อ/จัดจ้าง (PR)
                      </button>
                    )}
                  </>
                )}

                {ticket.status === "waiting_procurement" && (
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() => handleTransition("approved_procurement")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 text-white px-4 py-2 text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    อนุมัติจัดหาแล้ว (พร้อมเข้าซ่อม)
                  </button>
                )}

                <button
                  type="button"
                  disabled={updating}
                  onClick={() => {
                    if (window.confirm("ยืนยันการยกเลิกใบแจ้งซ่อมนี้?")) {
                      handleTransition("cancelled");
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 text-rose-700 px-3.5 py-2 text-sm font-medium hover:bg-rose-50 ml-auto"
                >
                  <XCircle className="w-4 h-4" />
                  ยกเลิกใบงาน
                </button>
              </div>

              {/* Phase 2: เบิกอะไหล่จากคลังห้อง 015 (runTransaction) */}
              {(ticket.status === "in_progress" ||
                ticket.status === "approved_procurement") && (
                <form
                  onSubmit={handleWithdrawPart}
                  className="pt-4 border-t border-surface-200 space-y-2.5"
                >
                  <p className="text-xs font-bold text-stone-800 flex items-center gap-1.5">
                    <Package className="w-4 h-4 text-kku-600" />
                    เบิกอะไหล่จากคลัง Stock ห้อง 015 (ตัดยอดอัตโนมัติ)
                  </p>
                  {withdrawMsg && (
                    <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                      {withdrawMsg}
                    </p>
                  )}
                  {withdrawError && (
                    <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      {withdrawError}
                    </p>
                  )}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <select
                      value={selectedInvId}
                      onChange={(e) => setSelectedInvId(e.target.value)}
                      required
                      className="flex-1 rounded-xl border border-surface-200 bg-white px-3 py-2 text-xs"
                    >
                      <option value="">-- เลือกอะไหล่จากห้อง 015 --</option>
                      {inventory.map((inv) => (
                        <option
                          key={inv.id}
                          value={inv.id}
                          disabled={inv.qtyOnHand <= 0}
                        >
                          [{inv.sku}] {inv.name} (เหลือ {inv.qtyOnHand}{" "}
                          {inv.unit})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={withdrawQty}
                      onChange={(e) => setWithdrawQty(e.target.value)}
                      className="w-24 rounded-xl border border-surface-200 px-3 py-2 text-xs"
                      placeholder="จำนวน"
                    />
                    <button
                      type="submit"
                      disabled={updating || !selectedInvId}
                      className="rounded-xl bg-stone-900 text-white px-4 py-2 text-xs font-semibold hover:bg-stone-800 disabled:opacity-50"
                    >
                      เบิกตัดสต็อก
                    </button>
                  </div>
                </form>
              )}

              {/* Phase 2: ฟอร์มสร้างใบขอจัดซื้อ/จัดจ้าง (PR-69-XXXX) */}
              {showPrForm && (
                <form
                  onSubmit={handleCreateProcurement}
                  className="pt-4 border-t border-purple-200 space-y-3 bg-purple-50/40 -mx-5 px-5 py-4 rounded-b-xl"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-purple-900">
                      สร้างใบขอจัดซื้อ/จัดจ้าง (PR-69-XXXX) ส่งอนุมัติ 3 ระดับ
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowPrForm(false)}
                      className="text-xs text-stone-500 hover:text-stone-800"
                    >
                      ปิด
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      ประเภทการจัดหา
                    </label>
                    <select
                      value={prType}
                      onChange={(e) => {
                        const next = e.target.value as ProcurementType;
                        setPrType(next);
                        setPrMaterialType(
                          next === "hire_contractor"
                            ? "ค่าจ้างเหมา"
                            : "วัสดุไฟฟ้าและอะไหล่"
                        );
                      }}
                      className="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-xs"
                    >
                      <option value="purchase_material">
                        จัดซื้อวัสดุ / อะไหล่
                      </option>
                      <option value="hire_contractor">
                        จ้างเหมาซ่อมบำรุง / ช่างภายนอก
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      เหตุผลความจำเป็น
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={prReason}
                      onChange={(e) => setPrReason(e.target.value)}
                      className="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-xs"
                    />
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => setShowPrAdvanced((v) => !v)}
                      className="text-[11px] font-semibold text-purple-800 hover:underline"
                    >
                      {showPrAdvanced
                        ? "▾ ซ่อนข้อมูลเพิ่มเติมสำหรับพัสดุ (งบประมาณ / VAT / เรื่อง)"
                        : "▸ ข้อมูลเพิ่มเติมสำหรับพัสดุ (กำหนดค่าเริ่มต้นให้แล้ว — คลิกเพื่อแก้ไข)"}
                    </button>
                  </div>

                  {showPrAdvanced && (
                    <div className="space-y-3 rounded-xl border border-purple-200/70 bg-white/70 p-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            หมวดวัสดุ / จ้างเหมา (ในแบบฟอร์ม)
                          </label>
                          <input
                            type="text"
                            value={prMaterialType}
                            onChange={(e) => setPrMaterialType(e.target.value)}
                            className="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-xs"
                            placeholder="วัสดุไฟฟ้าและอะไหล่ / ค่าจ้างเหมา"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            ต้องการใช้วัสดุ/จ้างเหมา วันที่
                          </label>
                          <input
                            type="text"
                            value={prNeededDateText}
                            onChange={(e) => setPrNeededDateText(e.target.value)}
                            className="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-xs"
                            placeholder="เช่น ตุลาคม 2569"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            แหล่งงบประมาณ
                          </label>
                          <input
                            type="text"
                            required
                            value={prBudgetSource}
                            onChange={(e) => setPrBudgetSource(e.target.value)}
                            className="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            ภาษีมูลค่าเพิ่ม (VAT 7%)
                          </label>
                          <select
                            value={prVatMode}
                            onChange={(e) =>
                              setPrVatMode(e.target.value as ProcurementVatMode)
                            }
                            className="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-xs"
                          >
                            <option value="none">ไม่คิด VAT (-)</option>
                            <option value="included">รวม VAT 7% แล้ว (ถอด VAT)</option>
                            <option value="added">บวก VAT 7% เพิ่ม</option>
                            <option value="blank">เว้นช่องราคาว่างให้พัสดุ</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          เรื่อง (สำหรับบันทึกข้อความ)
                        </label>
                        <input
                          type="text"
                          required
                          value={prSubject}
                          onChange={(e) => setPrSubject(e.target.value)}
                          className="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-xs"
                        />
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-stone-700">
                        รายการวัสดุ / ค่าแรงประมาณการ
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPrItems((prev) => [
                            ...prev,
                            {
                              name: "",
                              spec: "",
                              qty: 1,
                              unit: "รายการ",
                              unitPrice: 0,
                            },
                          ])
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-purple-700 hover:text-purple-900"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        เพิ่มแถว
                      </button>
                    </div>

                    {prItems.map((row, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-12 gap-1.5 items-center"
                      >
                        <input
                          type="text"
                          required
                          placeholder="ชื่อรายการ *"
                          value={row.name}
                          onChange={(e) =>
                            setPrItems((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, name: e.target.value } : r
                              )
                            )
                          }
                          className="col-span-5 rounded-lg border border-surface-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          type="number"
                          min={1}
                          required
                          placeholder="จำนวน"
                          value={row.qty}
                          onChange={(e) =>
                            setPrItems((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, qty: Number(e.target.value) }
                                  : r
                              )
                            )
                          }
                          className="col-span-2 rounded-lg border border-surface-200 bg-white px-2 py-1.5 text-xs"
                        />
                        <input
                          type="text"
                          placeholder="หน่วย"
                          value={row.unit}
                          onChange={(e) =>
                            setPrItems((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, unit: e.target.value } : r
                              )
                            )
                          }
                          className="col-span-2 rounded-lg border border-surface-200 bg-white px-2 py-1.5 text-xs"
                        />
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          disabled={prVatMode === "blank"}
                          required={prVatMode !== "blank"}
                          placeholder={prVatMode === "blank" ? "เว้นว่าง" : "ราคา/หน่วย"}
                          value={prVatMode === "blank" ? "" : row.unitPrice}
                          onChange={(e) =>
                            setPrItems((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? { ...r, unitPrice: Number(e.target.value) }
                                  : r
                              )
                            )
                          }
                          className="col-span-2 rounded-lg border border-surface-200 bg-white px-2 py-1.5 text-xs disabled:bg-stone-100"
                        />
                        <button
                          type="button"
                          disabled={prItems.length <= 1}
                          onClick={() =>
                            setPrItems((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="col-span-1 text-stone-400 hover:text-rose-600 disabled:opacity-30 flex justify-center"
                          aria-label="ลบรายการ"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <span className="text-xs font-bold text-purple-900">
                      {prVatMode === "blank"
                        ? "รวมประมาณการ: เว้นช่องราคาให้พัสดุสืบราคา"
                        : `รวมทั้งสิ้น: ฿${computeProcurementTotals(
                            normalizeProcurementLineItems(prItems, prVatMode),
                            prVatMode
                          ).totalAmount.toLocaleString("th-TH", {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}`}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="submit"
                        disabled={updating}
                        className="rounded-xl border border-purple-700 bg-white text-purple-800 px-3.5 py-2 text-xs font-semibold hover:bg-purple-50 disabled:opacity-60"
                      >
                        บันทึกและส่งอนุมัติลำดับที่ 1
                      </button>
                      <button
                        type="button"
                        disabled={updating}
                        onClick={() => createPrForTicket(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-purple-700 text-white px-4 py-2 text-xs font-semibold hover:bg-purple-800 disabled:opacity-60"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        บันทึก &amp; เปิดหน้าพิมพ์
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>
          )}

        {/* Requester Rating Panel */}
        {ticket.status === "completed" && (
          <div className="bg-white rounded-2xl border border-surface-200 p-5 shadow-sm">
            <h2 className="text-base font-bold text-stone-900 mb-3 flex items-center gap-2">
              <Star className="w-4 h-4 text-amber-500" />
              การประเมินความพึงพอใจ
            </h2>

            {ticket.rating ? (
              <div className="space-y-1.5">
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star
                      key={n}
                      className={`w-5 h-5 ${
                        n <= ticket.rating!.score
                          ? "fill-amber-400 text-amber-500"
                          : "text-stone-200"
                      }`}
                    />
                  ))}
                  <span className="text-sm font-semibold text-stone-800 ml-2">
                    {ticket.rating.score} / 5 ดาว
                  </span>
                </div>
                {ticket.rating.comment && (
                  <p className="text-sm text-stone-600">
                    &ldquo;{ticket.rating.comment}&rdquo;
                  </p>
                )}
                <p className="text-xs text-stone-400">
                  ประเมินเมื่อ {formatThaiDateTime(ticket.rating.ratedAt)}
                </p>
              </div>
            ) : isRequester ? (
              <form onSubmit={handleSubmitRating} className="space-y-3">
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setRatingScore(n)}
                      aria-label={`ให้ ${n} ดาว`}
                      className="p-1"
                    >
                      <Star
                        className={`w-7 h-7 transition-colors ${
                          n <= ratingScore
                            ? "fill-amber-400 text-amber-500"
                            : "text-stone-300 hover:text-amber-300"
                        }`}
                      />
                    </button>
                  ))}
                  <span className="text-sm font-medium text-stone-700 ml-2">
                    {ratingScore} ดาว
                  </span>
                </div>
                <input
                  type="text"
                  value={ratingComment}
                  onChange={(e) => setRatingComment(e.target.value)}
                  placeholder="ข้อเสนอแนะเพิ่มเติม (ไม่บังคับ)..."
                  className="w-full rounded-xl border border-surface-200 px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-kku-500"
                />
                <button
                  type="submit"
                  disabled={ratingSaving}
                  className="rounded-xl bg-kku-600 text-white px-4 py-2 text-sm font-semibold hover:bg-kku-700 disabled:opacity-60"
                >
                  {ratingSaving ? "กำลังบันทึก…" : "ส่งคะแนนประเมิน"}
                </button>
              </form>
            ) : (
              <p className="text-sm text-stone-500">
                รอผู้แจ้งซ่อม ({ticket.requester.fullName}) ประเมินความพึงพอใจ
              </p>
            )}
          </div>
        )}

        {/* Timeline Logs */}
        <div className="bg-white rounded-2xl border border-surface-200 p-5 shadow-sm">
          <h2 className="text-base font-bold text-stone-900 mb-4">
            ประวัติการดำเนินการ (Timeline)
          </h2>
          {logs.length === 0 ? (
            <p className="text-sm text-stone-500">ยังไม่มีประวัติบันทึก</p>
          ) : (
            <ol className="relative border-l-2 border-surface-200 ml-2 space-y-4">
              {logs.map((log) => (
                <li key={log.id} className="pl-5 relative">
                  <span className="w-2.5 h-2.5 rounded-full bg-kku-600 absolute -left-[6px] top-1.5 ring-4 ring-white" />
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <p className="text-sm font-semibold text-stone-900">
                      {log.actorName}
                    </p>
                    <time className="text-xs text-stone-400">
                      {formatThaiDateTime(log.createdAt)}
                    </time>
                  </div>
                  <p className="text-sm text-stone-600 mt-0.5">{log.note}</p>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </AppShell>
  );
}
