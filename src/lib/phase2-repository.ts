import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import rawInventory from "../../seed-inventory.json";
import { getFirebaseClient } from "@/lib/firebase";
import {
  formatPrNo,
  getCurrentThaiYearKey,
} from "@/lib/constants";
import { dispatchNotification } from "@/lib/repository";
import type {
  InventoryItem,
  OasUser,
  ProcurementApprovalStep,
  ProcurementLineItem,
  ProcurementRequest,
  ProcurementStatus,
  ProcurementType,
  ProcurementVatMode,
  RepairCategory,
  RepairTicket,
  StockTransaction,
  StockTransactionType,
  TicketUsedPart,
} from "@/types/repair";

export const SEED_INVENTORY: InventoryItem[] = rawInventory as InventoryItem[];

const P2_STORAGE_KEYS = {
  inventory: "oas_repair_demo_inventory_v1",
  stockTx: "oas_repair_demo_stock_tx_v1",
  procurements: "oas_repair_demo_procurements_v1",
  prSeq: "oas_repair_demo_pr_seq_v1",
  tickets: "oas_repair_demo_tickets_v1",
  logs: "oas_repair_demo_logs_v1",
};

const INSTANT_PRINT_STORAGE_KEY = "oas_repair_instant_print_pr_v1";

export function saveInstantPrintDraft(draft: ProcurementRequest): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(
    INSTANT_PRINT_STORAGE_KEY,
    JSON.stringify(draft)
  );
}

export function readInstantPrintDraft(): ProcurementRequest | null {
  if (typeof window === "undefined") return null;
  const raw = window.sessionStorage.getItem(INSTANT_PRINT_STORAGE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as ProcurementRequest;
  } catch {
    return null;
  }
}

