export type UserRole =
  | "user"
  | "tech_it"
  | "tech_building"
  | "admin"
  | "approver_1"
  | "procurement"
  | "stock_manager"
  | "finance";

export type RepairCategory =
  | "it_computer"
  | "electrical"
  | "ac"
  | "sanitary"
  | "other";

export type TicketPriority = "normal" | "high" | "urgent";

export type TicketStatus =
  | "pending"
  | "assigned"
  | "in_progress"
  | "waiting_procurement"
  | "approved_procurement"
  | "completed"
  | "cancelled";

export type LocationZone =
  | "executive"
  | "office"
  | "meeting_room"
  | "storage"
  | "common";

export interface OasUser {
  id: string; // lowercase email
  oasId: string;
  prefix: string;
  firstName: string;
  lastName: string;
  fullName: string;
  position: string;
  departmentMain: string;
  departmentSub: string;
  status: string;
  email: string;
  supervisorEmail: string;
  tel: string;
  sarabanPrefix: string;
  staffType: string;
  legacyUserType: string;
  legacyRole: string;
  roles: UserRole[];
  assignedCategories: RepairCategory[];
  lineUserId: string | null;
  defaultRoomId?: string;
  roomId?: string;
  defaultRoom?: string;
  isActive: boolean;
}

export interface OasLocation {
  id: string;
  roomCode: string;
  name: string;
  building: string;
  floor: number;
  zone: LocationZone;
  defaultPriority: "normal" | "high";
  mapCoords: {
    x: number;
    y: number;
  };
  isActive: boolean;
}

export interface TicketRequester {
  email: string;
  fullName: string;
  position: string;
  departmentMain: string;
  departmentSub: string;
  tel: string;
  sarabanPrefix: string;
  lineUserId?: string | null;
}

export interface TicketAssignee {
  email: string;
  fullName: string;
  tel: string;
  lineUserId: string | null;
}

export interface TicketLocationSnapshot {
  id: string;
  roomCode: string;
  name: string;
  building: string;
  floor: number;
  zone: LocationZone;
}

export interface TicketUsedPart {
  itemId: string;
  sku: string;
  name: string;
  qty: number;
  unit: string;
  unitPrice: number;
}

export interface TicketRating {
  score: number; // 1 - 5
  comment: string;
  ratedAt: string;
}

export interface TicketAssetSnapshot {
  id: string;
  assetCode: string;
  name: string;
  brandModel: string;
}

export interface RepairTicket {
  id: string;
  ticketNo: string; // e.g., REP-69-0001
  category: RepairCategory;
  title: string;
  description: string;
  location: TicketLocationSnapshot;
  asset?: TicketAssetSnapshot | null;
  itScope?: "personal" | "shared";
  targetUserName?: string | null;
  equipmentType?: string | null;
  assetNumber?: string | null;
  priority: TicketPriority;
  status: TicketStatus;
  requester: TicketRequester;
  assignee: TicketAssignee | null;
  photosBefore: string[];
  photosAfter: string[];
  usedParts: TicketUsedPart[];
  procurementId: string | null;
  rating: TicketRating | null;
  assignedAt: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export type TicketLogAction =
  | "created"
  | "assigned"
  | "status_changed"
  | "note_added"
  | "rated"
  | "cancelled";

export interface TicketLog {
  id: string;
  action: TicketLogAction;
  fromStatus: TicketStatus | null;
  toStatus: TicketStatus | null;
  actionBy: string; // lowercase email (required by firestore.rules)
  actorName: string;
  note: string;
  createdAt: string;
}

export interface CreateTicketInput {
  category: RepairCategory;
  title: string;
  description: string;
  locationId: string;
  asset?: TicketAssetSnapshot | null;
  itScope?: "personal" | "shared";
  targetUserName?: string | null;
  equipmentType?: string | null;
  assetNumber?: string | null;
  priority?: TicketPriority;
  photosBefore?: string[];
  contactTel?: string;
}

export interface NotifyEventPayload {
  event:
    | "ticket_created"
    | "ticket_assigned"
    | "ticket_in_progress"
    | "ticket_waiting_procurement"
    | "ticket_completed"
    | "ticket_cancelled"
    | "low_stock_alert"
    | "pr_created"
    | "pr_step_approved"
    | "pr_approved"
    | "pr_rejected";
  ticket?: RepairTicket;
  procurement?: ProcurementRequest;
  inventoryItem?: InventoryItem;
  actorName: string;
  note?: string;
}

// ============================================================
// Phase 2: Stock (ห้อง 015) & Procurement (3-Level Approval)
// ============================================================

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  category: RepairCategory;
  unit: string;
  qtyOnHand: number;
  minStock: number;
  unitPrice: number;
  locationNote: string;
  updatedAt: string;
}

