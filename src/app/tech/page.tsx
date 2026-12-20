"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Cpu,
  ExternalLink,
  Inbox,
  MapPin,
  Package,
  Phone,
  Play,
  Printer,
  RefreshCw,
  Search,
  ShoppingCart,
  User,
  Wrench,
  X,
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
import {
  createStandaloneProcurement,
  fetchInventory,
  withdrawPartForTicket,
} from "@/lib/phase2-repository";
import {
  fetchTickets,
  updateTicketAssetNumber,
  updateTicketStatus,
} from "@/lib/repository";
import type {
  InventoryItem,
  ProcurementType,
  RepairTicket,
  TicketStatus,
} from "@/types/repair";

type TechFilter =
  | "active"
  | "assigned"
  | "in_progress"
  | "waiting_procurement"
  | "completed";

const TECH_PROGRESS_STEPS = [
  { key: "received", label: "รับเรื่อง" },
  { key: "assigned", label: "มอบหมายช่าง" },
  { key: "in_progress", label: "กำลังซ่อม" },
  { key: "completed", label: "เสร็จสิ้น" },
] as const;

function getTechStepIndex(status: TicketStatus): number {
  switch (status) {
    case "pending":
      return 0;
    case "assigned":
      return 1;
    case "in_progress":
    case "waiting_procurement":
    case "approved_procurement":
      return 2;
    case "completed":
      return 3;
    case "cancelled":
    default:
      return -1;
  }
}

function severityStripeClass(priority: RepairTicket["priority"]): string {
  if (priority === "urgent") return "bg-rose-500";
  if (priority === "high") return "bg-amber-500";
  return "bg-[#222428]/30";
}

