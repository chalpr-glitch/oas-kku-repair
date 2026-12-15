"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  FileText,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ShoppingCart,
  Trash2,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { Drawer } from "@/components/AstryxPrimitives";
import { useAuth } from "@/context/AuthContext";
import {
  canUserApproveStep,
  canUserHandleCategory,
  formatThaiDateTime,
  formatThaiFullDate,
  numberToThaiBahtText,
  PROCUREMENT_STATUS_META,
  PROCUREMENT_TYPE_LABELS,
} from "@/lib/constants";
import {
  actOnProcurement,
  buildProcurementDraftObject,
  computeProcurementTotals,
  createStandaloneProcurement,
  fetchProcurements,
  normalizeProcurementLineItems,
  resubmitProcurement,
  saveInstantPrintDraft,
  updateProcurementDetails,
  type StandaloneProcurementInput,
} from "@/lib/phase2-repository";
import { fetchTickets, fetchUsers } from "@/lib/repository";
import type {
  OasUser,
  ProcurementRequest,
  ProcurementType,
  ProcurementVatMode,
  RepairTicket,
} from "@/types/repair";

const STEP_LABELS = [
  { step: 1, title: "1. หัวหน้าพัสดุ/ผอ.กองฯ", who: "นายประหยัด" },
  { step: 2, title: "2. เจ้าหน้าที่พัสดุ", who: "นางประคอง / น.ส.สมยงค์" },
  { step: 3, title: "3. เจ้าหน้าที่การเงิน", who: "น.ส.กาญจนา / น.ส.วาสนา" },
];

const MATERIAL_TYPE_PRESETS = [
  "วัสดุสำนักงาน",
  "วัสดุคอมพิวเตอร์",
  "วัสดุไฟฟ้าและวิทยุ",
  "วัสดุงานบ้านงานครัว",
  "ค่าจ้างเหมา",
  "ครุภัณฑ์สำนักงาน",
  "ครุภัณฑ์คอมพิวเตอร์",
];

const VAT_MODE_OPTIONS: Array<{
  id: ProcurementVatMode;
  label: string;
  desc: string;
}> = [
  {
    id: "included",
    label: "รวม VAT 7% แล้ว",
    desc: "ถอด VAT 7% ออกจากยอดรวม",
  },
  {
    id: "added",
    label: "บวก VAT 7% เพิ่ม",
    desc: "คำนวณ VAT 7% เพิ่มจากราคารายการ",
  },
  {
    id: "none",
    label: "ไม่คิด VAT (-)",
    desc: "แสดงเครื่องหมาย - ในช่อง VAT",
  },
  {
    id: "blank",
    label: "เว้นช่องราคาว่าง",
    desc: "ให้เจ้าหน้าที่พัสดุสืบราคา/กรอกเอง",
  },
];

const CO_SIGNER_PRESETS: Array<{ name: string; position: string }> = [
  {
    name: "นายประหยัด สืบเมืองซ้าย",
    position: "รักษาการผู้อำนวยการกองบริหารงานฯ",
  },
  {
    name: "นางสาวประภาพร ปิ่นใจ",
    position: "หัวหน้างานบริหารและธุรการ",
  },
];

interface FormRowItem {
  name: string;
  spec: string;
  qty: number;
  unit: string;
  unitPrice: number;
  note: string;
  isSubItem: boolean;
}

interface ProcurementFormState {
  linkedTicketId: string;
  sarabanPrefix: string;
  docSeq: string;
  docDateText: string;
  requesterTel: string;
  type: ProcurementType;
  materialTypeLabel: string;
  usageFor: string;
  neededDateText: string;
  roomLabel: string;
  budgetSource: string;
  vatMode: ProcurementVatMode;
  coSignerName: string;
  coSignerPosition: string;
  committee1: string;
  committee2: string;
  committee3: string;
  items: FormRowItem[];
}

function createEmptyRow(isSubItem = false): FormRowItem {
  return {
    name: "",
    spec: "",
    qty: isSubItem ? 0 : 1,
    unit: isSubItem ? "" : "อัน",
    unitPrice: 0,
    note: "",
    isSubItem,
  };
}

function buildInitialFormState(user: OasUser | null): ProcurementFormState {
  const todayThai = formatThaiFullDate(new Date().toISOString());
  const now = new Date();
  const monthYearThai = new Intl.DateTimeFormat("th-TH", {
    month: "long",
    year: "numeric",
  }).format(now);

  return {
    linkedTicketId: "",
    sarabanPrefix: user?.sarabanPrefix || "อว 660206.1/",
    docSeq: "",
    docDateText: todayThai,
    requesterTel: user?.tel || "50400",
    type: "purchase_material",
    materialTypeLabel: "วัสดุสำนักงาน",
    usageFor: "",
    neededDateText: monthYearThai,
    roomLabel: user?.departmentMain
      ? `${user.departmentMain} ชั้น 5`
      : "กองบริหารงานสำนัก ชั้น 5",
    budgetSource: "เงินรายได้สำนักบริการวิชาการ ประจำปีงบประมาณ 2569",
    vatMode: "included",
    coSignerName: "นายประหยัด สืบเมืองซ้าย",
    coSignerPosition: "รักษาการผู้อำนวยการกองบริหารงานฯ",
    committee1: user?.fullName || "",
    committee2: "",
    committee3: "",
    items: [createEmptyRow(false)],
  };
}

