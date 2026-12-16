import type {
  LocationZone,
  OasUser,
  ProcurementStatus,
  ProcurementType,
  RepairCategory,
  TicketPriority,
  TicketStatus,
} from "@/types/repair";

export interface CategoryMeta {
  id: RepairCategory;
  label: string;
  shortLabel: string;
  examples: string;
  defaultAssigneeEmail: string;
  defaultAssigneeName: string;
  accentClass: string;
}

export const REPAIR_CATEGORIES: CategoryMeta[] = [
  {
    id: "it_computer",
    label: "ระบบคอมพิวเตอร์และ IT",
    shortLabel: "คอมพิวเตอร์ / IT",
    examples: "เครื่องเสีย, อุปกรณ์ IT, Wi-Fi, ปริ้นเตอร์, ติดตั้งโปรแกรม",
    defaultAssigneeEmail: "chalpr@kku.ac.th",
    defaultAssigneeName: "นายชาลี พรหมอินทร์",
    accentClass: "bg-sky-50 text-sky-800 border-sky-200",
  },
  {
    id: "electrical",
    label: "ระบบไฟฟ้า / หลอดไฟ",
    shortLabel: "ไฟฟ้า / แสงสว่าง",
    examples: "หลอดไฟขาด, ปลั๊กเสีย, สวิตช์ไฟ, ไฟกระพริบ",
    defaultAssigneeEmail: "tiwaga@kku.ac.th",
    defaultAssigneeName: "นายทิวากร กาเจริญ",
    accentClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  {
    id: "ac",
    label: "ระบบปรับอากาศ (แอร์)",
    shortLabel: "เครื่องปรับอากาศ",
    examples: "แอร์ไม่เย็น, น้ำหยด, ล้างแอร์, รีโมทแอร์เสีย",
    defaultAssigneeEmail: "tiwaga@kku.ac.th",
    defaultAssigneeName: "นายทิวากร กาเจริญ",
    accentClass: "bg-cyan-50 text-cyan-800 border-cyan-200",
  },
  {
    id: "sanitary",
    label: "สุขภัณฑ์และห้องน้ำ",
    shortLabel: "สุขภัณฑ์ / ประปา",
    examples: "ก๊อกน้ำรั่ว, ชักโครกตัน, สายฉีดชำระ, อ่างล้างหน้า",
    defaultAssigneeEmail: "tiwaga@kku.ac.th",
    defaultAssigneeName: "นายทิวากร กาเจริญ",
    accentClass: "bg-teal-50 text-teal-800 border-teal-200",
  },
  {
    id: "other",
    label: "อื่นๆ (ประตู/หน้าต่าง/อาคาร)",
    shortLabel: "อาคาร / อื่นๆ",
    examples: "ประตู, ลูกบิด, หน้าต่าง, โต๊ะ-เก้าอี้, โสตทัศนูปกรณ์",
    defaultAssigneeEmail: "tiwaga@kku.ac.th",
    defaultAssigneeName: "นายทิวากร กาเจริญ",
    accentClass: "bg-stone-100 text-stone-800 border-stone-200",
  },
];

export const CATEGORY_MAP: Record<RepairCategory, CategoryMeta> =
  REPAIR_CATEGORIES.reduce(
    (acc, item) => {
      acc[item.id] = item;
      return acc;
    },
    {} as Record<RepairCategory, CategoryMeta>
  );

export const STATUS_META: Record<
  TicketStatus,
  { label: string; badgeClass: string; dotClass: string }
> = {
  pending: {
    label: "รออนุมัติซ่อม (ผอ.กองฯ)",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
    dotClass: "bg-slate-500",
  },
  assigned: {
    label: "จ่ายงานแล้ว (รอช่างรับ)",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    dotClass: "bg-blue-500",
  },
  in_progress: {
    label: "กำลังดำเนินการซ่อม",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
  },
  waiting_procurement: {
    label: "รอจัดซื้อ/จัดจ้าง",
    badgeClass: "bg-purple-50 text-purple-800 border-purple-200",
    dotClass: "bg-purple-500",
  },
  approved_procurement: {
    label: "อนุมัติจัดหาแล้ว (รอซ่อม)",
    badgeClass: "bg-indigo-50 text-indigo-800 border-indigo-200",
    dotClass: "bg-indigo-500",
  },
  completed: {
    label: "ซ่อมเสร็จสิ้น",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    dotClass: "bg-emerald-500",
  },
  cancelled: {
    label: "ยกเลิกใบงาน",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    dotClass: "bg-rose-500",
  },
};

export const PRIORITY_META: Record<
  TicketPriority,
  { label: string; badgeClass: string }
> = {
  normal: {
    label: "ปกติ",
    badgeClass: "bg-stone-100 text-stone-700 border-stone-200",
  },
  high: {
    label: "สำคัญ (ห้องประชุม/ผู้บริหาร)",
    badgeClass: "bg-orange-50 text-orange-800 border-orange-200",
  },
  urgent: {
    label: "เร่งด่วนมาก",
    badgeClass: "bg-red-50 text-red-700 border-red-200",
  },
};

export const ZONE_LABELS: Record<LocationZone, string> = {
  meeting_room: "ห้องประชุม / อบรม",
  executive: "สำนักงานผู้บริหาร",
  office: "ห้องปฏิบัติงาน",
  storage: "คลังพัสดุ",
  common: "พื้นที่ส่วนกลาง / ห้องน้ำ",
};

export function isTechnicianUser(user: OasUser | null): boolean {
  if (!user) return false;
  return (
    user.roles.includes("tech_it") ||
    user.roles.includes("tech_building") ||
    user.roles.includes("admin")
  );
}

export function isAdminUser(user: OasUser | null): boolean {
  if (!user) return false;
  return user.roles.includes("admin");
}

/**
 * ตรวจสอบสิทธิ์ช่างตามหมวดหมู่ (ตรงกับ canHandleCategory ใน firestore.rules)
 */
export function canUserHandleCategory(
  user: OasUser | null,
  category: RepairCategory
): boolean {
  if (!user) return false;
  if (user.roles.includes("admin")) return true;
  if (user.roles.includes("tech_it") && category === "it_computer") return true;
  if (
    user.roles.includes("tech_building") &&
    ["electrical", "ac", "sanitary", "other"].includes(category)
  ) {
    return true;
  }
  return false;
}

export function resolveOfficialFullName(
  users: OasUser[],
  options: {
    email?: string | null;
    lineUserId?: string | null;
    fallbackName?: string | null;
  }
): string {
  const email = (options.email || "").trim().toLowerCase();
  const lineUserId = (options.lineUserId || "").trim();
  const matched = users.find(
    (u) =>
      (email && u.email.toLowerCase() === email) ||
      (lineUserId && u.lineUserId === lineUserId)
  );
  if (matched?.fullName) return matched.fullName;
  return (options.fallbackName || "").trim();
}

export function getRoleLabels(user: OasUser): string[] {
  const labels: string[] = [];
  if (user.roles.includes("admin")) labels.push("ผู้ดูแลระบบ");
  if (user.roles.includes("tech_it")) labels.push("ช่าง IT");
  if (user.roles.includes("tech_building")) labels.push("ช่างอาคารสถานที่");
  if (user.roles.includes("approver_1")) labels.push("ผู้อนุมัติลำดับ 1");
  if (user.roles.includes("procurement")) labels.push("เจ้าหน้าที่พัสดุ");
  if (user.roles.includes("finance")) labels.push("เจ้าหน้าที่การเงิน");
  if (labels.length === 0) labels.push("ผู้แจ้งซ่อม");
  return labels;
}

/**
 * สร้างเลขใบแจ้งซ่อมตามรูปแบบ REP-69-XXXX (ปี พ.ศ. 2 หลักท้าย)
 */
export function formatTicketNo(seq: number, date = new Date()): string {
  const thaiYear = date.getFullYear() + 543;
  const yy = String(thaiYear).slice(-2);
  const padded = String(seq).padStart(4, "0");
  return `REP-${yy}-${padded}`;
}

export function getCurrentThaiYearKey(date = new Date()): string {
  return String(date.getFullYear() + 543);
}

/**
 * Auto-Routing: เลือกผู้รับผิดชอบอัตโนมัติตามหมวดหมู่ (อ้างอิง SPEC.md ข้อ 3)
 */
export function resolveAutoAssignee(
  category: RepairCategory,
  users: OasUser[]
): OasUser | null {
  // 1. ค้นหาจาก assignedCategories ของผู้ใช้ที่ active
  const matched = users.find(
    (u) => u.isActive && u.assignedCategories?.includes(category)
  );
  if (matched) return matched;

  // 2. Fallback ตามค่าเริ่มต้นใน SPEC
  const fallbackEmail = CATEGORY_MAP[category].defaultAssigneeEmail;
  return users.find((u) => u.email.toLowerCase() === fallbackEmail) ?? null;
}

export function formatThaiDateTime(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function formatThaiFullDate(iso: string | null): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

// ============================================================
// Phase 2 Helpers: Stock, Procurement & Thai Baht Text
// ============================================================

export function isStockManagerUser(user: OasUser | null): boolean {
  if (!user) return false;
  return (
    user.roles.includes("stock_manager") ||
    user.roles.includes("procurement") ||
    user.roles.includes("admin")
  );
}

export function isApprover1User(user: OasUser | null): boolean {
  return Boolean(user?.roles.includes("approver_1"));
}

export function isProcurementUser(user: OasUser | null): boolean {
  return Boolean(user?.roles.includes("procurement"));
}

export function isFinanceUser(user: OasUser | null): boolean {
  return Boolean(user?.roles.includes("finance"));
}

export function canUserApproveStep(
  user: OasUser | null,
  status: ProcurementStatus
): boolean {
  if (!user) return false;
  if (user.roles.includes("admin")) {
    return (
      status === "pending_approver_1" ||
      status === "pending_procurement" ||
      status === "pending_finance"
    );
  }
  if (status === "pending_approver_1") return isApprover1User(user);
  if (status === "pending_procurement") return isProcurementUser(user);
  if (status === "pending_finance") return isFinanceUser(user);
  return false;
}

export function formatPrNo(seq: number, date = new Date()): string {
  const thaiYear = date.getFullYear() + 543;
  const yy = String(thaiYear).slice(-2);
  const padded = String(seq).padStart(4, "0");
  return `PR-${yy}-${padded}`;
}

export const PROCUREMENT_STATUS_META: Record<
  ProcurementStatus,
  { label: string; badgeClass: string; stepIndex: number }
> = {
  pending_approver_1: {
    label: "รอหัวหน้าพัสดุ/ผอ.กองฯ อนุมัติ (ขั้น 1)",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    stepIndex: 1,
  },
  pending_procurement: {
    label: "รอเจ้าหน้าที่พัสดุตรวจสอบ (ขั้น 2)",
    badgeClass: "bg-blue-50 text-blue-800 border-blue-200",
    stepIndex: 2,
  },
  pending_finance: {
    label: "รอเจ้าหน้าที่การเงินตรวจงบฯ (ขั้น 3)",
    badgeClass: "bg-purple-50 text-purple-800 border-purple-200",
    stepIndex: 3,
  },
  approved: {
    label: "อนุมัติจัดหาเรียบร้อยแล้ว",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    stepIndex: 4,
  },
  rejected: {
    label: "ตีกลับ / รอแก้ไขข้อมูล",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    stepIndex: 0,
  },
};

export const PROCUREMENT_TYPE_LABELS: Record<ProcurementType, string> = {
  purchase_material: "จัดซื้อวัสดุ / อะไหล่",
  hire_contractor: "จ้างเหมาซ่อมบำรุง / ช่างภายนอก",
};

/**
 * แปลงจำนวนเงินเป็นคำอ่านภาษาไทย (เช่น 1500 -> "หนึ่งพันห้าร้อยบาทถ้วน")
 */
export function numberToThaiBahtText(amount: number): string {
  if (!Number.isFinite(amount) || amount < 0) return "ศูนย์บาทถ้วน";
  const rounded = Math.round(amount * 100) / 100;
  const [intStr, decStr] = rounded.toFixed(2).split(".");
  const digits = ["ศูนย์", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
  const positions = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน", "ล้าน"];

  const readGroup = (numStr: string): string => {
    let result = "";
    const len = numStr.length;
    for (let i = 0; i < len; i++) {
      const d = Number(numStr[i]);
      const pos = len - i - 1;
      if (d === 0) continue;
      if (pos === 0 && d === 1 && len > 1) {
        result += "เอ็ด";
      } else if (pos === 1 && d === 2) {
        result += "ยี่สิบ";
      } else if (pos === 1 && d === 1) {
        result += "สิบ";
      } else {
        result += digits[d] + positions[pos];
      }
    }
    return result;
  };

  const readInteger = (str: string): string => {
    const clean = str.replace(/^0+/, "") || "0";
    if (clean === "0") return "ศูนย์";
    if (clean.length <= 6) return readGroup(clean);
    const left = clean.slice(0, -6);
    const right = clean.slice(-6);
    const rightText = readGroup(right);
    return `${readInteger(left)}ล้าน${rightText}`;
  };

  const bahtText = readInteger(intStr);
  const satangNum = Number(decStr);
  if (satangNum === 0) {
    return `${bahtText}บาทถ้วน`;
  }
  return `${bahtText}บาท${readGroup(String(satangNum))}สตางค์`;
}