export interface StandaloneProcurementInput {
  type: ProcurementType;
  category?: RepairCategory;
  roomLabel?: string;
  subject?: string;
  reason?: string;
  budgetSource?: string;
  sarabanPrefix?: string;
  docSeq?: string;
  docDateText?: string;
  requesterTel?: string;
  materialTypeLabel?: string;
  usageFor: string;
  neededDateText?: string;
  vatMode: ProcurementVatMode;
  coSignerName?: string;
  coSignerPosition?: string;
  committeeMembers?: string[];
  items: Array<{
    name: string;
    spec?: string;
    qty: number;
    unit: string;
    unitPrice: number;
    totalPrice?: number;
    note?: string;
    isSubItem?: boolean;
  }>;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

export function computeProcurementTotals(
  items: ProcurementLineItem[],
  vatMode: ProcurementVatMode
): {
  subtotalAmount: number | null;
  vatAmount: number | null;
  totalAmount: number;
} {
  const rawSum = round2(
    items.reduce((s, i) => s + (Number(i.totalPrice) || 0), 0)
  );
  if (vatMode === "blank") {
    return { subtotalAmount: null, vatAmount: null, totalAmount: 0 };
  }
  if (vatMode === "included") {
    if (rawSum <= 0) {
      return { subtotalAmount: 0, vatAmount: 0, totalAmount: 0 };
    }
    const totalAmount = rawSum;
    const subtotalAmount = round2(totalAmount / 1.07);
    const vatAmount = round2(totalAmount - subtotalAmount);
    return { subtotalAmount, vatAmount, totalAmount };
  }
  if (vatMode === "added") {
    const subtotalAmount = rawSum;
    const vatAmount = round2(rawSum * 0.07);
    const totalAmount = round2(rawSum + vatAmount);
    return { subtotalAmount, vatAmount, totalAmount };
  }
  // "none"
  return { subtotalAmount: rawSum, vatAmount: 0, totalAmount: rawSum };
}

export function normalizeProcurementLineItems(
  items: StandaloneProcurementInput["items"],
  vatMode: ProcurementVatMode
): ProcurementLineItem[] {
  return items
    .filter((i) => i.name.trim())
    .map((i) => {
      const qty = Math.max(0, Number(i.qty) || 0);
      const unitPrice =
        vatMode === "blank" ? 0 : Math.max(0, Number(i.unitPrice) || 0);
      const computedLine =
        vatMode === "blank"
          ? 0
          : i.totalPrice !== undefined && Number(i.totalPrice) > 0 && qty === 0
          ? round2(Number(i.totalPrice))
          : round2(qty * unitPrice);
      return {
        name: i.name.trim(),
        spec: (i.spec ?? "").trim(),
        qty,
        unit: (i.unit ?? "").trim(),
        unitPrice,
        totalPrice: computedLine,
        note: (i.note ?? "").trim(),
        isSubItem: Boolean(i.isSubItem),
      };
    });
}

export function buildProcurementDraftObject(
  input: StandaloneProcurementInput,
  actor: OasUser,
  prNo = "DRAFT",
  linkedTicket?: RepairTicket | null
): Omit<ProcurementRequest, "id"> {
  const cleanItems = normalizeProcurementLineItems(input.items, input.vatMode);
  if (cleanItems.length === 0) {
    throw new Error("กรุณาระบุรายการวัสดุหรือค่าจ้างอย่างน้อย 1 รายการ");
  }

  const { subtotalAmount, vatAmount, totalAmount } = computeProcurementTotals(
    cleanItems,
    input.vatMode
  );
  const nowIso = new Date().toISOString();
  const cleanCommittee = (input.committeeMembers ?? [])
    .map((m) => m.trim())
    .filter(Boolean);

  return {
    prNo,
    ticketId: linkedTicket?.id ?? "",
    ticketNo: linkedTicket?.ticketNo ?? "",
    roomLabel: linkedTicket
      ? `ห้อง ${linkedTicket.location.roomCode} ${linkedTicket.location.name}`
      : (input.roomLabel ?? "").trim(),
    category: input.category ?? linkedTicket?.category ?? "other",
    type: input.type,
    subject:
      (input.subject ?? "").trim() ||
      `ขอให้จัดหาพัสดุ/จัดจ้าง (${input.usageFor.trim()})`,
    reason: (input.reason ?? input.usageFor).trim(),
    budgetSource:
      (input.budgetSource ?? "").trim() ||
      "เงินรายได้สำนักบริการวิชาการ ประจำปีงบประมาณ 2569",
    sarabanPrefix:
      (input.sarabanPrefix ?? "").trim() ||
      actor.sarabanPrefix ||
      "อว 660206.1/",
    departmentMain: actor.departmentMain || "กองบริหารงานสำนัก",
    departmentSub: actor.departmentSub || "",
    items: cleanItems,
    totalAmount,
    photos: linkedTicket?.photosBefore ?? [],
    status: "pending_approver_1",
    approvals: [],
    createdBy: actor.email.toLowerCase(),
    createdByName: actor.fullName,
    createdByPosition: actor.position,
    createdAt: nowIso,
    updatedAt: nowIso,
    docSeq: (input.docSeq ?? "").trim(),
    docDateText: (input.docDateText ?? "").trim(),
    requesterTel: (input.requesterTel ?? actor.tel ?? "50400").trim(),
    materialTypeLabel: (
      input.materialTypeLabel ??
      (input.type === "hire_contractor" ? "ค่าจ้างเหมา" : "วัสดุสำนักงาน")
    ).trim(),
    usageFor: input.usageFor.trim(),
    neededDateText: (input.neededDateText ?? "").trim(),
    vatMode: input.vatMode,
    subtotalAmount,
    vatAmount,
    coSignerName: (input.coSignerName ?? "นายประหยัด สืบเมืองซ้าย").trim(),
    coSignerPosition: (
      input.coSignerPosition ?? "รักษาการผู้อำนวยการกองบริหารงานฯ"
    ).trim(),
    committeeMembers:
      cleanCommittee.length > 0 ? cleanCommittee : [actor.fullName],
  };
}

export function resetPhase2DemoData(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(P2_STORAGE_KEYS.inventory);
  window.localStorage.removeItem(P2_STORAGE_KEYS.stockTx);
  window.localStorage.removeItem(P2_STORAGE_KEYS.procurements);
  window.localStorage.removeItem(P2_STORAGE_KEYS.prSeq);
}

function createInitialDemoProcurements(): ProcurementRequest[] {
  const now = Date.now();
  const h = (hoursAgo: number) =>
    new Date(now - hoursAgo * 60 * 60 * 1000).toISOString();

  return [
    {
      id: "PR-69-0001",
      prNo: "PR-69-0001",
      ticketId: "REP-69-0001",
      ticketNo: "REP-69-0001",
      roomLabel: "ห้อง 019 ห้องดุสิตา",
      category: "ac",
      type: "hire_contractor",
      subject:
        "ขออนุมัติจ้างเหมาล้างเครื่องปรับอากาศและเติมน้ำยา ห้อง 019 ห้องดุสิตา (อ้างอิง REP-69-0001)",
      reason:
        "เครื่องปรับอากาศห้องดุสิตาไม่เย็นและมีน้ำหยดใกล้โต๊ะวิทยากร จำเป็นต้องล้างใหญ่และตรวจเช็กรอยรั่วก่อนจัดอบรม",
      budgetSource: "เงินรายได้สำนักบริการวิชาการ ประจำปีงบประมาณ 2569",
      sarabanPrefix: "อว 660206.1/",
      departmentMain: "กองบริหารงานสำนัก",
      departmentSub: "1. ภารกิจสารสนเทศและบริหารงานทั่วไป",
      items: [
        {
          name: "ค่าจ้างเหมาล้างเครื่องปรับอากาศแบบแขวนขนาด 36,000 BTU",
          spec: "ล้างคอยล์เย็น-คอยล์ร้อน พร้อมเป่าท่อน้ำทิ้ง",
          qty: 2,
          unit: "เครื่อง",
          unitPrice: 1200,
          totalPrice: 2400,
        },
        {
          name: "ค่าตรวจเช็กและเติมน้ำยาแอร์ R32",
          spec: "รวมค่าแรงและอุปกรณ์สิ้นเปลือง",
          qty: 1,
          unit: "งาน",
          unitPrice: 800,
          totalPrice: 800,
        },
      ],
      totalAmount: 3200,
      photos: [],
      status: "pending_approver_1",
      approvals: [],
      createdBy: "tiwaga@kku.ac.th",
      createdByName: "นายทิวากร กาเจริญ",
      createdByPosition: "นักวิชาการโสตทัศนศึกษา",
      createdAt: h(1.5),
      updatedAt: h(1.5),
    },
  ];
}

function readDemoInventory(): InventoryItem[] {
  if (typeof window === "undefined") return SEED_INVENTORY;
  const raw = window.localStorage.getItem(P2_STORAGE_KEYS.inventory);
  if (!raw) {
    window.localStorage.setItem(
      P2_STORAGE_KEYS.inventory,
      JSON.stringify(SEED_INVENTORY)
    );
    return SEED_INVENTORY;
  }
  return JSON.parse(raw) as InventoryItem[];
}

function writeDemoInventory(items: InventoryItem[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(P2_STORAGE_KEYS.inventory, JSON.stringify(items));
}

function readDemoStockTx(): StockTransaction[] {
  if (typeof window === "undefined") return [];
  const raw = window.localStorage.getItem(P2_STORAGE_KEYS.stockTx);
  if (!raw) return [];
  return JSON.parse(raw) as StockTransaction[];
}

function writeDemoStockTx(txs: StockTransaction[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(P2_STORAGE_KEYS.stockTx, JSON.stringify(txs));
}

function readDemoProcurements(): { items: ProcurementRequest[]; seq: number } {
  if (typeof window === "undefined") {
    return { items: createInitialDemoProcurements(), seq: 1 };
  }
  const raw = window.localStorage.getItem(P2_STORAGE_KEYS.procurements);
  const rawSeq = window.localStorage.getItem(P2_STORAGE_KEYS.prSeq);
  if (!raw) {
    const init = createInitialDemoProcurements();
    window.localStorage.setItem(
      P2_STORAGE_KEYS.procurements,
      JSON.stringify(init)
    );
    window.localStorage.setItem(P2_STORAGE_KEYS.prSeq, "1");
    return { items: init, seq: 1 };
  }
  return {
    items: JSON.parse(raw) as ProcurementRequest[],
    seq: Number(rawSeq || "1"),
  };
}

function writeDemoProcurements(items: ProcurementRequest[], seq: number): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    P2_STORAGE_KEYS.procurements,
    JSON.stringify(items)
  );
  window.localStorage.setItem(P2_STORAGE_KEYS.prSeq, String(seq));
}

// ============================================================
// 1. INVENTORY (คลัง Stock ห้อง 015)
// ============================================================

export async function fetchInventory(): Promise<InventoryItem[]> {
  const fb = getFirebaseClient();
  if (!fb) {
    return readDemoInventory();
  }
  const snap = await getDocs(collection(fb.db, "inventory"));
  if (snap.empty) return SEED_INVENTORY;
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<InventoryItem, "id">),
  }));
}

