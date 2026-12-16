import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { getFirebaseClient } from "@/lib/firebase";
import { CATEGORY_MAP, STATUS_META } from "@/lib/constants";
import type {
  OasLocation,
  OasUser,
  PmSchedule,
  ProcurementRequest,
  RepairCategory,
  RepairTicket,
  StockTransaction,
} from "@/types/repair";

const PM_STORAGE_KEY = "oas_repair_demo_pm_v1";

function addDaysToIsoDate(baseDate: Date, days: number): string {
  const d = new Date(baseDate.getTime() + days * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

function createInitialDemoPmSchedules(): PmSchedule[] {
  const now = new Date();
  const isoNow = now.toISOString();
  return [
    {
      id: "PM-AC-01",
      title: "ล้างเครื่องปรับอากาศและตรวจท่อน้ำทิ้ง ห้องประชุมฝั่งซ้าย",
      category: "ac",
      locationId: "019",
      roomLabel: "ห้อง 019 ห้องดุสิตา",
      intervalDays: 180,
      assigneeEmail: "tiwaga@kku.ac.th",
      assigneeName: "นายทิวากร กาเจริญ",
      lastDoneAt: new Date(now.getTime() - 185 * 86400000).toISOString(),
      nextDueDate: addDaysToIsoDate(now, -5), // Overdue
      notes: "ตรวจเช็กแรงลม ล้างฟิลเตอร์ และเป่าท่อน้ำทิ้งก่อนรอบอบรมใหญ่",
      history: [
        {
          doneAt: new Date(now.getTime() - 185 * 86400000).toISOString(),
          doneByEmail: "tiwaga@kku.ac.th",
          doneByName: "นายทิวากร กาเจริญ",
          note: "ล้างแอร์ใหญ่และตรวจแรงดันน้ำยาเรียบร้อย",
        },
      ],
      isActive: true,
      updatedAt: isoNow,
    },
    {
      id: "PM-IT-01",
      title: "ตรวจเช็ก Access Point Wi-Fi และแบตเตอรี่ UPS ประจำไตรมาส",
      category: "it_computer",
      locationId: "017",
      roomLabel: "ห้อง 017 ห้อง Production",
      intervalDays: 90,
      assigneeEmail: "chalpr@kku.ac.th",
      assigneeName: "นายชาลี พรหมอินทร์",
      lastDoneAt: new Date(now.getTime() - 82 * 86400000).toISOString(),
      nextDueDate: addDaysToIsoDate(now, 8), // Due soon
      notes: "ทดสอบการสำรองไฟ UPS 15 นาที และตรวจสอบความเร็ว Wi-Fi ชั้น 5",
      history: [],
      isActive: true,
      updatedAt: isoNow,
    },
    {
      id: "PM-EL-01",
      title: "ตรวจเช็กระบบแสงสว่างและปลั๊กไฟห้องผู้บริหาร",
      category: "electrical",
      locationId: "011",
      roomLabel: "ห้อง 011 ห้องผู้อำนวยการสำนักบริการวิชาการ",
      intervalDays: 60,
      assigneeEmail: "tiwaga@kku.ac.th",
      assigneeName: "นายทิวากร กาเจริญ",
      lastDoneAt: new Date(now.getTime() - 20 * 86400000).toISOString(),
      nextDueDate: addDaysToIsoDate(now, 40), // Scheduled
      notes: "ตรวจสอบความสว่างหลอดไฟ LED และเต้ารับทุกจุด",
      history: [],
      isActive: true,
      updatedAt: isoNow,
    },
    {
      id: "PM-SN-01",
      title: "ตรวจเช็กก๊อกน้ำ สายฉีดชำระ และชักโครกห้องน้ำส่วนกลาง",
      category: "sanitary",
      locationId: "C01-M",
      roomLabel: "ห้อง C01-M ห้องน้ำชาย ฝั่งทิศตะวันออก",
      intervalDays: 30,
      assigneeEmail: "tiwaga@kku.ac.th",
      assigneeName: "นายทิวากร กาเจริญ",
      lastDoneAt: new Date(now.getTime() - 25 * 86400000).toISOString(),
      nextDueDate: addDaysToIsoDate(now, 5), // Due soon
      notes: "ตรวจรอยรั่วซึมและแรงดันน้ำทุกห้องน้ำส่วนกลางชั้น 5",
      history: [],
      isActive: true,
      updatedAt: isoNow,
    },
  ];
}

function readDemoPm(): PmSchedule[] {
  if (typeof window === "undefined") return createInitialDemoPmSchedules();
  const raw = window.localStorage.getItem(PM_STORAGE_KEY);
  if (!raw) {
    const init = createInitialDemoPmSchedules();
    window.localStorage.setItem(PM_STORAGE_KEY, JSON.stringify(init));
    return init;
  }
  return JSON.parse(raw) as PmSchedule[];
}

function writeDemoPm(list: PmSchedule[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(PM_STORAGE_KEY, JSON.stringify(list));
}

export async function fetchPmSchedules(): Promise<PmSchedule[]> {
  const fb = getFirebaseClient();
  if (!fb) {
    return [...readDemoPm()].sort((a, b) =>
      a.nextDueDate.localeCompare(b.nextDueDate)
    );
  }
  const snap = await getDocs(collection(fb.db, "pm_schedules"));
  if (snap.empty) return createInitialDemoPmSchedules();
  return snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as Omit<PmSchedule, "id">) }))
    .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));
}