export default function TechWorkbenchPage() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<RepairTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<TechFilter>("active");
  const [showAll, setShowAll] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [quickNote, setQuickNote] = useState("");
  const [techAssetNumber, setTechAssetNumber] = useState("");
  const [savingAsset, setSavingAsset] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Quick Stock & Quick PR inline states (keep tech workflow on one screen)
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [quickPanel, setQuickPanel] = useState<"none" | "stock" | "pr">("none");
  const [selectedInvId, setSelectedInvId] = useState("");
  const [withdrawQty, setWithdrawQty] = useState("1");
  const [prType, setPrType] = useState<ProcurementType>("purchase_material");
  const [prItemName, setPrItemName] = useState("");
  const [prItemQty, setPrItemQty] = useState("1");
  const [prItemUnit, setPrItemUnit] = useState("รายการ");
  const [prReason, setPrReason] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const loadTickets = () => {
    setLoading(true);
    Promise.all([fetchTickets(), fetchInventory()])
      .then(([list, inv]) => {
        setTickets(list);
        setInventory(inv);
      })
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

  const counts = useMemo(() => {
    const active = scopedTickets.filter(
      (t) => t.status !== "completed" && t.status !== "cancelled"
    ).length;
    const assigned = scopedTickets.filter(
      (t) => t.status === "assigned" || t.status === "pending"
    ).length;
    const inProgress = scopedTickets.filter(
      (t) => t.status === "in_progress" || t.status === "approved_procurement"
    ).length;
    const waitingPr = scopedTickets.filter(
      (t) => t.status === "waiting_procurement"
    ).length;
    const completed = scopedTickets.filter(
      (t) => t.status === "completed"
    ).length;
    return { active, assigned, inProgress, waitingPr, completed };
  }, [scopedTickets]);

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedTickets.filter((t) => {
      if (filter === "active") {
        if (t.status === "completed" || t.status === "cancelled") return false;
      } else if (filter === "assigned") {
        if (t.status !== "assigned" && t.status !== "pending") return false;
      } else if (filter === "in_progress") {
        if (t.status !== "in_progress" && t.status !== "approved_procurement") {
          return false;
        }
      } else if (t.status !== filter) {
        return false;
      }

      if (!q) return true;
      return (
        t.ticketNo.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.location.roomCode.toLowerCase().includes(q) ||
        t.location.name.toLowerCase().includes(q) ||
        t.requester.fullName.toLowerCase().includes(q) ||
        (t.asset?.assetCode?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [scopedTickets, filter, search]);

  // Keep selected ticket valid on desktop
  useEffect(() => {
    if (filteredTickets.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !filteredTickets.some((t) => t.id === selectedId)) {
      setSelectedId(filteredTickets[0].id);
    }
  }, [filteredTickets, selectedId]);

  const selectedTicket = useMemo(
    () => filteredTickets.find((t) => t.id === selectedId) ?? null,
    [filteredTickets, selectedId]
  );

  useEffect(() => {
    setTechAssetNumber(
      selectedTicket?.assetNumber || selectedTicket?.asset?.assetCode || ""
    );
  }, [selectedTicket?.id, selectedTicket?.assetNumber, selectedTicket?.asset?.assetCode]);

  const handleSaveAssetNumber = async (ticket: RepairTicket) => {
    if (!user || savingAsset) return;
    setSavingAsset(true);
    try {
      const updated = await updateTicketAssetNumber(
        ticket,
        techAssetNumber,
        user
      );
      setTickets((prev) =>
        prev.map((t) => (t.id === updated.id ? updated : t))
      );
      showToast(
        updated.assetNumber
          ? `บันทึกเลขครุภัณฑ์ ${updated.assetNumber} แล้ว`
          : "อัปเดตข้อมูลเลขครุภัณฑ์แล้ว"
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "ไม่สามารถบันทึกเลขครุภัณฑ์ได้"
      );
    } finally {
      setSavingAsset(false);
    }
  };

  const handleSelectRow = (id: string) => {
    setSelectedId(id);
    setQuickNote("");
    setQuickPanel("none");
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileSheetOpen(true);
    }
  };

  const handleQuickWithdraw = async (ticket: RepairTicket, e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedInvId) return;
    const item = inventory.find((i) => i.id === selectedInvId);
    if (!item) return;
    setBusyId(ticket.id);
    try {
      const qty = Math.max(1, Number(withdrawQty) || 1);
      const { updatedTicket, updatedItem } = await withdrawPartForTicket(
        ticket,
        item,
        qty,
        quickNote.trim(),
        user
      );
      setTickets((prev) =>
        prev.map((t) => (t.id === updatedTicket.id ? updatedTicket : t))
      );
      setInventory((prev) =>
        prev.map((inv) => (inv.id === updatedItem.id ? updatedItem : inv))
      );
      setSelectedInvId("");
      setWithdrawQty("1");
      setQuickPanel("none");
      showToast(`เบิก ${item.name} (${qty} ${item.unit}) ให้ ${ticket.ticketNo} แล้ว`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "ไม่สามารถเบิกอะไหล่ได้");
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickPr = async (ticket: RepairTicket, e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !prItemName.trim()) return;
    setBusyId(ticket.id);
    try {
      const neededDateText = new Intl.DateTimeFormat("th-TH", {
        month: "long",
        year: "numeric",
      }).format(new Date());
      const { procurement, updatedTicket } = await createStandaloneProcurement(
        {
          type: prType,
          category: ticket.category,
          subject: `ขออนุมัติจัดซื้อ/จัดจ้างซ่อมบำรุง ห้อง ${ticket.location.roomCode} ${ticket.location.name} (อ้างอิง ${ticket.ticketNo})`,
          reason: prReason.trim() || ticket.description?.trim() || ticket.title,
          usageFor: prReason.trim() || ticket.title,
          materialTypeLabel:
            prType === "hire_contractor" ? "ค่าจ้างเหมา" : "วัสดุไฟฟ้าและอะไหล่",
          neededDateText,
          vatMode: "none",
          budgetSource: "เงินรายได้สำนักบริการวิชาการ ประจำปีงบประมาณ 2569",
          items: [
            {
              name: prItemName.trim(),
              spec: "",
              qty: Math.max(1, Number(prItemQty) || 1),
              unit: prItemUnit.trim() || "รายการ",
              unitPrice: 0,
            },
          ],
        },
        user,
        ticket
      );
      if (updatedTicket) {
        setTickets((prev) =>
          prev.map((t) => (t.id === updatedTicket.id ? updatedTicket : t))
        );
      }
      setPrItemName("");
      setPrItemQty("1");
      setPrReason("");
      setQuickPanel("none");
      showToast(`ส่งขอจัดซื้อ ${procurement.prNo} ให้พัสดุดำเนินการต่อแล้ว`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "ไม่สามารถส่งคำขอจัดซื้อได้");
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickStatus = async (
    ticket: RepairTicket,
    nextStatus: TicketStatus,
    defaultNote: string
  ) => {
    if (!user) return;
    setBusyId(ticket.id);
    try {
      const currentAsset =
        ticket.assetNumber || ticket.asset?.assetCode || "";
      const updated = await updateTicketStatus(ticket, nextStatus, user, {
        note: quickNote.trim() || defaultNote,
        ...(techAssetNumber.trim() !== currentAsset
          ? { assetNumber: techAssetNumber }
          : {}),
      });
      setTickets((prev) =>
        prev.map((t) => (t.id === updated.id ? updated : t))
      );
      setQuickNote("");
      showToast(
        nextStatus === "in_progress"
          ? `รับงาน ${ticket.ticketNo} และเริ่มซ่อมแล้ว`
          : `ปิดงาน ${ticket.ticketNo} เรียบร้อยแล้ว`
      );
      if (nextStatus === "completed") {
        setMobileSheetOpen(false);
      }
    } catch (err) {
      console.error("Quick status update failed:", err);
      showToast(
        err instanceof Error
          ? err.message
          : "ไม่สามารถอัปเดตสถานะได้ กรุณาลองใหม่"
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
            บัญชีปัจจุบันของคุณไม่มีสิทธิ์เข้าถึงคิวงานช่าง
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

  const renderInspector = (ticket: RepairTicket, isSheet = false) => {
    const status = STATUS_META[ticket.status as TicketStatus];
    const priority = PRIORITY_META[ticket.priority];
    const category = CATEGORY_MAP[ticket.category];
    const canAccept = ticket.status === "assigned";
    const canComplete =
      ticket.status === "in_progress" ||
      ticket.status === "approved_procurement";

    return (
      <div className="space-y-4">
        {/* Inspector Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xs font-bold text-kku-700 bg-kku-50 border border-kku-200 px-2.5 py-0.5 rounded-md">
                {ticket.ticketNo}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full border ${status.badgeClass}`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${status.dotClass}`} />
                {status.label}
              </span>
              {ticket.priority !== "normal" && (
                <span
                  className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${priority.badgeClass}`}
                >
                  {priority.label}
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-stone-900 leading-snug">
              {ticket.title}
            </h2>
            <p className="text-[11px] text-stone-500">
              แจ้งเมื่อ {formatThaiDateTime(ticket.createdAt)}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Link
              href={`/tickets/${ticket.id}`}
              className="inline-flex items-center gap-1 rounded-xl border border-surface-200 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-surface-100"
            >
              หน้าเต็ม
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            {isSheet && (
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="ปิดแผงรายละเอียด"
                className="p-1.5 rounded-xl border border-surface-200 text-stone-500 hover:bg-surface-100"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Description */}
        {ticket.description && (
          <div className="rounded-xl bg-surface-50 border border-surface-200 p-3.5 text-xs text-stone-700 leading-relaxed whitespace-pre-line">
            {ticket.description}
          </div>
        )}

        {/* Photos Before Preview */}
        {ticket.photosBefore && ticket.photosBefore.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-stone-500">
              รูปจุดชำรุด ({ticket.photosBefore.length})
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {ticket.photosBefore.map((url, idx) => (
                <a
                  key={url}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 w-20 h-20 rounded-xl overflow-hidden border border-surface-200 hover:opacity-90"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={url}
                    alt={`รูปก่อนซ่อม ${idx + 1}`}
                    width={80}
                    height={80}
                    className="w-full h-full object-cover"
                  />
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Structured Property Rail */}
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-3 border-t border-surface-100 text-xs">
          <div className="rounded-xl border border-surface-200/80 bg-white p-3">
            <dt className="text-[11px] text-stone-500">สถานที่ / ห้อง</dt>
            <dd className="font-semibold text-stone-900 mt-0.5 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-kku-600 shrink-0" />
              <span className="truncate">
                ห้อง {ticket.location.roomCode} — {ticket.location.name}
              </span>
            </dd>
          </div>

          <div className="rounded-xl border border-surface-200/80 bg-white p-3">
            <dt className="text-[11px] text-stone-500">หมวดหมู่งาน</dt>
            <dd className="mt-1">
              <span
                className={`inline-block rounded-md px-2 py-0.5 border text-[11px] font-semibold ${category.accentClass}`}
              >
                {category.label}
              </span>
            </dd>
          </div>

          <div className="rounded-xl border border-surface-200/80 bg-white p-3">
            <dt className="text-[11px] text-stone-500">ผู้แจ้งซ่อม</dt>
            <dd className="font-semibold text-stone-900 mt-0.5 flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-kku-600 shrink-0" />
              <span className="truncate">{ticket.requester.fullName}</span>
            </dd>
            {ticket.requester.tel && ticket.requester.tel !== "-" && (
              <a
                href={`tel:${ticket.requester.tel}`}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-kku-700 hover:underline mt-0.5"
              >
                <Phone className="w-3 h-3" />
                โทร. {ticket.requester.tel}
              </a>
            )}
          </div>

          <div className="rounded-xl border border-surface-200/80 bg-white p-3">
            <dt className="text-[11px] text-stone-500">เลขครุภัณฑ์ / รหัสเครื่อง</dt>
            {ticket.asset ? (
              <dd className="mt-0.5">
                {!ticket.asset.id.startsWith("MANUAL-") ? (
                  <Link
                    href={`/assets/${ticket.asset.id}`}
                    className="inline-flex items-center gap-1 font-mono font-bold text-kku-700 hover:underline"
                  >
                    <Cpu className="w-3.5 h-3.5 shrink-0" />
                    {ticket.assetNumber || ticket.asset.assetCode}
                  </Link>
                ) : (
                  <span className="font-mono font-bold text-stone-800">
                    {ticket.assetNumber || ticket.asset.assetCode}
                  </span>
                )}
                <p className="text-[11px] text-stone-500 truncate">
                  {ticket.asset.name}
                </p>
              </dd>
            ) : ticket.assetNumber ? (
              <dd className="font-mono font-bold text-[#1E1F24] mt-0.5">
                {ticket.assetNumber}
              </dd>
            ) : (
              <dd className="text-stone-400 mt-0.5">รอช่างตรวจสอบ</dd>
            )}
          </div>
        </dl>

        {/* Technician Asset Number Editor (Available at any ticket status) */}
        <div className="rounded-2xl bg-[#EDF4FF]/70 border border-[#DBEAFE] p-3 space-y-1.5">
          <label
            htmlFor={`tech-asset-${ticket.id}-${isSheet ? "sheet" : "pane"}`}
            className="block text-[11px] font-bold text-[#1E3A8A]"
          >
            บันทึก/แก้ไข เลขครุภัณฑ์ / รหัสเครื่อง (สำหรับช่าง)
          </label>
          <div className="flex items-center gap-2">
            <input
              id={`tech-asset-${ticket.id}-${isSheet ? "sheet" : "pane"}`}
              type="text"
              value={techAssetNumber}
              onChange={(e) => setTechAssetNumber(e.target.value)}
              placeholder="กรอกเลขครุภัณฑ์ มข. เช่น 7440-001-0012/65"
              className="flex-1 rounded-full border border-[#DBEAFE] bg-white px-3.5 py-1.5 text-xs font-mono text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#222428]"
            />
            <button
              type="button"
              disabled={savingAsset}
              onClick={() => handleSaveAssetNumber(ticket)}
              className="shrink-0 rounded-full bg-[#222428] text-white px-3.5 py-1.5 text-xs font-semibold hover:bg-[#1E1F24] disabled:opacity-60 transition-colors"
            >
              {savingAsset ? "กำลังบันทึก..." : "บันทึก"}
            </button>
          </div>
        </div>

        {/* 4-Step Progress Stepper */}
        {ticket.status !== "cancelled" && (
          <div className="rounded-2xl bg-[#EDF4FF]/70 border border-[#DBEAFE] px-3 py-3">
            <div className="grid grid-cols-4 gap-1 relative">
              {TECH_PROGRESS_STEPS.map((step, idx) => {
                const currentIdx = getTechStepIndex(ticket.status as TicketStatus);
                const reached = idx <= currentIdx;
                return (
                  <div key={step.key} className="relative flex flex-col items-center text-center">
                    {idx < TECH_PROGRESS_STEPS.length - 1 && (
                      <div
                        className={`absolute top-2.5 left-1/2 w-full h-0.5 ${
                          idx < currentIdx ? "bg-[#222428]" : "bg-[#CBD5E1]"
                        }`}
                        aria-hidden="true"
                      />
                    )}
                    <div
                      className={`relative z-10 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                        reached
                          ? "bg-[#222428] text-white"
                          : "bg-white border-2 border-[#CBD5E1] text-stone-400"
                      }`}
                    >
                      {idx < currentIdx ? "✓" : idx + 1}
                    </div>
                    <span
                      className={`mt-1 text-[10px] leading-tight ${
                        reached ? "font-bold text-[#1E1F24]" : "font-medium text-stone-500"
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Quick Action Console */}
        {(canAccept || canComplete) && (
          <div className="rounded-[24px] bg-[#FDF7DF]/80 border border-[#FEF08A] p-4 space-y-3">
            <p className="text-xs font-bold text-[#1E1F24]">
              ดำเนินการด่วน (อัปเดตสถานะงาน)
            </p>
            <input
              type="text"
              value={quickNote}
              onChange={(e) => setQuickNote(e.target.value)}
              placeholder={
                canAccept
                  ? "บันทึกเพิ่มเติมก่อนเข้าซ่อม (ไม่บังคับ)…"
                  : "สรุปผลการซ่อมก่อนปิดงาน (ไม่บังคับ)…"
              }
              aria-label={
                canAccept
                  ? "บันทึกเพิ่มเติมก่อนเข้าซ่อม"
                  : "สรุปผลการซ่อมก่อนปิดงาน"
              }
              className="w-full rounded-full border border-stone-200 bg-white px-4 py-2 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#222428]"
            />
            <div className="flex flex-wrap items-center gap-2">
              {canAccept && (
                <button
                  type="button"
                  disabled={busyId === ticket.id}
                  onClick={() =>
                    handleQuickStatus(
                      ticket,
                      "in_progress",
                      "ช่างรับงานและเริ่มเข้าตรวจสอบหน้างาน"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#222428] text-white px-4 py-2 text-xs font-semibold hover:bg-[#1E1F24] disabled:opacity-60 shadow-sm transition-colors"
                >
                  <Play className="w-3.5 h-3.5" />
                  {busyId === ticket.id
                    ? "กำลังอัปเดต..."
                    : "รับงาน (เริ่มซ่อม)"}
                </button>
              )}
              {canComplete && (
                <>
                  <button
                    type="button"
                    disabled={busyId === ticket.id}
                    onClick={() =>
                      handleQuickStatus(
                        ticket,
                        "completed",
                        "ดำเนินการซ่อมแซมเรียบร้อยและทดสอบใช้งานปกติ"
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#222428] text-white px-4 py-2 text-xs font-semibold hover:bg-[#1E1F24] disabled:opacity-60 shadow-sm transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {busyId === ticket.id
                      ? "กำลังปิดงาน..."
                      : "ปิดงาน (ซ่อมเสร็จสิ้น)"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setQuickPanel((p) => (p === "stock" ? "none" : "stock"))
                    }
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
                      quickPanel === "stock"
                        ? "bg-[#222428] text-white border-[#222428]"
                        : "bg-white text-[#1E1F24] border-stone-200 hover:bg-[#F3F4F6]"
                    }`}
                  >
                    <Package className="w-3.5 h-3.5" />
                    เบิกอะไหล่
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPrReason(ticket.description?.trim() || ticket.title);
                      setQuickPanel((p) => (p === "pr" ? "none" : "pr"));
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors ${
                      quickPanel === "pr"
                        ? "bg-[#222428] text-white border-[#222428]"
                        : "bg-[#FCEEF2] text-[#9D174D] border-[#FCE7F3] hover:opacity-90"
                    }`}
                  >
                    <ShoppingCart className="w-3.5 h-3.5" />
                    ขอซื้อ/จ้างด่วน
                  </button>
                </>
              )}
              <Link
                href={`/tickets/${ticket.id}/print`}
                className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#1E1F24] hover:bg-[#F3F4F6] transition-colors"
              >
                <Printer className="w-3.5 h-3.5" />
                พิมพ์ใบขออนุมัติ PDF
              </Link>
              <Link
                href={`/tickets/${ticket.id}`}
                className="inline-flex items-center gap-1 rounded-full border border-[#DBEAFE] bg-[#EDF4FF] px-3.5 py-2 text-xs font-semibold text-[#1E3A8A] hover:opacity-90 transition-opacity"
              >
                แนบรูปหลังซ่อม
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {/* Inline Quick Stock Withdrawal */}
            {canComplete && quickPanel === "stock" && (
              <form
                onSubmit={(e) => handleQuickWithdraw(ticket, e)}
                className="pt-3 border-t border-kku-200/80 space-y-2"
              >
                <p className="text-[11px] font-bold text-stone-800">
                  เบิกอะไหล่จากคลังห้อง 015 (ตัดสต็อกทันที)
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={selectedInvId}
                    onChange={(e) => setSelectedInvId(e.target.value)}
                    required
                    aria-label="เลือกอะไหล่จากคลัง 015"
                    className="flex-1 rounded-xl border border-surface-200 bg-white px-3 py-2 text-xs"
                  >
                    <option value="">-- เลือกอะไหล่ --</option>
                    {inventory.map((inv) => (
                      <option
                        key={inv.id}
                        value={inv.id}
                        disabled={inv.qtyOnHand <= 0}
                      >
                        [{inv.sku}] {inv.name} (เหลือ {inv.qtyOnHand} {inv.unit})
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    value={withdrawQty}
                    onChange={(e) => setWithdrawQty(e.target.value)}
                    aria-label="จำนวนที่เบิก"
                    className="w-20 rounded-xl border border-surface-200 bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busyId === ticket.id || !selectedInvId}
                    className="rounded-xl bg-stone-900 text-white px-3.5 py-2 text-xs font-semibold hover:bg-stone-800 disabled:opacity-50"
                  >
                    ยืนยันเบิก
                  </button>
                </div>
              </form>
            )}

            {/* Inline 15-Second Quick PR */}
            {canComplete && quickPanel === "pr" && (
              <form
                onSubmit={(e) => handleQuickPr(ticket, e)}
                className="pt-3 border-t border-purple-200 space-y-2.5 bg-white rounded-xl p-3 border"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-purple-900">
                    ขอจัดซื้อ/จัดจ้างด่วน (พัสดุจะเติมเลขสารบรรณและราคาให้ในขั้นถัดไป)
                  </p>
                  <button
                    type="button"
                    onClick={() => setQuickPanel("none")}
                    className="text-[11px] text-stone-500 hover:text-stone-800"
                  >
                    ปิด
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <select
                    value={prType}
                    onChange={(e) => setPrType(e.target.value as ProcurementType)}
                    aria-label="ประเภทการจัดหา"
                    className="sm:col-span-4 rounded-lg border border-surface-200 bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="purchase_material">จัดซื้อวัสดุ/อะไหล่</option>
                    <option value="hire_contractor">จ้างเหมาช่างภายนอก</option>
                  </select>
                  <input
                    type="text"
                    required
                    value={prItemName}
                    onChange={(e) => setPrItemName(e.target.value)}
                    placeholder="ชื่ออะไหล่ / งานจ้าง เช่น คาปาซิเตอร์ 35uF"
                    className="sm:col-span-5 rounded-lg border border-surface-200 px-2.5 py-2 text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    value={prItemQty}
                    onChange={(e) => setPrItemQty(e.target.value)}
                    aria-label="จำนวน"
                    className="sm:col-span-1 rounded-lg border border-surface-200 px-2 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={prItemUnit}
                    onChange={(e) => setPrItemUnit(e.target.value)}
                    placeholder="หน่วย"
                    className="sm:col-span-2 rounded-lg border border-surface-200 px-2.5 py-2 text-xs"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={prReason}
                    onChange={(e) => setPrReason(e.target.value)}
                    placeholder="เหตุผลความจำเป็น (ไม่กรอกจะใช้หัวข้อใบงาน)"
                    className="flex-1 rounded-lg border border-surface-200 px-2.5 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={busyId === ticket.id || !prItemName.trim()}
                    className="rounded-xl bg-purple-700 text-white px-4 py-2 text-xs font-semibold hover:bg-purple-800 disabled:opacity-50 shrink-0"
                  >
                    ส่งขอจัดซื้อทันที
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <AppShell>
      <div className="space-y-5">
        {/* Header */}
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

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 bg-white border border-surface-200 rounded-xl px-3.5 py-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showAll}
                onChange={(e) => setShowAll(e.target.checked)}
                className="rounded border-stone-300 text-kku-600 focus:ring-kku-500"
              />
              แสดงงานทั้งหมดในสำนักฯ
            </label>
            <button
              type="button"
              onClick={loadTickets}
              className="inline-flex items-center gap-1.5 rounded-xl border border-surface-200 bg-white px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-surface-100"
              title="รีเฟรชคิวงาน"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
              />
              รีเฟรช
            </button>
          </div>
        </div>

        {/* Clickable KPI Filter Tiles — Pastel rounded-[24px] */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {(
            [
              {
                id: "assigned" as TechFilter,
                label: "รอรับงาน",
                count: counts.assigned,
                pastelBg: "bg-[#EDF4FF] border-[#DBEAFE]",
                color: "text-[#1E3A8A]",
                activeRing: "ring-2 ring-[#222428] border-[#222428]",
                icon: Clock,
              },
              {
                id: "in_progress" as TechFilter,
                label: "กำลังซ่อม",
                count: counts.inProgress,
                pastelBg: "bg-[#FDF7DF] border-[#FEF08A]",
                color: "text-[#854D0E]",
                activeRing: "ring-2 ring-[#222428] border-[#222428]",
                icon: Wrench,
              },
              {
                id: "waiting_procurement" as TechFilter,
                label: "รอจัดซื้อ/จัดจ้าง",
                count: counts.waitingPr,
                pastelBg: "bg-[#FCEEF2] border-[#FCE7F3]",
                color: "text-[#9D174D]",
                activeRing: "ring-2 ring-[#222428] border-[#222428]",
                icon: AlertCircle,
              },
              {
                id: "completed" as TechFilter,
                label: "ปิดงานแล้ว",
                count: counts.completed,
                pastelBg: "bg-[#F3F4F6] border-[#E5E7EB]",
                color: "text-[#222428]",
                activeRing: "ring-2 ring-[#222428] border-[#222428]",
                icon: CheckCircle2,
              },
            ] as const
          ).map((tile) => {
            const Icon = tile.icon;
            const active = filter === tile.id;
            return (
              <button
                key={tile.id}
                type="button"
                onClick={() => setFilter(active ? "active" : tile.id)}
                className={`text-left rounded-[24px] border p-4 transition-[border-color,box-shadow] hover:shadow-xs ${
                  tile.pastelBg
                } ${active ? tile.activeRing : ""}`}
              >
                <span
                  className={`text-xs font-semibold flex items-center gap-1.5 ${tile.color}`}
                >
                  <Icon className="w-4 h-4" />
                  {tile.label}
                </span>
                <p className="text-2xl font-bold mt-1 text-[#1E1F24]">
                  {tile.count}
                </p>
              </button>
            );
          })}
        </div>

        {/* Segmented Filter Control + Capsule Search Bar */}
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          <div className="inline-flex items-center gap-1 bg-white p-1 rounded-full border border-stone-200 overflow-x-auto">
            {(
              [
                { id: "active", label: "งานค้าง", count: counts.active },
                { id: "assigned", label: "รอรับงาน", count: counts.assigned },
                {
                  id: "in_progress",
                  label: "กำลังซ่อม",
                  count: counts.inProgress,
                },
                {
                  id: "waiting_procurement",
                  label: "รอจัดซื้อ",
                  count: counts.waitingPr,
                },
                {
                  id: "completed",
                  label: "เสร็จสิ้น",
                  count: counts.completed,
                },
              ] as Array<{ id: TechFilter; label: string; count: number }>
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                  filter === f.id
                    ? "bg-[#222428] text-white shadow-sm"
                    : "text-stone-600 hover:bg-[#F3F4F6]"
                }`}
              >
                {f.label} ({f.count})
              </button>
            ))}
          </div>

          <div className="relative lg:w-72">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ค้นหาเลขใบงาน, ห้อง, อาการ, ครุภัณฑ์…"
              aria-label="ค้นหารายการงานซ่อมในคิว"
              className="w-full rounded-full border border-stone-200 bg-white pl-10 pr-4 py-2 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#222428]"
            />
          </div>
        </div>

        {/* Split-Pane Incident Console */}
        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5 space-y-2.5">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="bg-white rounded-xl border border-surface-200 p-4 space-y-2 animate-pulse"
                >
                  <div className="h-3.5 w-28 bg-surface-200 rounded" />
                  <div className="h-4 w-3/4 bg-surface-100 rounded" />
                  <div className="h-3 w-1/2 bg-surface-100 rounded" />
                </div>
              ))}
            </div>
            <div className="hidden lg:block lg:col-span-7 bg-white rounded-2xl border border-surface-200 p-6 animate-pulse space-y-4">
              <div className="h-5 w-40 bg-surface-200 rounded" />
              <div className="h-6 w-2/3 bg-surface-100 rounded" />
              <div className="h-24 w-full bg-surface-100 rounded-xl" />
            </div>
          </div>
        ) : filteredTickets.length === 0 ? (
          /* Empty State: CenterInsideACard */
          <div className="bg-white rounded-2xl border border-surface-200 p-10 flex flex-col items-center justify-center text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-kku-50 text-kku-600 flex items-center justify-center">
              <Inbox className="w-6 h-6" />
            </div>
            <div className="space-y-1 max-w-sm">
              <h2 className="text-sm font-bold text-stone-900">
                ไม่มีใบงานในสถานะที่เลือก
              </h2>
              <p className="text-xs text-stone-500">
                {search
                  ? "ลองล้างคำค้นหาหรือเปลี่ยนตัวกรองสถานะเพื่อดูรายการอื่น"
                  : !showAll
                  ? "คิวงานที่มอบหมายให้คุณเรียบร้อยแล้ว หรือลองเปิดดูงานทั้งหมดในสำนักฯ"
                  : "ยังไม่มีใบแจ้งซ่อมในสถานะนี้"}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  className="rounded-xl border border-surface-200 px-3.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-surface-100"
                >
                  ล้างคำค้นหา
                </button>
              )}
              {!showAll && (
                <button
                  type="button"
                  onClick={() => setShowAll(true)}
                  className="rounded-xl bg-kku-600 text-white px-4 py-1.5 text-xs font-semibold hover:bg-kku-700"
                >
                  ดูงานทั้งหมดในสำนักฯ
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Pane: Dense Severity-Coded Queue */}
            <div className="lg:col-span-5 space-y-2 max-h-[72vh] overflow-y-auto pr-0.5">
              {filteredTickets.map((ticket) => {
                const status = STATUS_META[ticket.status as TicketStatus];
                const category = CATEGORY_MAP[ticket.category];
                const selected = ticket.id === selectedId;

                return (
                  <button
                    key={ticket.id}
                    type="button"
                    onClick={() => handleSelectRow(ticket.id)}
                    className={`w-full text-left relative overflow-hidden rounded-[24px] border p-4 pl-5 transition-[border-color,background-color,box-shadow] ${
                      selected
                        ? "bg-[#EDF4FF] border-[#222428] ring-1 ring-[#222428] shadow-sm"
                        : "bg-white border-stone-200/80 hover:border-stone-300 hover:shadow-xs"
                    }`}
                  >
                    {/* Left Severity Stripe */}
                    <span
                      className={`absolute left-0 top-0 bottom-0 w-1 ${severityStripeClass(
                        ticket.priority
                      )}`}
                      aria-hidden="true"
                    />

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="font-mono text-[11px] font-bold text-kku-700">
                          {ticket.ticketNo}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full border ${status.badgeClass}`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${status.dotClass}`}
                          />
                          {status.label}
                        </span>
                      </div>
                      <span className="text-[10px] text-stone-400 shrink-0">
                        {formatThaiDateTime(ticket.createdAt)}
                      </span>
                    </div>

                    <p className="font-semibold text-stone-900 text-sm truncate mt-1.5">
                      {ticket.title}
                    </p>

                    <div className="flex items-center justify-between gap-2 mt-2 text-[11px] text-stone-500">
                      <span className="inline-flex items-center gap-1 truncate text-stone-700 font-medium">
                        <MapPin className="w-3 h-3 text-kku-600 shrink-0" />
                        ห้อง {ticket.location.roomCode} {ticket.location.name}
                      </span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 border text-[10px] font-medium ${category.accentClass}`}
                      >
                        {category.shortLabel}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right Pane: Desktop Sticky Inspector */}
            <div className="hidden lg:block lg:col-span-7 sticky top-20 bg-white rounded-2xl border border-surface-200 p-5 shadow-sm">
              {selectedTicket ? (
                renderInspector(selectedTicket, false)
              ) : (
                <div className="py-16 text-center text-sm text-stone-400">
                  เลือกใบงานจากคิวด้านซ้ายเพื่อดูรายละเอียดและดำเนินการ
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Mobile BottomSheet Inspector */}
      {mobileSheetOpen && selectedTicket && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-stone-950/45 backdrop-blur-[1px]"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            className="w-full max-h-[85vh] overflow-y-auto rounded-t-3xl bg-white p-5 pb-8 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-stone-300 mx-auto mb-1" />
            {renderInspector(selectedTicket, true)}
          </div>
        </div>
      )}

      {/* Floating Toast */}
      {toast && (
        <div className="fixed bottom-20 md:bottom-6 right-4 z-50 rounded-xl bg-stone-900 text-white px-4 py-2.5 text-xs font-semibold shadow-lg flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          {toast}
        </div>
      )}
    </AppShell>
  );
}