export async function fetchStockTransactions(): Promise<StockTransaction[]> {
  const fb = getFirebaseClient();
  if (!fb) {
    return [...readDemoStockTx()].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
  const q = query(
    collection(fb.db, "stock_transactions"),
    orderBy("createdAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<StockTransaction, "id">),
  }));
}

export async function createInventoryItem(
  input: {
    sku: string;
    name: string;
    category: RepairCategory;
    unit: string;
    qtyOnHand: number;
    minStock: number;
    unitPrice: number;
    locationNote: string;
  },
  actor: OasUser
): Promise<InventoryItem> {
  const nowIso = new Date().toISOString();
  const id = `INV-${Date.now()}`;
  const item: InventoryItem = {
    id,
    sku: input.sku.trim().toUpperCase(),
    name: input.name.trim(),
    category: input.category,
    unit: input.unit.trim() || "ชิ้น",
    qtyOnHand: Math.max(0, Number(input.qtyOnHand) || 0),
    minStock: Math.max(0, Number(input.minStock) || 0),
    unitPrice: Math.max(0, Number(input.unitPrice) || 0),
    locationNote: input.locationNote.trim() || "ห้อง 015 ห้องเก็บพัสดุ",
    updatedAt: nowIso,
  };

  const txData: Omit<StockTransaction, "id"> = {
    itemId: id,
    itemSku: item.sku,
    itemName: item.name,
    type: "IN",
    qty: item.qtyOnHand,
    balanceAfter: item.qtyOnHand,
    ticketId: null,
    note: "เพิ่มรายการอะไหล่ใหม่เข้าคลังห้อง 015",
    performedBy: actor.email.toLowerCase(),
    performedByName: actor.fullName,
    createdAt: nowIso,
  };

  const fb = getFirebaseClient();
  if (!fb) {
    const list = readDemoInventory();
    writeDemoInventory([item, ...list]);
    if (item.qtyOnHand > 0) {
      const txs = readDemoStockTx();
      writeDemoStockTx([{ id: `tx-${Date.now()}`, ...txData }, ...txs]);
    }
    return item;
  }

  await setDoc(doc(fb.db, "inventory", id), item);
  if (item.qtyOnHand > 0) {
    await addDoc(collection(fb.db, "stock_transactions"), txData);
  }
  return item;
}

export async function adjustInventoryStock(
  item: InventoryItem,
  type: Extract<StockTransactionType, "IN" | "ADJUST">,
  qtyInput: number,
  note: string,
  actor: OasUser
): Promise<InventoryItem> {
  const nowIso = new Date().toISOString();
  const nextQty =
    type === "IN"
      ? item.qtyOnHand + Math.max(1, qtyInput)
      : Math.max(0, qtyInput);

  const txData: Omit<StockTransaction, "id"> = {
    itemId: item.id,
    itemSku: item.sku,
    itemName: item.name,
    type,
    qty: Math.abs(type === "IN" ? qtyInput : nextQty - item.qtyOnHand),
    balanceAfter: nextQty,
    ticketId: null,
    note:
      note.trim() ||
      (type === "IN" ? "รับพัสดุเข้าคลังห้อง 015" : "ปรับปรุงยอดสต็อกคงเหลือ"),
    performedBy: actor.email.toLowerCase(),
    performedByName: actor.fullName,
    createdAt: nowIso,
  };

  const updated: InventoryItem = {
    ...item,
    qtyOnHand: nextQty,
    updatedAt: nowIso,
  };

  const fb = getFirebaseClient();
  if (!fb) {
    const list = readDemoInventory().map((i) =>
      i.id === item.id ? updated : i
    );
    writeDemoInventory(list);
    writeDemoStockTx([
      { id: `tx-${Date.now()}`, ...txData },
      ...readDemoStockTx(),
    ]);
    return updated;
  }

  await updateDoc(doc(fb.db, "inventory", item.id), {
    qtyOnHand: nextQty,
    updatedAt: nowIso,
  });
  await addDoc(collection(fb.db, "stock_transactions"), txData);
  return updated;
}