export type StockTransactionType = "IN" | "OUT" | "ADJUST";

export interface StockTransaction {
  id: string;
  itemId: string;
  itemSku: string;
  itemName: string;
  type: StockTransactionType;
  qty: number;
  balanceAfter: number;
  ticketId: string | null;
  note: string;
  performedBy: string; // lowercase email (required by firestore.rules)
  performedByName: string;
  createdAt: string;
}

export type ProcurementStatus =
  | "pending_approver_1"
  | "pending_procurement"
  | "pending_finance"
  | "approved"
  | "rejected";

export type ProcurementType = "purchase_material" | "hire_contractor";

export type ProcurementVatMode = "included" | "added" | "none" | "blank";

export interface ProcurementLineItem {
  name: string;
  spec: string;
  qty: number;
  unit: string;
  unitPrice: number;
  totalPrice: number;
  note?: string;
  isSubItem?: boolean;
}

export interface ProcurementApprovalStep {
  step: 1 | 2 | 3;
  roleLabel: string;
  decision: "approved" | "rejected";
  actorEmail: string;
  actorName: string;
  actorPosition: string;
  comment: string;
  actedAt: string;
}

export interface ProcurementRequest {
  id: string;
  prNo: string; // e.g., PR-69-0001
  ticketId: string; // "" when standalone (not linked to a repair ticket)
  ticketNo: string;
  roomLabel: string;
  category: RepairCategory;
  type: ProcurementType;
  subject: string;
  reason: string;
  budgetSource: string;
  sarabanPrefix: string;
  departmentMain: string;
  departmentSub: string;
  items: ProcurementLineItem[];
  totalAmount: number;
  photos: string[];
  status: ProcurementStatus;
  approvals: ProcurementApprovalStep[];
  createdBy: string; // lowercase email (required by firestore.rules)
  createdByName: string;
  createdByPosition: string;
  createdAt: string;
  updatedAt: string;
  // Official OAS KKU "ใบขอให้จัดหาพัสดุ/จัดจ้าง" form fields
  docSeq?: string;
  docDateText?: string;
  requesterTel?: string;
  materialTypeLabel?: string;
  usageFor?: string;
  neededDateText?: string;
  vatMode?: ProcurementVatMode;
  subtotalAmount?: number | null;
  vatAmount?: number | null;
  coSignerName?: string;
  coSignerPosition?: string;
  committeeMembers?: string[];
}

// ============================================================
// Phase 3: Preventive Maintenance (PM) Schedules
// ============================================================

export interface PmHistoryEntry {
  doneAt: string;
  doneByEmail: string;
  doneByName: string;
  note: string;
}

export interface PmSchedule {
  id: string;
  title: string;
  category: RepairCategory;
  locationId: string;
  roomLabel: string;
  intervalDays: number; // e.g., 30, 90, 180
  assigneeEmail: string;
  assigneeName: string;
  lastDoneAt: string | null;
  nextDueDate: string; // YYYY-MM-DD
  notes: string;
  history: PmHistoryEntry[];
  isActive: boolean;
  updatedAt: string;
}

// ============================================================
// Asset Registry (ทะเบียนครุภัณฑ์ประจำเครื่อง: แอร์/คอมฯ/ปริ้นเตอร์)
// ============================================================

export type AssetType =
  | "ac"
  | "computer"
  | "printer"
  | "av_equipment"
  | "cctv"
  | "fire_extinguisher"
  | "fire_hose"
  | "manual_call_point"
  | "alarm_bell"
  | "emergency_exit"
  | "other";

export type AssetStatus = "active" | "under_repair" | "decommissioned";

export interface AssetItem {
  id: string;
  assetCode: string; // หมายเลขครุภัณฑ์ มข. เช่น 7440-005-0013/66
  name: string;
  assetType: AssetType;
  category: RepairCategory;
  brandModel: string;
  serialNo: string;
  locationId: string;
  roomLabel: string;
  purchaseYear: string;
  warrantyUntil: string;
  status: AssetStatus;
  notes: string;
  updatedAt: string;
  mapCoords?: {
    x: number;
    y: number;
  } | null;
}