function buildFormStateFromPr(
  pr: ProcurementRequest,
  user: OasUser | null,
  asCopy: boolean
): ProcurementFormState {
  const todayThai = formatThaiFullDate(new Date().toISOString());
  return {
    linkedTicketId: asCopy ? "" : pr.ticketId || "",
    sarabanPrefix: pr.sarabanPrefix || user?.sarabanPrefix || "อว 660206.1/",
    docSeq: asCopy ? "" : pr.docSeq || "",
    docDateText: asCopy
      ? todayThai
      : pr.docDateText || formatThaiFullDate(pr.createdAt),
    requesterTel: pr.requesterTel || user?.tel || "50400",
    type: pr.type,
    materialTypeLabel:
      pr.materialTypeLabel ||
      (pr.type === "hire_contractor" ? "ค่าจ้างเหมา" : "วัสดุสำนักงาน"),
    usageFor: pr.usageFor || pr.reason || pr.subject,
    neededDateText: pr.neededDateText || "",
    roomLabel: pr.roomLabel || "",
    budgetSource:
      pr.budgetSource || "เงินรายได้สำนักบริการวิชาการ ประจำปีงบประมาณ 2569",
    vatMode: pr.vatMode || "none",
    coSignerName: pr.coSignerName || "นายประหยัด สืบเมืองซ้าย",
    coSignerPosition:
      pr.coSignerPosition || "รักษาการผู้อำนวยการกองบริหารงานฯ",
    committee1: pr.committeeMembers?.[0] || pr.createdByName || user?.fullName || "",
    committee2: pr.committeeMembers?.[1] || "",
    committee3: pr.committeeMembers?.[2] || "",
    items:
      pr.items.length > 0
        ? pr.items.map((item) => ({
            name: item.name,
            spec: item.spec || "",
            qty: item.qty,
            unit: item.unit,
            unitPrice: item.unitPrice,
            note: item.note || "",
            isSubItem: Boolean(item.isSubItem),
          }))
        : [createEmptyRow(false)],
  };
}

function buildFallbackDraftUser(): OasUser {
  return {
    id: "guest@kku.ac.th",
    oasId: "OAS-GUEST",
    prefix: "",
    firstName: "ผู้จัดทำเอกสาร",
    lastName: "",
    fullName: "เจ้าหน้าที่ผู้จัดทำเอกสาร",
    position: "บุคลากร",
    departmentMain: "กองบริหารงานสำนัก",
    departmentSub: "สำนักบริการวิชาการ",
    status: "บุคลากร",
    email: "guest@kku.ac.th",
    supervisorEmail: "praysu@kku.ac.th",
    tel: "50400",
    sarabanPrefix: "อว 660206.1/",
    staffType: "บุคลากร",
    legacyUserType: "ผู้ใช้งาน",
    legacyRole: "ผู้ใช้งาน",
    roles: ["user"],
    assignedCategories: [],
    lineUserId: null,
    isActive: true,
  };
}