/**
 * ช่างเบิกอะไหล่จากคลังห้อง 015 ตัดสต็อกด้วย Transaction
 * ตรงตาม firestore.rules:
 * - inventory/{itemId}: onlyUpdating(['qtyOnHand', 'updatedAt']) && qtyOnHand >= 0 && qtyOnHand < resource.data.qtyOnHand
 * - stock_transactions: type == 'OUT' && qty > 0 && performedBy == userEmail()
 * - tickets/{ticketId}: onlyUpdating(['usedParts', 'updatedAt'])
 */
export async function withdrawPartForTicket(
  ticket: RepairTicket,
  item: InventoryItem,
  qty: number,
  note: string,
  actor: OasUser
): Promise<{
  updatedTicket: RepairTicket;
  updatedItem: InventoryItem;
  lowStockTriggered: boolean;
}> {
  if (qty <= 0) {
    throw new Error("จำนวนที่เบิกต้องมากกว่า 0");
  }
  if (qty > item.qtyOnHand) {
    throw new Error(`สต็อกคงเหลือไม่พอ (คงเหลือ ${item.qtyOnHand} ${item.unit})`);
  }

  const nowIso = new Date().toISOString();
  const newUsedPart: TicketUsedPart = {
    itemId: item.id,
    sku: item.sku,
    name: item.name,
    qty,
    unit: item.unit,
    unitPrice: item.unitPrice,
  };
  const nextUsedParts = [...ticket.usedParts, newUsedPart];

  const fb = getFirebaseClient();
  let newQty = item.qtyOnHand - qty;

  if (!fb) {
    const invList = readDemoInventory();
    const target = invList.find((i) => i.id === item.id);
    if (!target || target.qtyOnHand < qty) {
      throw new Error("สต็อกคงเหลือไม่พอสำหรับการเบิก");
    }
    newQty = target.qtyOnHand - qty;
    const nextInvList = invList.map((i) =>
      i.id === item.id ? { ...i, qtyOnHand: newQty, updatedAt: nowIso } : i
    );
    writeDemoInventory(nextInvList);

    const txRecord: StockTransaction = {
      id: `tx-${Date.now()}`,
      itemId: item.id,
      itemSku: item.sku,
      itemName: item.name,
      type: "OUT",
      qty,
      balanceAfter: newQty,
      ticketId: ticket.id,
      note: note.trim() || `เบิกใช้ซ่อมใบงาน ${ticket.ticketNo}`,
      performedBy: actor.email.toLowerCase(),
      performedByName: actor.fullName,
      createdAt: nowIso,
    };
    writeDemoStockTx([txRecord, ...readDemoStockTx()]);

    // อัปเดต tickets & logs ใน localStorage
    const rawTickets = window.localStorage.getItem(P2_STORAGE_KEYS.tickets);
    const ticketsList: RepairTicket[] = rawTickets ? JSON.parse(rawTickets) : [];
    const updatedTicket: RepairTicket = {
      ...ticket,
      usedParts: nextUsedParts,
      updatedAt: nowIso,
    };
    window.localStorage.setItem(
      P2_STORAGE_KEYS.tickets,
      JSON.stringify(
        ticketsList.map((t) => (t.id === ticket.id ? updatedTicket : t))
      )
    );

    const rawLogs = window.localStorage.getItem(P2_STORAGE_KEYS.logs);
    const logsMap = rawLogs ? JSON.parse(rawLogs) : {};
    logsMap[ticket.id] = [
      {
        id: `log-${Date.now()}`,
        action: "note_added",
        fromStatus: ticket.status,
        toStatus: ticket.status,
        actionBy: actor.email.toLowerCase(),
        actorName: actor.fullName,
        note: `เบิกอะไหล่ห้อง 015: ${item.name} จำนวน ${qty} ${item.unit} (คงเหลือ ${newQty} ${item.unit})`,
        createdAt: nowIso,
      },
      ...(logsMap[ticket.id] ?? []),
    ];
    window.localStorage.setItem(P2_STORAGE_KEYS.logs, JSON.stringify(logsMap));

    const updatedItem: InventoryItem = {
      ...item,
      qtyOnHand: newQty,
      updatedAt: nowIso,
    };
    const lowStockTriggered = newQty <= item.minStock;
    if (lowStockTriggered) {
      await dispatchNotification({
        event: "low_stock_alert",
        inventoryItem: updatedItem,
        ticket: updatedTicket,
        actorName: actor.fullName,
        note: `อะไหล่ ${item.name} คงเหลือ ${newQty} ${item.unit} (ต่ำกว่าจุดสั่งซื้อ ${item.minStock})`,
      });
    }
    return { updatedTicket, updatedItem, lowStockTriggered };
  }

  // Firebase Firestore Mode: runTransaction()
  const invRef = doc(fb.db, "inventory", item.id);
  const ticketRef = doc(fb.db, "tickets", ticket.id);

  newQty = await runTransaction(fb.db, async (tx) => {
    const snap = await tx.get(invRef);
    if (!snap.exists()) throw new Error("ไม่พบรายการอะไหล่ในคลัง");
    const currentQty = Number(snap.data().qtyOnHand || 0);
    if (currentQty < qty) {
      throw new Error(`สต็อกคงเหลือไม่พอ (คงเหลือ ${currentQty})`);
    }
    const updatedQty = currentQty - qty;
    tx.update(invRef, { qtyOnHand: updatedQty, updatedAt: nowIso });
    tx.update(ticketRef, { usedParts: nextUsedParts, updatedAt: nowIso });
    return updatedQty;
  });

  await addDoc(collection(fb.db, "stock_transactions"), {
    itemId: item.id,
    itemSku: item.sku,
    itemName: item.name,
    type: "OUT",
    qty,
    balanceAfter: newQty,
    ticketId: ticket.id,
    note: note.trim() || `เบิกใช้ซ่อมใบงาน ${ticket.ticketNo}`,
    performedBy: actor.email.toLowerCase(),
    performedByName: actor.fullName,
    createdAt: nowIso,
  });

  await addDoc(collection(fb.db, "tickets", ticket.id, "logs"), {
    action: "note_added",
    fromStatus: ticket.status,
    toStatus: ticket.status,
    actionBy: actor.email.toLowerCase(),
    actorName: actor.fullName,
    note: `เบิกอะไหล่ห้อง 015: ${item.name} จำนวน ${qty} ${item.unit} (คงเหลือ ${newQty} ${item.unit})`,
    createdAt: nowIso,
  });

  const updatedTicket: RepairTicket = {
    ...ticket,
    usedParts: nextUsedParts,
    updatedAt: nowIso,
  };
  const updatedItem: InventoryItem = {
    ...item,
    qtyOnHand: newQty,
    updatedAt: nowIso,
  };
  const lowStockTriggered = newQty <= item.minStock;
  if (lowStockTriggered) {
    await dispatchNotification({
      event: "low_stock_alert",
      inventoryItem: updatedItem,
      ticket: updatedTicket,
      actorName: actor.fullName,
      note: `อะไหล่ ${item.name} คงเหลือ ${newQty} ${item.unit} (ต่ำกว่าจุดสั่งซื้อ ${item.minStock})`,
    });
  }

  return { updatedTicket, updatedItem, lowStockTriggered };
}