export async function createPmSchedule(
  input: {
    title: string;
    category: RepairCategory;
    location: OasLocation;
    intervalDays: number;
    nextDueDate: string;
    assignee: OasUser;
    notes: string;
  }
): Promise<PmSchedule> {
  const nowIso = new Date().toISOString();
  const id = `PM-${Date.now()}`;
  const item: PmSchedule = {
    id,
    title: input.title.trim(),
    category: input.category,
    locationId: input.location.id,
    roomLabel: `ห้อง ${input.location.roomCode} ${input.location.name}`,
    intervalDays: Math.max(7, Number(input.intervalDays) || 30),
    assigneeEmail: input.assignee.email.toLowerCase(),
    assigneeName: input.assignee.fullName,
    lastDoneAt: null,
    nextDueDate: input.nextDueDate,
    notes: input.notes.trim(),
    history: [],
    isActive: true,
    updatedAt: nowIso,
  };

  const fb = getFirebaseClient();
  if (!fb) {
    writeDemoPm([item, ...readDemoPm()]);
    return item;
  }
  await setDoc(doc(fb.db, "pm_schedules", id), item);
  return item;
}

export async function completePmCycle(
  pm: PmSchedule,
  note: string,
  actor: OasUser
): Promise<PmSchedule> {
  const now = new Date();
  const nowIso = now.toISOString();
  const nextDueDate = addDaysToIsoDate(now, pm.intervalDays);
  const entry = {
    doneAt: nowIso,
    doneByEmail: actor.email.toLowerCase(),
    doneByName: actor.fullName,
    note: note.trim() || "ตรวจเช็กและบำรุงรักษาตามรอบเรียบร้อย",
  };

  const updated: PmSchedule = {
    ...pm,
    lastDoneAt: nowIso,
    nextDueDate,
    history: [entry, ...pm.history],
    updatedAt: nowIso,
  };

  const fb = getFirebaseClient();
  if (!fb) {
    writeDemoPm(readDemoPm().map((item) => (item.id === pm.id ? updated : item)));
    return updated;
  }
  await updateDoc(doc(fb.db, "pm_schedules", pm.id), {
    lastDoneAt: nowIso,
    nextDueDate,
    history: updated.history,
    updatedAt: nowIso,
  });
  return updated;
}

// ============================================================
// CSV Export Helpers (UTF-8 with BOM for Excel Thai)
// ============================================================

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function downloadCsvFile(filename: string, headers: string[], rows: unknown[][]) {
  const bom = "\uFEFF";
  const csvBody = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((r) => r.map(escapeCsvCell).join(",")),
  ].join("\r\n");

  const blob = new Blob([bom + csvBody], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportTicketsCsv(tickets: RepairTicket[]) {
  const headers = [
    "เลขใบงาน",
    "วันที่แจ้ง",
    "รหัสห้อง",
    "ชื่อห้อง",
    "หมวดหมู่",
    "หัวข้อปัญหา",
    "ความเร่งด่วน",
    "สถานะ",
    "ผู้แจ้ง",
    "ผู้รับผิดชอบ",
    "วันที่ปิดงาน",
    "คะแนนประเมิน",
    "ใบจัดหาอ้างอิง",
  ];
  const rows = tickets.map((t) => [
    t.ticketNo,
    t.createdAt,
    t.location.roomCode,
    t.location.name,
    CATEGORY_MAP[t.category].label,
    t.title,
    t.priority,
    STATUS_META[t.status].label,
    t.requester.fullName,
    t.assignee?.fullName ?? "-",
    t.completedAt ?? "-",
    t.rating?.score ?? "-",
    t.procurementId ?? "-",
  ]);
  const stamp = new Date().toISOString().slice(0, 10);
  downloadCsvFile(`oas-kku-repair-tickets-${stamp}.csv`, headers, rows);
}

export function exportStockTxCsv(txs: StockTransaction[]) {
  const headers = [
    "วันที่ทำรายการ",
    "ประเภท",
    "รหัส SKU",
    "ชื่ออะไหล่",
    "จำนวน",
    "คงเหลือหลังทำรายการ",
    "ใบแจ้งซ่อมอ้างอิง",
    "ผู้ทำรายการ",
    "หมายเหตุ",
  ];
  const rows = txs.map((tx) => [
    tx.createdAt,
    tx.type,
    tx.itemSku,
    tx.itemName,
    tx.qty,
    tx.balanceAfter,
    tx.ticketId ?? "-",
    tx.performedByName,
    tx.note,
  ]);
  const stamp = new Date().toISOString().slice(0, 10);
  downloadCsvFile(`oas-kku-stock-015-history-${stamp}.csv`, headers, rows);
}

export function exportProcurementsCsv(prs: ProcurementRequest[]) {
  const headers = [
    "เลขใบจัดหา",
    "วันที่สร้าง",
    "ใบแจ้งซ่อม",
    "สถานที่",
    "เรื่อง",
    "วงเงินรวม (บาท)",
    "สถานะ",
    "ผู้ขอ",
    "แหล่งงบประมาณ",
  ];
  const rows = prs.map((p) => [
    p.prNo,
    p.createdAt,
    p.ticketNo,
    p.roomLabel,
    p.subject,
    p.totalAmount,
    p.status,
    p.createdByName,
    p.budgetSource,
  ]);
  const stamp = new Date().toISOString().slice(0, 10);
  downloadCsvFile(`oas-kku-procurements-${stamp}.csv`, headers, rows);
}