export default function ProcurementsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [list, setList] = useState<ProcurementRequest[]>([]);
  const [users, setUsers] = useState<OasUser[]>([]);
  const [tickets, setTickets] = useState<RepairTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"all" | "my_action" | "approved" | "rejected">(
    "all"
  );
  const [comments, setComments] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  // Key-in Drawer States
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingPr, setEditingPr] = useState<ProcurementRequest | null>(null);
  const [form, setForm] = useState<ProcurementFormState>(() =>
    buildInitialFormState(null)
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [savingForm, setSavingForm] = useState(false);

  const loadData = () => {
    setLoading(true);
    Promise.all([fetchProcurements(), fetchUsers(), fetchTickets()])
      .then(([prList, userList, ticketList]) => {
        setList(prList);
        setUsers(userList.filter((u) => u.isActive !== false));
        setTickets(ticketList);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const linkableTickets = useMemo(() => {
    return tickets.filter(
      (t) =>
        t.status === "in_progress" &&
        !t.procurementId &&
        canUserHandleCategory(user, t.category)
    );
  }, [tickets, user]);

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

  const previewTotals = useMemo(() => {
    const normalized = normalizeProcurementLineItems(form.items, form.vatMode);
    return computeProcurementTotals(normalized, form.vatMode);
  }, [form.items, form.vatMode]);

  const committeeListFilled = useMemo(
    () =>
      [form.committee1, form.committee2, form.committee3]
        .map((s) => s.trim())
        .filter(Boolean),
    [form.committee1, form.committee2, form.committee3]
  );

  const openCreateDrawer = () => {
    setEditingPr(null);
    setForm(buildInitialFormState(user));
    setFormError(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = (pr: ProcurementRequest) => {
    setEditingPr(pr);
    setForm(buildFormStateFromPr(pr, user, false));
    setFormError(null);
    setDrawerOpen(true);
  };

  const openCopyDrawer = (pr: ProcurementRequest) => {
    setEditingPr(null);
    setForm(buildFormStateFromPr(pr, user, true));
    setFormError(null);
    setDrawerOpen(true);
  };

  const handleLinkedTicketChange = (ticketId: string) => {
    const picked = tickets.find((t) => t.id === ticketId) ?? null;
    setForm((prev) => ({
      ...prev,
      linkedTicketId: ticketId,
      roomLabel: picked
        ? `ห้อง ${picked.location.roomCode} ${picked.location.name}`
        : prev.roomLabel,
      usageFor:
        picked && !prev.usageFor.trim()
          ? `${picked.description} (อ้างอิง ${picked.ticketNo})`
          : prev.usageFor,
    }));
  };

  const updateFormItem = (idx: number, patch: Partial<FormRowItem>) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.map((row, i) =>
        i === idx ? { ...row, ...patch } : row
      ),
    }));
  };

  const addFormItem = (isSubItem: boolean) => {
    setForm((prev) => ({
      ...prev,
      items: [...prev.items, createEmptyRow(isSubItem)],
    }));
  };

  const removeFormItem = (idx: number) => {
    setForm((prev) => ({
      ...prev,
      items:
        prev.items.length <= 1
          ? prev.items
          : prev.items.filter((_, i) => i !== idx),
    }));
  };

  const buildInputFromForm = (): {
    input: StandaloneProcurementInput;
    selectedTicket: RepairTicket | null;
  } => {
    const usageFor = form.usageFor.trim();
    if (!usageFor) {
      throw new Error("กรุณาระบุ 'สำหรับงาน / เหตุผลความจำเป็น'");
    }
    const namedItems = form.items.filter((i) => i.name.trim());
    if (namedItems.length === 0) {
      throw new Error("กรุณากรอกรายการวัสดุหรือรายละเอียดงานอย่างน้อย 1 รายการ");
    }

    const selectedTicket =
      tickets.find((t) => t.id === form.linkedTicketId) ?? null;
    const committeeMembers = [
      form.committee1,
      form.committee2,
      form.committee3,
    ]
      .map((s) => s.trim())
      .filter(Boolean);

    const input: StandaloneProcurementInput = {
      type: form.type,
      category: selectedTicket?.category ?? "other",
      roomLabel: form.roomLabel.trim(),
      subject: `ขอให้จัดหาพัสดุ/จัดจ้าง (${usageFor})`,
      reason: usageFor,
      budgetSource: form.budgetSource.trim(),
      sarabanPrefix: form.sarabanPrefix.trim() || "อว 660206.1/",
      docSeq: form.docSeq.trim(),
      docDateText: form.docDateText.trim(),
      requesterTel: form.requesterTel.trim() || "50400",
      materialTypeLabel:
        form.materialTypeLabel.trim() ||
        (form.type === "hire_contractor" ? "ค่าจ้างเหมา" : "วัสดุสำนักงาน"),
      usageFor,
      neededDateText: form.neededDateText.trim(),
      vatMode: form.vatMode,
      coSignerName: form.coSignerName.trim(),
      coSignerPosition: form.coSignerPosition.trim(),
      committeeMembers,
      items: namedItems.map((i) => ({
        name: i.name.trim(),
        spec: i.spec.trim(),
        qty: Math.max(0, Number(i.qty) || 0),
        unit: i.unit.trim(),
        unitPrice: form.vatMode === "blank" ? 0 : Math.max(0, Number(i.unitPrice) || 0),
        note: i.note.trim(),
        isSubItem: i.isSubItem,
      })),
    };

    return { input, selectedTicket };
  };

  const handleInstantPrint = () => {
    setFormError(null);
    try {
      const { input, selectedTicket } = buildInputFromForm();
      const draftActor = user ?? buildFallbackDraftUser();
      const draftObj = buildProcurementDraftObject(
        input,
        draftActor,
        editingPr?.prNo || "DRAFT",
        selectedTicket
      );
      saveInstantPrintDraft({
        id: "draft",
        ...draftObj,
      });
      setDrawerOpen(false);
      router.push("/procurements/draft/print?autoprint=1");
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "กรุณาตรวจสอบข้อมูลให้ครบถ้วน"
      );
    }
  };

  const handleSaveAndPrint = async () => {
    if (!user) {
      setFormError(
        "กรุณาเข้าสู่ระบบก่อนบันทึกเข้าระบบ (หรือกด 'พิมพ์ด่วนทันที' เพื่อพิมพ์แบบไม่บันทึก)"
      );
      return;
    }
    setFormError(null);
    setSavingForm(true);
    try {
      const { input, selectedTicket } = buildInputFromForm();
      let saved: ProcurementRequest;
      if (editingPr) {
        saved = await updateProcurementDetails(editingPr, input, user);
        setList((prev) =>
          prev.map((p) => (p.id === saved.id ? saved : p))
        );
      } else {
        const res = await createStandaloneProcurement(
          input,
          user,
          selectedTicket
        );
        saved = res.procurement;
        setList((prev) => [saved, ...prev]);
        if (res.updatedTicket) {
          setTickets((prev) =>
            prev.map((t) =>
              t.id === res.updatedTicket!.id ? res.updatedTicket! : t
            )
          );
        }
      }
      setDrawerOpen(false);
      router.push(`/procurements/${saved.id}/print`);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "ไม่สามารถบันทึกใบขอจัดหาได้"
      );
    } finally {
      setSavingForm(false);
    }
  };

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

  let mainRowCounter = 0;

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-stone-900 flex items-center gap-2">
              <ShoppingCart className="w-6 h-6 text-kku-600" />
              ใบขอให้จัดหาพัสดุ/จัดจ้าง (A4 &amp; Word) &amp; อนุมัติ 3 ระดับ
            </h1>
            <p className="text-sm text-stone-600 mt-0.5">
              คีย์รายการพัสดุ/จ้างเหมาเพื่อสั่งพิมพ์แบบฟอร์ม มข. ได้ทันที หรือบันทึกส่งอนุมัติ 3 ระดับ: หัวหน้าพัสดุ/ผอ.กองฯ → พัสดุ → การเงิน
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateDrawer}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-kku-600 text-white px-4 py-2.5 text-sm font-semibold hover:bg-kku-700 shadow-sm shrink-0"
          >
            <Plus className="w-4 h-4" />
            + คีย์ใบขอจัดหา / สั่งพิมพ์ทันที
          </button>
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
          <div className="bg-white rounded-xl border border-surface-200 p-10 text-center space-y-3">
            <p className="text-sm font-medium text-stone-600">
              ไม่มีใบขอจัดหาในหมวดนี้
            </p>
            <p className="text-xs text-stone-500">
              สามารถคีย์รายการพัสดุ/จ้างเหมาเพื่อสั่งพิมพ์หรือส่งอนุมัติได้ทันทีโดยไม่ต้องผูกใบแจ้งซ่อม
            </p>
            <button
              type="button"
              onClick={openCreateDrawer}
              className="inline-flex items-center gap-1.5 rounded-xl bg-kku-600 text-white px-4 py-2 text-xs font-semibold hover:bg-kku-700"
            >
              <Plus className="w-4 h-4" />
              คีย์ใบขอจัดหา / สั่งพิมพ์ทันที
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((pr) => {
              const meta = PROCUREMENT_STATUS_META[pr.status];
              const canApprove = canUserApproveStep(user, pr.status);
              const isCreator =
                Boolean(user) &&
                user?.email.toLowerCase() === pr.createdBy.toLowerCase();
              const canEdit =
                isCreator &&
                (pr.status === "pending_approver_1" ||
                  pr.status === "rejected");
              const isBlankQuote = pr.vatMode === "blank";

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
                        {pr.materialTypeLabel ||
                          PROCUREMENT_TYPE_LABELS[pr.type]}
                      </span>
                      {!pr.ticketId && (
                        <span className="text-[11px] font-medium text-sky-800 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded">
                          ใบจัดหาทั่วไป
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {pr.ticketId && (
                        <Link
                          href={`/tickets/${pr.ticketId}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-surface-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-surface-100"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          ใบงาน {pr.ticketNo}
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={() => openCopyDrawer(pr)}
                        className="inline-flex items-center gap-1 rounded-lg border border-surface-200 px-2.5 py-1.5 text-xs font-medium text-stone-700 hover:bg-surface-100"
                        title="คัดลอกรายการนี้ไปสร้างใบขอจัดหาใหม่"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        คัดลอกสร้างใหม่
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => openEditDrawer(pr)}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          แก้ไข / พิมพ์ซ้ำ
                        </button>
                      )}
                      <Link
                        href={`/procurements/${pr.id}/print`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 text-white px-3 py-1.5 text-xs font-semibold hover:bg-stone-800"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        พิมพ์ใบขอจัดหา (A4 / Word)
                      </Link>
                    </div>
                  </div>

                  {/* Subject & Meta */}
                  <div>
                    <h2 className="text-base font-bold text-stone-900">
                      {pr.subject}
                    </h2>
                    <p className="text-xs text-stone-600 mt-1">
                      {pr.usageFor || pr.reason}
                    </p>
                    <p className="text-xs text-stone-500 mt-1.5">
                      เลขที่:{" "}
                      <strong>
                        {pr.sarabanPrefix}
                        {pr.docSeq || ""}
                      </strong>{" "}
                      • สถานที่: <strong>{pr.roomLabel || "สำนักบริการวิชาการ"}</strong>{" "}
                      • ผู้ขอ: {pr.createdByName} • {formatThaiDateTime(pr.createdAt)}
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
                              <p
                                className={`${
                                  item.isSubItem
                                    ? "pl-4 text-stone-700"
                                    : "font-medium text-stone-900"
                                }`}
                              >
                                {item.isSubItem ? `↳ ${item.name}` : item.name}
                              </p>
                              {(item.spec || item.note) && (
                                <p
                                  className={`text-[11px] text-stone-500 ${
                                    item.isSubItem ? "pl-4" : ""
                                  }`}
                                >
                                  {[item.spec, item.note]
                                    .filter(Boolean)
                                    .join(" • ")}
                                </p>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right whitespace-nowrap">
                              {item.qty > 0
                                ? `${item.qty} ${item.unit}`
                                : "-"}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {isBlankQuote ||
                              (item.qty === 0 && item.unitPrice === 0)
                                ? "-"
                                : item.unitPrice.toLocaleString()}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-stone-900">
                              {isBlankQuote ||
                              (item.qty === 0 && item.totalPrice === 0)
                                ? "-"
                                : item.totalPrice.toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-surface-50 border-t border-surface-200 font-bold text-stone-900">
                        <tr>
                          <td colSpan={3} className="px-3 py-2 text-right">
                            {isBlankQuote
                              ? "มูลค่ารวมทั้งหมด"
                              : `รวมเป็นเงินทั้งสิ้น (${numberToThaiBahtText(
                                  pr.totalAmount
                                )})`}
                          </td>
                          <td className="px-3 py-2 text-right text-kku-700">
                            {isBlankQuote
                              ? "รอสืบราคา (เว้นช่องราคา)"
                              : `฿${pr.totalAmount.toLocaleString("th-TH", {
                                  minimumFractionDigits: 2,
                                  maximumFractionDigits: 2,
                                })}`}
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
                        placeholder="ความเห็นผู้อนุมัติ / เหตุผลการตีกลับ…"
                        aria-label={`ความเห็นผู้อนุมัติสำหรับ ${pr.prNo}`}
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
                        ใบขอจัดหานี้ถูกตีกลับ คุณสามารถกด &ldquo;แก้ไข / พิมพ์ซ้ำ&rdquo; หรือส่งเข้าคิวอนุมัติลำดับที่ 1 ใหม่อีกครั้งได้
                      </p>
                      <button
                        type="button"
                        disabled={busyId === pr.id}
                        onClick={() => handleResubmit(pr)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-kku-600 text-white px-3.5 py-2 text-xs font-semibold hover:bg-kku-700 shrink-0"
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

      {/* Key-in & Instant Print Slide-Over Drawer */}
      <Drawer
        isOpen={drawerOpen}
        onClose={() => !savingForm && setDrawerOpen(false)}
        widthClass="sm:max-w-2xl"
        title={
          editingPr
            ? `แก้ไขใบขอจัดหา ${editingPr.prNo}`
            : "คีย์ใบขอให้จัดหาพัสดุ/จัดจ้าง"
        }
        subtitle="กรอกรายการพัสดุ/งานจ้าง แล้วสั่งพิมพ์แบบฟอร์มราชการ มข. 1 หน้า (PDF / Word) ได้ทันที"
        footer={
          <div className="space-y-2">
            {formError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{formError}</span>
              </div>
            )}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2">
              <button
                type="button"
                disabled={savingForm}
                onClick={handleInstantPrint}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-stone-900 bg-white text-stone-900 px-4 py-2.5 text-xs font-bold hover:bg-stone-100 disabled:opacity-50"
              >
                <Printer className="w-4 h-4" />
                พิมพ์ด่วนทันที (ไม่บันทึก)
              </button>
              <button
                type="button"
                disabled={savingForm}
                onClick={handleSaveAndPrint}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-kku-600 text-white px-4 py-2.5 text-xs font-bold hover:bg-kku-700 disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {savingForm
                  ? "กำลังบันทึก..."
                  : editingPr
                  ? "บันทึกการแก้ไข & เปิดหน้าพิมพ์"
                  : "บันทึกเข้าระบบ & เปิดหน้าพิมพ์"}
              </button>
            </div>
          </div>
        }
      >
        <div className="space-y-5">
          {/* 1. Linking & Saraban Header */}
          <section className="space-y-3 rounded-xl border border-surface-200 p-3.5 bg-surface-50/50">
            <h3 className="text-xs font-bold text-stone-800 uppercase tracking-wide">
              1. การเชื่อมโยง &amp; หัวบันทึกข้อความ
            </h3>

            {!editingPr && (
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  เชื่อมโยงใบแจ้งซ่อม (ไม่บังคับ)
                </label>
                <select
                  value={form.linkedTicketId}
                  onChange={(e) => handleLinkedTicketChange(e.target.value)}
                  className="w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-xs"
                >
                  <option value="">
                    จัดหาพัสดุ/จ้างเหมาทั่วไป (ไม่ผูกใบแจ้งซ่อม)
                  </option>
                  {linkableTickets.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.ticketNo} — ห้อง {t.location.roomCode} {t.location.name} ({t.description.slice(0, 45)})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="grid grid-cols-5 gap-1.5">
                <div className="col-span-3">
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    เลขสารบรรณ
                  </label>
                  <input
                    type="text"
                    value={form.sarabanPrefix}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, sarabanPrefix: e.target.value }))
                    }
                    className="w-full rounded-lg border border-surface-200 bg-white px-2.5 py-1.5 text-xs"
                    placeholder="อว 660206.1/"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    เลขที่หนังสือ
                  </label>
                  <input
                    type="text"
                    value={form.docSeq}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, docSeq: e.target.value }))
                    }
                    className="w-full rounded-lg border border-surface-200 bg-white px-2.5 py-1.5 text-xs"
                    placeholder="เช่น 462"
                  />
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                <div className="col-span-3">
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    วันที่เอกสาร
                  </label>
                  <input
                    type="text"
                    value={form.docDateText}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, docDateText: e.target.value }))
                    }
                    className="w-full rounded-lg border border-surface-200 bg-white px-2.5 py-1.5 text-xs"
                    placeholder="เช่น 19 ตุลาคม 2569"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    โทร. ภายใน
                  </label>
                  <input
                    type="text"
                    value={form.requesterTel}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, requesterTel: e.target.value }))
                    }
                    className="w-full rounded-lg border border-surface-200 bg-white px-2.5 py-1.5 text-xs"
                    placeholder="50400"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* 2. Section (1) Purpose & Need Date */}
          <section className="space-y-3 rounded-xl border border-surface-200 p-3.5">
            <h3 className="text-xs font-bold text-stone-800 uppercase tracking-wide">
              2. ส่วนที่ (1) รายละเอียดความจำเป็น
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                  ลักษณะการจัดหา
                </label>
                <select
                  value={form.type}
                  onChange={(e) => {
                    const nextType = e.target.value as ProcurementType;
                    setForm((p) => ({
                      ...p,
                      type: nextType,
                      materialTypeLabel:
                        nextType === "hire_contractor"
                          ? "ค่าจ้างเหมา"
                          : p.materialTypeLabel === "ค่าจ้างเหมา"
                          ? "วัสดุสำนักงาน"
                          : p.materialTypeLabel,
                    }));
                  }}
                  className="w-full rounded-lg border border-surface-200 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="purchase_material">จัดซื้อวัสดุ / ครุภัณฑ์</option>
                  <option value="hire_contractor">จ้างเหมาซ่อมบำรุง / บริการ</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                  หมวดวัสดุ/จ้างเหมา (ในเนื้อความ)
                </label>
                <input
                  type="text"
                  value={form.materialTypeLabel}
                  onChange={(e) =>
                    setForm((p) => ({
                      ...p,
                      materialTypeLabel: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-surface-200 bg-white px-2.5 py-1.5 text-xs"
                  placeholder="วัสดุสำนักงาน / ค่าจ้างเหมา"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {MATERIAL_TYPE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    setForm((p) => ({
                      ...p,
                      materialTypeLabel: preset,
                      type:
                        preset === "ค่าจ้างเหมา"
                          ? "hire_contractor"
                          : "purchase_material",
                    }))
                  }
                  className={`px-2 py-0.5 rounded-full text-[11px] border transition-colors ${
                    form.materialTypeLabel === preset
                      ? "bg-kku-600 text-white border-kku-600"
                      : "bg-surface-50 text-stone-600 border-surface-200 hover:bg-surface-100"
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                สำหรับงาน / เหตุผลความจำเป็น *
              </label>
              <textarea
                rows={2}
                value={form.usageFor}
                onChange={(e) =>
                  setForm((p) => ({ ...p, usageFor: e.target.value }))
                }
                placeholder="เช่น ใช้ในงานบริหารทั่วไป สำนักบริการวิชาการ หรือ ค่าจ้างเหมาซ่อมคอมพิวเตอร์"
                className="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                  ต้องการใช้วัสดุ/จ้างเหมา วันที่
                </label>
                <input
                  type="text"
                  value={form.neededDateText}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, neededDateText: e.target.value }))
                  }
                  placeholder="เช่น ตุลาคม 2569 หรือ 15 พ.ย. 2569"
                  className="w-full rounded-lg border border-surface-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                  สถานที่ / ห้องที่ใช้งาน
                </label>
                <input
                  type="text"
                  value={form.roomLabel}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, roomLabel: e.target.value }))
                  }
                  placeholder="เช่น กองบริหารงานสำนัก ชั้น 5"
                  className="w-full rounded-lg border border-surface-200 bg-white px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          </section>

          {/* 3. Line Items (Card Rows) */}
          <section className="space-y-3 rounded-xl border border-surface-200 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold text-stone-800 uppercase tracking-wide">
                  3. รายการพัสดุ / รายละเอียดงานจ้าง
                </h3>
                <p className="text-[11px] text-stone-500">
                  ใส่จำนวน 0 สำหรับบรรทัดหัวข้อหลัก แล้วเพิ่ม &ldquo;รายละเอียดย่อย&rdquo; ด้านล่างได้
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => addFormItem(false)}
                  className="inline-flex items-center gap-1 rounded-lg bg-kku-50 border border-kku-200 text-kku-700 px-2.5 py-1 text-[11px] font-semibold hover:bg-kku-100"
                >
                  <Plus className="w-3.5 h-3.5" />
                  เพิ่มรายการหลัก
                </button>
                <button
                  type="button"
                  onClick={() => addFormItem(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-surface-100 border border-surface-200 text-stone-700 px-2.5 py-1 text-[11px] font-semibold hover:bg-surface-200"
                >
                  <Plus className="w-3.5 h-3.5" />
                  เพิ่มบรรทัดย่อย
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {form.items.map((row, idx) => {
                if (!row.isSubItem) mainRowCounter += 1;
                const lineTotal =
                  form.vatMode === "blank"
                    ? 0
                    : Math.round(
                        (Number(row.qty) || 0) * (Number(row.unitPrice) || 0) * 100
                      ) / 100;

                return (
                  <div
                    key={idx}
                    className={`rounded-xl border p-3 space-y-2 ${
                      row.isSubItem
                        ? "ml-4 bg-stone-50/70 border-stone-200"
                        : "bg-white border-surface-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                          row.isSubItem
                            ? "bg-stone-200 text-stone-700"
                            : "bg-kku-50 text-kku-800"
                        }`}
                      >
                        {row.isSubItem
                          ? "↳ รายละเอียดย่อย (ไม่รันเลขลำดับ)"
                          : `รายการที่ ${mainRowCounter}`}
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="inline-flex items-center gap-1 text-[11px] text-stone-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={row.isSubItem}
                            onChange={(e) =>
                              updateFormItem(idx, {
                                isSubItem: e.target.checked,
                              })
                            }
                            className="rounded border-stone-300"
                          />
                          บรรทัดย่อย
                        </label>
                        <button
                          type="button"
                          disabled={form.items.length <= 1}
                          onClick={() => removeFormItem(idx)}
                          className="p-1 text-stone-400 hover:text-rose-600 disabled:opacity-30"
                          aria-label="ลบแถว"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <div className="sm:col-span-6">
                        <label className="block text-[10px] font-semibold text-stone-500 mb-0.5">
                          ชื่อรายการ / รายละเอียด *
                        </label>
                        <input
                          type="text"
                          value={row.name}
                          onChange={(e) =>
                            updateFormItem(idx, { name: e.target.value })
                          }
                          placeholder={
                            row.isSubItem
                              ? "เช่น Motherboard / ติดตั้งหน้าระบบ"
                              : "เช่น กระดาษ A4 / ค่าจ้างเหมาซ่อมคอมฯ"
                          }
                          className="w-full rounded-lg border border-surface-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-3 sm:col-span-6 gap-1.5">
                        <div>
                          <label className="block text-[10px] font-semibold text-stone-500 mb-0.5">
                            จำนวน
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={row.qty}
                            onChange={(e) =>
                              updateFormItem(idx, {
                                qty: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full rounded-lg border border-surface-200 bg-white px-2 py-1.5 text-xs text-right"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-stone-500 mb-0.5">
                            หน่วยนับ
                          </label>
                          <input
                            type="text"
                            value={row.unit}
                            onChange={(e) =>
                              updateFormItem(idx, { unit: e.target.value })
                            }
                            placeholder="อัน/รีม"
                            className="w-full rounded-lg border border-surface-200 bg-white px-2 py-1.5 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-stone-500 mb-0.5">
                            ราคา/หน่วย
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            disabled={form.vatMode === "blank"}
                            value={form.vatMode === "blank" ? "" : row.unitPrice}
                            onChange={(e) =>
                              updateFormItem(idx, {
                                unitPrice: Math.max(
                                  0,
                                  Number(e.target.value) || 0
                                ),
                              })
                            }
                            placeholder={
                              form.vatMode === "blank" ? "เว้นว่าง" : "0.00"
                            }
                            className="w-full rounded-lg border border-surface-200 bg-white px-2 py-1.5 text-xs text-right disabled:bg-stone-100 disabled:text-stone-400"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                      <div className="sm:col-span-8">
                        <input
                          type="text"
                          value={row.note}
                          onChange={(e) =>
                            updateFormItem(idx, { note: e.target.value })
                          }
                          placeholder="หมายเหตุ (ถ้ามี)"
                          className="w-full rounded-lg border border-surface-200 bg-white px-2.5 py-1 text-[11px]"
                        />
                      </div>
                      <div className="sm:col-span-4 text-right text-[11px] font-semibold text-stone-600">
                        {form.vatMode === "blank"
                          ? "งบประมาณ: (เว้นว่างให้พัสดุกรอก)"
                          : `งบประมาณ: ฿${lineTotal.toLocaleString("th-TH", {
                              minimumFractionDigits: 2,
                              maximumFractionDigits: 2,
                            })}`}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 4. VAT & Total Preview */}
          <section className="space-y-3 rounded-xl border border-surface-200 p-3.5 bg-surface-50/50">
            <h3 className="text-xs font-bold text-stone-800 uppercase tracking-wide">
              4. การคำนวณภาษีมูลค่าเพิ่ม (VAT 7%)
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {VAT_MODE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setForm((p) => ({ ...p, vatMode: opt.id }))}
                  className={`text-left rounded-xl border p-2.5 transition-colors ${
                    form.vatMode === opt.id
                      ? "bg-kku-50 border-kku-600 text-kku-900"
                      : "bg-white border-surface-200 text-stone-700 hover:bg-surface-50"
                  }`}
                >
                  <p className="text-xs font-bold">{opt.label}</p>
                  <p className="text-[11px] opacity-80">{opt.desc}</p>
                </button>
              ))}
            </div>

            <div className="rounded-xl border border-surface-200 bg-white p-3 space-y-1 text-xs">
              <div className="flex justify-between text-stone-600">
                <span>ราคาก่อนรวมภาษีมูลค่าเพิ่ม</span>
                <span className="font-mono">
                  {previewTotals.subtotalAmount === null
                    ? "(เว้นว่าง)"
                    : previewTotals.subtotalAmount.toLocaleString("th-TH", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                </span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>ภาษีมูลค่าเพิ่ม (7%)</span>
                <span className="font-mono">
                  {previewTotals.vatAmount === null
                    ? "(เว้นว่าง)"
                    : form.vatMode === "none"
                    ? "-"
                    : previewTotals.vatAmount.toLocaleString("th-TH", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                </span>
              </div>
              <div className="flex justify-between font-bold text-stone-900 pt-1 border-t border-surface-100">
                <span>รวมเป็นเงินทั้งสิ้น</span>
                <span className="font-mono text-kku-700">
                  {form.vatMode === "blank"
                    ? "(รอเจ้าหน้าที่พัสดุสืบราคา)"
                    : `฿${previewTotals.totalAmount.toLocaleString("th-TH", {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}`}
                </span>
              </div>
            </div>
          </section>

          {/* 5. Co-Signer & Committee */}
          <section className="space-y-3 rounded-xl border border-surface-200 p-3.5">
            <h3 className="text-xs font-bold text-stone-800 uppercase tracking-wide">
              5. ผู้ลงนามผ่านเรื่อง &amp; คณะกรรมการตรวจรับ
            </h3>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-stone-600">
                  เลือกผู้ผ่านเรื่อง:
                </span>
                {CO_SIGNER_PRESETS.map((preset) => (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        coSignerName: preset.name,
                        coSignerPosition: preset.position,
                      }))
                    }
                    className={`px-2.5 py-1 rounded-lg text-[11px] border ${
                      form.coSignerName === preset.name
                        ? "bg-stone-900 text-white border-stone-900"
                        : "bg-surface-50 text-stone-700 border-surface-200 hover:bg-surface-100"
                    }`}
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    ชื่อผู้ลงนามด้านขวา
                  </label>
                  <input
                    type="text"
                    list="oas-staff-datalist"
                    value={form.coSignerName}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, coSignerName: e.target.value }))
                    }
                    className="w-full rounded-lg border border-surface-200 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                    ตำแหน่งที่แสดงหลัง "ลงชื่อ..."
                  </label>
                  <input
                    type="text"
                    value={form.coSignerPosition}
                    onChange={(e) =>
                      setForm((p) => ({
                        ...p,
                        coSignerPosition: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-surface-200 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-surface-100 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="text-[11px] font-semibold text-stone-700">
                  คณะกรรมการตรวจรับและกำหนดราคากลาง (รายชื่อบุคลากร มข.)
                </span>
                <span className="text-[10px] text-stone-500">
                  ไม่เกิน 100,000 บาท = 1 คน • เกิน 100,000 บาท = 3 คน
                </span>
              </div>

              {previewTotals.totalAmount > 100000 &&
                committeeListFilled.length < 3 && (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                    วงเงินเกิน 100,000 บาท แนะนำระบุคณะกรรมการให้ครบ 3 ท่าน
                  </p>
                )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-semibold text-stone-500 mb-0.5">
                    1. ประธานกรรมการ
                  </label>
                  <input
                    type="text"
                    list="oas-staff-datalist"
                    value={form.committee1}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, committee1: e.target.value }))
                    }
                    placeholder="ชื่อ-สกุล ประธาน"
                    className="w-full rounded-lg border border-surface-200 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-stone-500 mb-0.5">
                    2. กรรมการ (ถ้ามี)
                  </label>
                  <input
                    type="text"
                    list="oas-staff-datalist"
                    value={form.committee2}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, committee2: e.target.value }))
                    }
                    placeholder="ชื่อ-สกุล กรรมการ"
                    className="w-full rounded-lg border border-surface-200 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold text-stone-500 mb-0.5">
                    3. กรรมการ (ถ้ามี)
                  </label>
                  <input
                    type="text"
                    list="oas-staff-datalist"
                    value={form.committee3}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, committee3: e.target.value }))
                    }
                    placeholder="ชื่อ-สกุล กรรมการ"
                    className="w-full rounded-lg border border-surface-200 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <datalist id="oas-staff-datalist">
                {users.map((u) => (
                  <option key={u.email} value={u.fullName}>
                    {u.position}
                  </option>
                ))}
              </datalist>
            </div>
          </section>
        </div>
      </Drawer>
    </AppShell>
  );
}