// ============================================================
// 2. PROCUREMENTS (ใบขอจัดหา / อนุมัติ 3 ระดับ)
// ============================================================

export async function fetchProcurements(): Promise<ProcurementRequest[]> {
  const fb = getFirebaseClient();
  if (!fb) {
    return [...readDemoProcurements().items].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }
  const q = query(
    collection(fb.db, "procurements"),
    orderBy("createdAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<ProcurementRequest, "id">),
  }));
}

export async function fetchProcurementById(
  prId: string
): Promise<ProcurementRequest | null> {
  if (prId === "draft") {
    return readInstantPrintDraft();
  }
  const fb = getFirebaseClient();
  if (!fb) {
    return readDemoProcurements().items.find((p) => p.id === prId) ?? null;
  }
  const snap = await getDoc(doc(fb.db, "procurements", prId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<ProcurementRequest, "id">) };
}

export async function createProcurementRequest(
  ticket: RepairTicket,
  input: {
    type: ProcurementType;
    subject: string;
    reason: string;
    budgetSource: string;
    items: Array<{
      name: string;
      spec: string;
      qty: number;
      unit: string;
      unitPrice: number;
    }>;
  },
  actor: OasUser
): Promise<{ procurement: ProcurementRequest; updatedTicket: RepairTicket }> {
  const cleanItems: ProcurementLineItem[] = input.items
    .filter((i) => i.name.trim() && i.qty > 0)
    .map((i) => ({
      name: i.name.trim(),
      spec: i.spec.trim(),
      qty: Number(i.qty),
      unit: i.unit.trim() || "รายการ",
      unitPrice: Math.max(0, Number(i.unitPrice) || 0),
      totalPrice: Number(i.qty) * Math.max(0, Number(i.unitPrice) || 0),
    }));

  if (cleanItems.length === 0) {
    throw new Error("กรุณาระบุรายการวัสดุหรือค่าจ้างอย่างน้อย 1 รายการ");
  }

  const totalAmount = cleanItems.reduce((sum, i) => sum + i.totalPrice, 0);
  const nowIso = new Date().toISOString();
  const fb = getFirebaseClient();

  let prNo: string;
  if (!fb) {
    const store = readDemoProcurements();
    const nextSeq = store.seq + 1;
    prNo = formatPrNo(nextSeq);

    const newPr: ProcurementRequest = {
      id: prNo,
      prNo,
      ticketId: ticket.id,
      ticketNo: ticket.ticketNo,
      roomLabel: `ห้อง ${ticket.location.roomCode} ${ticket.location.name}`,
      category: ticket.category,
      type: input.type,
      subject: input.subject.trim(),
      reason: input.reason.trim(),
      budgetSource:
        input.budgetSource.trim() ||
        "เงินรายได้สำนักบริการวิชาการ ประจำปีงบประมาณ 2569",
      sarabanPrefix: actor.sarabanPrefix || ticket.requester.sarabanPrefix,
      departmentMain: actor.departmentMain || ticket.requester.departmentMain,
      departmentSub: actor.departmentSub || ticket.requester.departmentSub,
      items: cleanItems,
      totalAmount,
      photos: ticket.photosBefore,
      status: "pending_approver_1",
      approvals: [],
      createdBy: actor.email.toLowerCase(),
      createdByName: actor.fullName,
      createdByPosition: actor.position,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    writeDemoProcurements([newPr, ...store.items], nextSeq);

    const updatedTicket: RepairTicket = {
      ...ticket,
      status: "waiting_procurement",
      procurementId: prNo,
      updatedAt: nowIso,
    };

    const rawTickets = window.localStorage.getItem(P2_STORAGE_KEYS.tickets);
    const ticketsList: RepairTicket[] = rawTickets ? JSON.parse(rawTickets) : [];
    window.localStorage.setItem(
      P2_STORAGE_KEYS.tickets,
      JSON.stringify(
        ticketsList.map((t) => (t.id === ticket.id ? updatedTicket : t))
      )
    );

    const rawLogs = window.localStorage.getItem(P2_STORAGE_KEYS.logs);
    const logsMap = rawLogs ? JSON.parse(rawLogs) : {};
    logsMap[ticket.id] = [
      {
        id: `log-${Date.now()}`,
        action: "status_changed",
        fromStatus: ticket.status,
        toStatus: "waiting_procurement",
        actionBy: actor.email.toLowerCase(),
        actorName: actor.fullName,
        note: `สร้างใบขอจัดหา ${prNo} ยอดรวม ${totalAmount.toLocaleString()} บาท ส่งอนุมัติลำดับที่ 1`,
        createdAt: nowIso,
      },
      ...(logsMap[ticket.id] ?? []),
    ];
    window.localStorage.setItem(P2_STORAGE_KEYS.logs, JSON.stringify(logsMap));

    await dispatchNotification({
      event: "pr_created",
      procurement: newPr,
      ticket: updatedTicket,
      actorName: actor.fullName,
    });
    return { procurement: newPr, updatedTicket };
  }

  // Firebase Mode: runTransaction on counters/{thaiYear} updating ONLY ['prSeq']
  const yearKey = getCurrentThaiYearKey();
  const counterRef = doc(fb.db, "counters", yearKey);
  const nextSeq = await runTransaction(fb.db, async (tx) => {
    const snap = await tx.get(counterRef);
    if (snap.exists()) {
      const current = Number(snap.data().prSeq || 0);
      const updated = current + 1;
      tx.update(counterRef, { prSeq: updated });
      return updated;
    }
    tx.set(counterRef, { ticketSeq: 0, prSeq: 1 });
    return 1;
  });

  prNo = formatPrNo(nextSeq);
  const prData: Omit<ProcurementRequest, "id"> = {
    prNo,
    ticketId: ticket.id,
    ticketNo: ticket.ticketNo,
    roomLabel: `ห้อง ${ticket.location.roomCode} ${ticket.location.name}`,
    category: ticket.category,
    type: input.type,
    subject: input.subject.trim(),
    reason: input.reason.trim(),
    budgetSource:
      input.budgetSource.trim() ||
      "เงินรายได้สำนักบริการวิชาการ ประจำปีงบประมาณ 2569",
    sarabanPrefix: actor.sarabanPrefix || ticket.requester.sarabanPrefix,
    departmentMain: actor.departmentMain || ticket.requester.departmentMain,
    departmentSub: actor.departmentSub || ticket.requester.departmentSub,
    items: cleanItems,
    totalAmount,
    photos: ticket.photosBefore,
    status: "pending_approver_1",
    approvals: [],
    createdBy: actor.email.toLowerCase(),
    createdByName: actor.fullName,
    createdByPosition: actor.position,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  await setDoc(doc(fb.db, "procurements", prNo), prData);
  await updateDoc(doc(fb.db, "tickets", ticket.id), {
    status: "waiting_procurement",
    procurementId: prNo,
    updatedAt: nowIso,
  });
  await addDoc(collection(fb.db, "tickets", ticket.id, "logs"), {
    action: "status_changed",
    fromStatus: ticket.status,
    toStatus: "waiting_procurement",
    actionBy: actor.email.toLowerCase(),
    actorName: actor.fullName,
    note: `สร้างใบขอจัดหา ${prNo} ยอดรวม ${totalAmount.toLocaleString()} บาท ส่งอนุมัติลำดับที่ 1`,
    createdAt: nowIso,
  });

  const procurement: ProcurementRequest = { id: prNo, ...prData };
  const updatedTicket: RepairTicket = {
    ...ticket,
    status: "waiting_procurement",
    procurementId: prNo,
    updatedAt: nowIso,
  };

  await dispatchNotification({
    event: "pr_created",
    procurement,
    ticket: updatedTicket,
    actorName: actor.fullName,
  });
  return { procurement, updatedTicket };
}

/**
 * อนุมัติหรือตีกลับใบขอจัดหา ตามลำดับ 3 ขั้นตอนใน firestore.rules:
 * 1. pending_approver_1 -> pending_procurement | rejected
 * 2. pending_procurement -> pending_finance | rejected
 * 3. pending_finance -> approved | rejected
 */
export async function actOnProcurement(
  pr: ProcurementRequest,
  decision: "approved" | "rejected",
  comment: string,
  actor: OasUser
): Promise<ProcurementRequest> {
  const nowIso = new Date().toISOString();

  let step: 1 | 2 | 3 = 1;
  let roleLabel = "ผู้อนุมัติลำดับที่ 1 (หัวหน้าพัสดุ/ผอ.กองฯ)";
  let nextStatus: ProcurementStatus = "rejected";

  if (pr.status === "pending_approver_1") {
    step = 1;
    roleLabel = "ผู้อนุมัติลำดับที่ 1 (หัวหน้าพัสดุ/ผอ.กองฯ)";
    nextStatus = decision === "approved" ? "pending_procurement" : "rejected";
  } else if (pr.status === "pending_procurement") {
    step = 2;
    roleLabel = "ผู้อนุมัติลำดับที่ 2 (เจ้าหน้าที่พัสดุ)";
    nextStatus = decision === "approved" ? "pending_finance" : "rejected";
  } else if (pr.status === "pending_finance") {
    step = 3;
    roleLabel = "ผู้อนุมัติลำดับที่ 3 (เจ้าหน้าที่การเงิน)";
    nextStatus = decision === "approved" ? "approved" : "rejected";
  } else {
    throw new Error("ใบขอจัดหานี้ไม่อยู่ในสถานะที่รออนุมัติ");
  }

  const approvalRecord: ProcurementApprovalStep = {
    step,
    roleLabel,
    decision,
    actorEmail: actor.email.toLowerCase(),
    actorName: actor.fullName,
    actorPosition: actor.position,
    comment:
      comment.trim() ||
      (decision === "approved" ? "เห็นชอบ/อนุมัติตามเสนอ" : "ส่งกลับเพื่อแก้ไข"),
    actedAt: nowIso,
  };

  const nextApprovals = [...pr.approvals, approvalRecord];
  const updatedPr: ProcurementRequest = {
    ...pr,
    status: nextStatus,
    approvals: nextApprovals,
    updatedAt: nowIso,
  };

  const fb = getFirebaseClient();
  if (!fb) {
    const store = readDemoProcurements();
    writeDemoProcurements(
      store.items.map((p) => (p.id === pr.id ? updatedPr : p)),
      store.seq
    );

    if (nextStatus === "approved" && pr.ticketId) {
      const rawTickets = window.localStorage.getItem(P2_STORAGE_KEYS.tickets);
      const ticketsList: RepairTicket[] = rawTickets ? JSON.parse(rawTickets) : [];
      window.localStorage.setItem(
        P2_STORAGE_KEYS.tickets,
        JSON.stringify(
          ticketsList.map((t) =>
            t.id === pr.ticketId
              ? { ...t, status: "approved_procurement", updatedAt: nowIso }
              : t
          )
        )
      );

      const rawLogs = window.localStorage.getItem(P2_STORAGE_KEYS.logs);
      const logsMap = rawLogs ? JSON.parse(rawLogs) : {};
      logsMap[pr.ticketId] = [
        {
          id: `log-${Date.now()}`,
          action: "status_changed",
          fromStatus: "waiting_procurement",
          toStatus: "approved_procurement",
          actionBy: actor.email.toLowerCase(),
          actorName: actor.fullName,
          note: `ใบขอจัดหา ${pr.prNo} ผ่านการอนุมัติครบทั้ง 3 ขั้นตอนแล้ว พร้อมดำเนินการซ่อม`,
          createdAt: nowIso,
        },
        ...(logsMap[pr.ticketId] ?? []),
      ];
      window.localStorage.setItem(P2_STORAGE_KEYS.logs, JSON.stringify(logsMap));
    }
  } else {
    // ตรงตาม firestore.rules: onlyUpdating(['status', 'approvals', 'updatedAt'])
    await updateDoc(doc(fb.db, "procurements", pr.id), {
      status: nextStatus,
      approvals: nextApprovals,
      updatedAt: nowIso,
    });

    if (nextStatus === "approved" && pr.ticketId) {
      // ตรงตาม firestore.rules: onlyUpdating(['status', 'procurementId', 'updatedAt'])
      await updateDoc(doc(fb.db, "tickets", pr.ticketId), {
        status: "approved_procurement",
        updatedAt: nowIso,
      });
      await addDoc(collection(fb.db, "tickets", pr.ticketId, "logs"), {
        action: "status_changed",
        fromStatus: "waiting_procurement",
        toStatus: "approved_procurement",
        actionBy: actor.email.toLowerCase(),
        actorName: actor.fullName,
        note: `ใบขอจัดหา ${pr.prNo} ผ่านการอนุมัติครบทั้ง 3 ขั้นตอนแล้ว พร้อมดำเนินการซ่อม`,
        createdAt: nowIso,
      });
    }
  }

  await dispatchNotification({
    event:
      decision === "rejected"
        ? "pr_rejected"
        : nextStatus === "approved"
        ? "pr_approved"
        : "pr_step_approved",
    procurement: updatedPr,
    actorName: actor.fullName,
    note: approvalRecord.comment,
  });

  return updatedPr;
}

/**
 * ช่างส่งใบขอจัดหาที่ถูกตีกลับ (rejected) เข้าคิวอนุมัติใหม่อีกครั้ง
 */
export async function resubmitProcurement(
  pr: ProcurementRequest,
  patch: { subject: string; reason: string; budgetSource: string },
  actor: OasUser
): Promise<ProcurementRequest> {
  const nowIso = new Date().toISOString();
  const updated: ProcurementRequest = {
    ...pr,
    subject: patch.subject.trim(),
    reason: patch.reason.trim(),
    budgetSource: patch.budgetSource.trim(),
    status: "pending_approver_1",
    updatedAt: nowIso,
  };

  const fb = getFirebaseClient();
  if (!fb) {
    const store = readDemoProcurements();
    writeDemoProcurements(
      store.items.map((p) => (p.id === pr.id ? updated : p)),
      store.seq
    );
    return updated;
  }

  await updateDoc(doc(fb.db, "procurements", pr.id), {
    subject: updated.subject,
    reason: updated.reason,
    budgetSource: updated.budgetSource,
    status: "pending_approver_1",
    updatedAt: nowIso,
  });
  await dispatchNotification({
    event: "pr_created",
    procurement: updated,
    actorName: actor.fullName,
    note: "แก้ไขและส่งขออนุมัติใหม่อีกครั้ง",
  });
  return updated;
}

/**
 * สร้างใบขอให้จัดหาพัสดุ/จัดจ้างแบบคีย์อิสระ (หรือเชื่อมใบงานซ่อมถ้ามี linkedTicket)
 */
export async function createStandaloneProcurement(
  input: StandaloneProcurementInput,
  actor: OasUser,
  linkedTicket?: RepairTicket | null
): Promise<{ procurement: ProcurementRequest; updatedTicket?: RepairTicket }> {
  const draftBase = buildProcurementDraftObject(input, actor, "PENDING", linkedTicket);
  const nowIso = draftBase.createdAt;
  const fb = getFirebaseClient();

  if (!fb) {
    const store = readDemoProcurements();
    const nextSeq = store.seq + 1;
    const prNo = formatPrNo(nextSeq);
    const newPr: ProcurementRequest = {
      ...draftBase,
      id: prNo,
      prNo,
    };

    writeDemoProcurements([newPr, ...store.items], nextSeq);

    let updatedTicket: RepairTicket | undefined;
    if (linkedTicket?.id) {
      updatedTicket = {
        ...linkedTicket,
        status: "waiting_procurement",
        procurementId: prNo,
        updatedAt: nowIso,
      };
      const rawTickets = window.localStorage.getItem(P2_STORAGE_KEYS.tickets);
      const ticketsList: RepairTicket[] = rawTickets ? JSON.parse(rawTickets) : [];
      window.localStorage.setItem(
        P2_STORAGE_KEYS.tickets,
        JSON.stringify(
          ticketsList.map((t) => (t.id === linkedTicket.id ? updatedTicket : t))
        )
      );
      const rawLogs = window.localStorage.getItem(P2_STORAGE_KEYS.logs);
      const logsMap = rawLogs ? JSON.parse(rawLogs) : {};
      logsMap[linkedTicket.id] = [
        {
          id: `log-${Date.now()}`,
          action: "status_changed",
          fromStatus: linkedTicket.status,
          toStatus: "waiting_procurement",
          actionBy: actor.email.toLowerCase(),
          actorName: actor.fullName,
          note: `สร้างใบขอจัดหา ${prNo} ยอดรวม ${newPr.totalAmount.toLocaleString()} บาท ส่งอนุมัติลำดับที่ 1`,
          createdAt: nowIso,
        },
        ...(logsMap[linkedTicket.id] ?? []),
      ];
      window.localStorage.setItem(P2_STORAGE_KEYS.logs, JSON.stringify(logsMap));
    }

    await dispatchNotification({
      event: "pr_created",
      procurement: newPr,
      ...(updatedTicket ? { ticket: updatedTicket } : {}),
      actorName: actor.fullName,
    });
    return { procurement: newPr, updatedTicket };
  }

  // Firebase Mode: increment counters/{thaiYear}.prSeq atomically
  const yearKey = getCurrentThaiYearKey();
  const counterRef = doc(fb.db, "counters", yearKey);
  const nextSeq = await runTransaction(fb.db, async (tx) => {
    const snap = await tx.get(counterRef);
    if (snap.exists()) {
      const current = Number(snap.data().prSeq || 0);
      const updated = current + 1;
      tx.update(counterRef, { prSeq: updated });
      return updated;
    }
    tx.set(counterRef, { ticketSeq: 0, prSeq: 1 });
    return 1;
  });

  const prNo = formatPrNo(nextSeq);
  const prData: Omit<ProcurementRequest, "id"> = {
    ...draftBase,
    prNo,
  };

  await setDoc(doc(fb.db, "procurements", prNo), prData);

  const procurement: ProcurementRequest = { id: prNo, ...prData };
  let updatedTicket: RepairTicket | undefined;
  if (linkedTicket?.id) {
    await updateDoc(doc(fb.db, "tickets", linkedTicket.id), {
      status: "waiting_procurement",
      procurementId: prNo,
      updatedAt: nowIso,
    });
    await addDoc(collection(fb.db, "tickets", linkedTicket.id, "logs"), {
      action: "status_changed",
      fromStatus: linkedTicket.status,
      toStatus: "waiting_procurement",
      actionBy: actor.email.toLowerCase(),
      actorName: actor.fullName,
      note: `สร้างใบขอจัดหา ${prNo} ยอดรวม ${prData.totalAmount.toLocaleString()} บาท ส่งอนุมัติลำดับที่ 1`,
      createdAt: nowIso,
    });
    updatedTicket = {
      ...linkedTicket,
      status: "waiting_procurement",
      procurementId: prNo,
      updatedAt: nowIso,
    };
  }

  await dispatchNotification({
    event: "pr_created",
    procurement,
    ...(updatedTicket ? { ticket: updatedTicket } : {}),
    actorName: actor.fullName,
  });
  return { procurement, updatedTicket };
}

/**
 * ผู้สร้างใบขอจัดหาแก้ไขรายละเอียด/รายการพัสดุ/VAT/กรรมการ (เฉพาะตอนรอตรวจขั้นที่ 1 หรือถูกตีกลับ)
 */
export async function updateProcurementDetails(
  pr: ProcurementRequest,
  input: StandaloneProcurementInput,
  actor: OasUser
): Promise<ProcurementRequest> {
  const rebuilt = buildProcurementDraftObject(input, actor, pr.prNo);
  const nowIso = new Date().toISOString();
  const updated: ProcurementRequest = {
    ...pr,
    ...rebuilt,
    id: pr.id,
    prNo: pr.prNo,
    ticketId: pr.ticketId,
    ticketNo: pr.ticketNo,
    photos: pr.photos,
    approvals: pr.approvals,
    createdBy: pr.createdBy,
    createdAt: pr.createdAt,
    status: "pending_approver_1",
    updatedAt: nowIso,
  };

  const fb = getFirebaseClient();
  if (!fb) {
    const store = readDemoProcurements();
    writeDemoProcurements(
      store.items.map((p) => (p.id === pr.id ? updated : p)),
      store.seq
    );
    return updated;
  }

  await updateDoc(doc(fb.db, "procurements", pr.id), {
    type: updated.type,
    category: updated.category,
    roomLabel: updated.roomLabel,
    subject: updated.subject,
    reason: updated.reason,
    budgetSource: updated.budgetSource,
    sarabanPrefix: updated.sarabanPrefix,
    items: updated.items,
    totalAmount: updated.totalAmount,
    docSeq: updated.docSeq ?? "",
    docDateText: updated.docDateText ?? "",
    requesterTel: updated.requesterTel ?? "",
    materialTypeLabel: updated.materialTypeLabel ?? "",
    usageFor: updated.usageFor ?? "",
    neededDateText: updated.neededDateText ?? "",
    vatMode: updated.vatMode ?? "none",
    subtotalAmount: updated.subtotalAmount ?? null,
    vatAmount: updated.vatAmount ?? null,
    coSignerName: updated.coSignerName ?? "",
    coSignerPosition: updated.coSignerPosition ?? "",
    committeeMembers: updated.committeeMembers ?? [],
    status: "pending_approver_1",
    updatedAt: nowIso,
  });
  return updated;
}
