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
import { getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { getFirebaseClient, isFirebaseConfigured } from "@/lib/firebase";
import {
  formatTicketNo,
  getCurrentThaiYearKey,
  resolveAutoAssignee,
} from "@/lib/constants";
import {
  createInitialDemoTickets,
  SEED_LOCATIONS,
  SEED_USERS,
} from "@/lib/seed-data";
import type {
  CreateTicketInput,
  NotifyEventPayload,
  OasLocation,
  OasUser,
  RepairTicket,
  TicketLog,
  TicketStatus,
} from "@/types/repair";

const STORAGE_KEYS = {
  tickets: "oas_repair_demo_tickets_v1",
  logs: "oas_repair_demo_logs_v1",
  seq: "oas_repair_demo_seq_v1",
  users: "oas_repair_demo_users_v1",
  locations: "oas_repair_demo_locations_v1",
};

interface DemoStore {
  tickets: RepairTicket[];
  logs: Record<string, TicketLog[]>;
  seq: number;
}

function readDemoStore(): DemoStore {
  if (typeof window === "undefined") {
    const init = createInitialDemoTickets();
    return { tickets: init.tickets, logs: init.logs, seq: init.lastSeq };
  }
  const rawTickets = window.localStorage.getItem(STORAGE_KEYS.tickets);
  const rawLogs = window.localStorage.getItem(STORAGE_KEYS.logs);
  const rawSeq = window.localStorage.getItem(STORAGE_KEYS.seq);

  if (!rawTickets || !rawLogs) {
    const init = createInitialDemoTickets();
    window.localStorage.setItem(
      STORAGE_KEYS.tickets,
      JSON.stringify(init.tickets)
    );
    window.localStorage.setItem(STORAGE_KEYS.logs, JSON.stringify(init.logs));
    window.localStorage.setItem(STORAGE_KEYS.seq, String(init.lastSeq));
    return { tickets: init.tickets, logs: init.logs, seq: init.lastSeq };
  }

  return {
    tickets: JSON.parse(rawTickets) as RepairTicket[],
    logs: JSON.parse(rawLogs) as Record<string, TicketLog[]>,
    seq: Number(rawSeq || "3"),
  };
}

function writeDemoStore(store: DemoStore): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(
    STORAGE_KEYS.tickets,
    JSON.stringify(store.tickets)
  );
  window.localStorage.setItem(STORAGE_KEYS.logs, JSON.stringify(store.logs));
  window.localStorage.setItem(STORAGE_KEYS.seq, String(store.seq));
}

export function resetDemoData(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEYS.tickets);
  window.localStorage.removeItem(STORAGE_KEYS.logs);
  window.localStorage.removeItem(STORAGE_KEYS.seq);
  window.localStorage.removeItem(STORAGE_KEYS.users);
  window.localStorage.removeItem(STORAGE_KEYS.locations);
  window.localStorage.removeItem("oas_repair_demo_inventory_v1");
  window.localStorage.removeItem("oas_repair_demo_stock_tx_v1");
  window.localStorage.removeItem("oas_repair_demo_procurements_v1");
  window.localStorage.removeItem("oas_repair_demo_pr_seq_v1");
  window.localStorage.removeItem("oas_repair_demo_pm_v1");
  window.localStorage.removeItem("oas_repair_demo_assets_v1");
}

export async function dispatchNotification(
  payload: NotifyEventPayload
): Promise<{ ok: boolean; channels?: Record<string, unknown> }> {
  try {
    const res = await fetch("/api/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return { ok: false };
    return (await res.json()) as {
      ok: boolean;
      channels?: Record<string, unknown>;
    };
  } catch {
    return { ok: false };
  }
}

export async function fetchUsers(): Promise<OasUser[]> {
  const fb = getFirebaseClient();
  if (!fb) {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem(STORAGE_KEYS.users);
      if (saved) return JSON.parse(saved) as OasUser[];
    }
    return SEED_USERS;
  }

  const snap = await getDocs(collection(fb.db, "users"));
  if (snap.empty) return SEED_USERS;
  return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<OasUser, "id">) }));
}

export async function fetchUserByEmail(email: string): Promise<OasUser | null> {
  const normalized = email.trim().toLowerCase();
  const fb = getFirebaseClient();
  if (!fb) {
    const users = await fetchUsers();
    return users.find((u) => u.email.toLowerCase() === normalized) ?? null;
  }

  const snap = await getDoc(doc(fb.db, "users", normalized));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<OasUser, "id">) };
}

export function sortLocations(list: OasLocation[]): OasLocation[] {
  return [...list].sort((a, b) => {
    const aNum = /^\d+$/.test(a.roomCode) ? Number(a.roomCode) : Number.POSITIVE_INFINITY;
    const bNum = /^\d+$/.test(b.roomCode) ? Number(b.roomCode) : Number.POSITIVE_INFINITY;
    if (aNum !== bNum) return aNum - bNum;
    return a.roomCode.localeCompare(b.roomCode, "th", { numeric: true });
  });
}

export async function fetchLocations(options?: {
  includeInactive?: boolean;
}): Promise<OasLocation[]> {
  const includeInactive = options?.includeInactive ?? false;
  const fb = getFirebaseClient();
  if (!fb) {
    let list = SEED_LOCATIONS;
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem(STORAGE_KEYS.locations);
      if (saved) list = JSON.parse(saved) as OasLocation[];
    }
    const filtered = includeInactive
      ? list
      : list.filter((loc) => loc.isActive !== false);
    return sortLocations(filtered);
  }

  // ผู้ใช้ที่สแกน QR แบบไม่ Login: ดึงรายชื่อห้องล่าสุดจาก Public Catalog API (Firestore จริง)
  if (!fb.auth.currentUser) {
    try {
      const res = await fetch("/api/public-catalog", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          locations?: OasLocation[];
        };
        if (data.ok && Array.isArray(data.locations) && data.locations.length > 0) {
          return sortLocations(data.locations);
        }
      }
    } catch {
      // fallback to seed below
    }
    return sortLocations(
      SEED_LOCATIONS.filter((loc) => loc.isActive !== false)
    );
  }

  try {
    const snap = await getDocs(collection(fb.db, "locations"));
    if (snap.empty) return sortLocations(SEED_LOCATIONS);
    const all = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<OasLocation, "id">),
    }));
    const filtered = includeInactive
      ? all
      : all.filter((loc) => loc.isActive !== false);
    return sortLocations(filtered);
  } catch {
    return sortLocations(SEED_LOCATIONS);
  }
}

export async function fetchTickets(): Promise<RepairTicket[]> {
  const fb = getFirebaseClient();
  if (!fb) {
    const store = readDemoStore();
    return [...store.tickets].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  const q = query(collection(fb.db, "tickets"), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<RepairTicket, "id">),
  }));
}

export async function fetchTicketById(
  ticketId: string
): Promise<RepairTicket | null> {
  const fb = getFirebaseClient();
  if (!fb) {
    const store = readDemoStore();
    return store.tickets.find((t) => t.id === ticketId) ?? null;
  }

  const snap = await getDoc(doc(fb.db, "tickets", ticketId));
  if (!snap.exists()) return null;
  return { id: snap.id, ...(snap.data() as Omit<RepairTicket, "id">) };
}

export async function fetchTicketLogs(ticketId: string): Promise<TicketLog[]> {
  const fb = getFirebaseClient();
  if (!fb) {
    const store = readDemoStore();
    return [...(store.logs[ticketId] ?? [])].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  }

  const q = query(
    collection(fb.db, "tickets", ticketId, "logs"),
    orderBy("createdAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    id: d.id,
    ...(d.data() as Omit<TicketLog, "id">),
  }));
}

/**
 * อัปโหลดรูปภาพ (Firebase Storage ในโหมดจริง หรือ ย่อภาพเป็น DataURL ในโหมด Demo)
 */
export async function uploadTicketPhoto(
  ticketId: string,
  folder: "before" | "after",
  file: File,
  forceDataUrl = false
): Promise<string> {
  const fb = getFirebaseClient();
  if (fb && isFirebaseConfigured && !forceDataUrl) {
    try {
      const uploadTarget = await compressImageFile(file, 1280, 0.78);
      const safeName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const storageRef = ref(fb.storage, `tickets/${ticketId}/${folder}/${safeName}`);
      await Promise.race([
        uploadBytes(storageRef, uploadTarget.blob, {
          contentType: uploadTarget.contentType,
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("Storage upload timeout")), 12000)
        ),
      ]);
      return await getDownloadURL(storageRef);
    } catch (err) {
      console.warn("Firebase Storage upload failed, falling back to compressed Data URL:", err);
    }
  }

  // Fallback / Demo Mode / Guest QR: ย่อขนาดภาพผ่าน Canvas ให้เล็กและปลอดภัย
  return await compressImageToDataUrl(file, forceDataUrl ? 720 : 1280, 0.76);
}

function compressImageFile(
  file: File,
  maxWidth: number,
  quality: number
): Promise<{ blob: Blob; contentType: string }> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve({ blob: file, contentType: file.type });
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve({ blob: file, contentType: file.type });
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve({ blob: file, contentType: file.type });
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (compressed) => {
            if (compressed && compressed.size < file.size) {
              resolve({ blob: compressed, contentType: "image/jpeg" });
            } else {
              resolve({ blob: file, contentType: file.type });
            }
          },
          "image/jpeg",
          quality
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

function compressImageToDataUrl(
  file: File,
  maxWidth: number,
  quality: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("ไม่สามารถอ่านไฟล์รูปภาพได้"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("ไฟล์รูปภาพไม่ถูกต้อง"));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function createRepairTicket(
  input: CreateTicketInput,
  requester: OasUser,
  users: OasUser[],
  locations: OasLocation[]
): Promise<{ ticket: RepairTicket; notifyResult: { ok: boolean; channels?: Record<string, unknown> } }> {
  const location = locations.find((l) => l.id === input.locationId);
  if (!location) {
    throw new Error("ไม่พบข้อมูลห้องที่เลือก");
  }

  const nowIso = new Date().toISOString();
  const priority = input.priority ?? location.defaultPriority ?? "normal";
  const initialStatus: TicketStatus = "pending";
  const targetUsers = users.length > 0 ? users : SEED_USERS;
  void targetUsers;

  const fb = getFirebaseClient();
  let ticketNo: string;

  if (!fb) {
    const store = readDemoStore();
    const nextSeq = store.seq + 1;
    ticketNo = formatTicketNo(nextSeq);

    const newTicket: RepairTicket = {
      id: ticketNo,
      ticketNo,
      category: input.category,
      title: input.title.trim(),
      description: input.description.trim(),
      location: {
        id: location.id,
        roomCode: location.roomCode,
        name: location.name,
        building: location.building,
        floor: location.floor,
        zone: location.zone,
      },
      asset: input.asset ?? null,
      ...(input.category === "it_computer"
        ? {
            itScope: input.itScope ?? "personal",
            targetUserName: input.targetUserName?.trim() || null,
            equipmentType: input.equipmentType?.trim() || null,
            assetNumber: input.assetNumber?.trim() || null,
          }
        : {}),
      priority,
      status: initialStatus,
      requester: {
        email: requester.email.toLowerCase(),
        fullName: requester.fullName,
        position: requester.position,
        departmentMain: requester.departmentMain,
        departmentSub: requester.departmentSub,
        tel: input.contactTel?.trim() || requester.tel,
        sarabanPrefix: requester.sarabanPrefix,
        lineUserId: requester.lineUserId ?? null,
      },
      assignee: null,
      photosBefore: input.photosBefore ?? [],
      photosAfter: [],
      usedParts: [],
      procurementId: null,
      rating: null,
      assignedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      completedAt: null,
    };

    const initialLog: TicketLog = {
      id: `log-${Date.now()}`,
      action: "created",
      fromStatus: null,
      toStatus: initialStatus,
      actionBy: requester.email.toLowerCase(),
      actorName: requester.fullName,
      note: "สร้างใบแจ้งซ่อม (รอรักษาการผู้อำนวยการกองบริหารงานสำนัก รับทราบ/อนุมัติก่อนจ่ายงานช่าง)",
      createdAt: nowIso,
    };

    store.seq = nextSeq;
    store.tickets = [newTicket, ...store.tickets];
    store.logs[ticketNo] = [initialLog];
    writeDemoStore(store);

    const notifyResult = await dispatchNotification({
      event: "ticket_created",
      ticket: newTicket,
      actorName: requester.fullName,
    });
    return { ticket: newTicket, notifyResult };
  }

  // Firebase Firestore Mode: ใช้ runTransaction กับ counters/{thaiYear}
  // ตรงตาม firestore.rules: onlyUpdating(['ticketSeq']) && ticketSeq == resource.data.ticketSeq + 1
  const yearKey = getCurrentThaiYearKey();
  const counterRef = doc(fb.db, "counters", yearKey);

  const nextSeq = await runTransaction(fb.db, async (tx) => {
    const snap = await tx.get(counterRef);
    if (snap.exists()) {
      const current = Number(snap.data().ticketSeq || 0);
      const updated = current + 1;
      tx.update(counterRef, { ticketSeq: updated });
      return updated;
    }
    // กรณียังไม่เคยสร้าง counters/{yearKey} (ต้องมีสิทธิ์ admin หรือรัน npm run seed ก่อน)
    tx.set(counterRef, { ticketSeq: 1, prSeq: 0 });
    return 1;
  });

  ticketNo = formatTicketNo(nextSeq);
  const ticketData: Omit<RepairTicket, "id"> = {
    ticketNo,
    category: input.category,
    title: input.title.trim(),
    description: input.description.trim(),
    location: {
      id: location.id,
      roomCode: location.roomCode,
      name: location.name,
      building: location.building,
      floor: location.floor,
      zone: location.zone,
    },
    asset: input.asset ?? null,
    ...(input.category === "it_computer"
      ? {
          itScope: input.itScope ?? "personal",
          targetUserName: input.targetUserName?.trim() || null,
          equipmentType: input.equipmentType?.trim() || null,
          assetNumber: input.assetNumber?.trim() || null,
        }
      : {}),
    priority,
    status: initialStatus,
    requester: {
      email: requester.email.toLowerCase(),
      fullName: requester.fullName,
      position: requester.position,
      departmentMain: requester.departmentMain,
      departmentSub: requester.departmentSub,
      tel: input.contactTel?.trim() || requester.tel,
      sarabanPrefix: requester.sarabanPrefix,
      lineUserId: requester.lineUserId ?? null,
    },
    assignee: null,
    photosBefore: input.photosBefore ?? [],
    photosAfter: [],
    usedParts: [],
    procurementId: null,
    rating: null,
    assignedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
    completedAt: null,
  };

  await setDoc(doc(fb.db, "tickets", ticketNo), ticketData);
  await addDoc(collection(fb.db, "tickets", ticketNo, "logs"), {
    action: "created",
    fromStatus: null,
    toStatus: initialStatus,
    actionBy: requester.email.toLowerCase(),
    actorName: requester.fullName,
    note: "สร้างใบแจ้งซ่อม (รอรักษาการผู้อำนวยการกองบริหารงานสำนัก รับทราบ/อนุมัติก่อนจ่ายงานช่าง)",
    createdAt: nowIso,
  });

  const createdTicket: RepairTicket = { id: ticketNo, ...ticketData };
  const notifyResult = await dispatchNotification({
    event: "ticket_created",
    ticket: createdTicket,
    actorName: requester.fullName,
  });

  return { ticket: createdTicket, notifyResult };
}

export async function updateTicketAssetNumber(
  ticket: RepairTicket,
  assetNumber: string,
  actor: OasUser
): Promise<RepairTicket> {
  const nowIso = new Date().toISOString();
  const cleaned = assetNumber.trim() || null;
  const updatedTicket: RepairTicket = {
    ...ticket,
    assetNumber: cleaned,
    updatedAt: nowIso,
  };

  const fb = getFirebaseClient();
  if (!fb) {
    const store = readDemoStore();
    store.tickets = store.tickets.map((t) =>
      t.id === ticket.id ? updatedTicket : t
    );
    const logEntry: TicketLog = {
      id: `log-${Date.now()}`,
      action: "note_added",
      fromStatus: ticket.status,
      toStatus: ticket.status,
      actionBy: actor.email.toLowerCase(),
      actorName: actor.fullName,
      note: cleaned
        ? `บันทึก/แก้ไขเลขครุภัณฑ์เป็น: ${cleaned}`
        : "ล้างข้อมูลเลขครุภัณฑ์",
      createdAt: nowIso,
    };
    store.logs[ticket.id] = [logEntry, ...(store.logs[ticket.id] ?? [])];
    writeDemoStore(store);
    return updatedTicket;
  }

  await updateDoc(doc(fb.db, "tickets", ticket.id), {
    assetNumber: cleaned,
    updatedAt: nowIso,
  });
  await addDoc(collection(fb.db, "tickets", ticket.id, "logs"), {
    action: "note_added",
    fromStatus: ticket.status,
    toStatus: ticket.status,
    actionBy: actor.email.toLowerCase(),
    actorName: actor.fullName,
    note: cleaned
      ? `บันทึก/แก้ไขเลขครุภัณฑ์เป็น: ${cleaned}`
      : "ล้างข้อมูลเลขครุภัณฑ์",
    createdAt: nowIso,
  });
  return updatedTicket;
}

export async function updateTicketStatus(
  ticket: RepairTicket,
  nextStatus: TicketStatus,
  actor: OasUser,
  options?: {
    note?: string;
    resolutionNote?: string;
    photosAfter?: string[];
    assetNumber?: string;
  }
): Promise<RepairTicket> {
  const nowIso = new Date().toISOString();
  const patch: Partial<RepairTicket> = {
    ...(options?.assetNumber !== undefined
      ? { assetNumber: options.assetNumber.trim() || null }
      : {}),
    status: nextStatus,
    updatedAt: nowIso,
  };

  // อัปเดตเฉพาะฟิลด์ที่อนุญาตใน firestore.rules:
  // ช่าง: ['status', 'assignee', 'photosAfter', 'usedParts', 'procurementId', 'assignedAt', 'completedAt', 'updatedAt']
  // ผู้แจ้ง (ยกเลิก): ['status', 'updatedAt']
  if (nextStatus === "assigned" && !ticket.assignee) {
    const autoAssignee = resolveAutoAssignee(ticket.category, SEED_USERS);
    if (autoAssignee) {
      patch.assignee = {
        email: autoAssignee.email.toLowerCase(),
        fullName: autoAssignee.fullName,
        tel: autoAssignee.tel,
        lineUserId: autoAssignee.lineUserId,
      };
      patch.assignedAt = nowIso;
    }
  }

  if (nextStatus === "completed") {
    patch.completedAt = nowIso;
    if (options?.photosAfter && options.photosAfter.length > 0) {
      patch.photosAfter = [...(ticket.photosAfter ?? []), ...options.photosAfter];
    }
  }

  const logEntry: Omit<TicketLog, "id"> = {
    action: nextStatus === "cancelled" ? "cancelled" : "status_changed",
    fromStatus: ticket.status,
    toStatus: nextStatus,
    actionBy: actor.email.toLowerCase(),
    actorName: actor.fullName,
    note:
      options?.note?.trim() ||
      options?.resolutionNote?.trim() ||
      `เปลี่ยนสถานะเป็น ${nextStatus}`,
    createdAt: nowIso,
  };

  const fb = getFirebaseClient();
  let updatedTicket: RepairTicket;

  if (!fb) {
    const store = readDemoStore();
    updatedTicket = { ...ticket, ...patch };
    store.tickets = store.tickets.map((t) =>
      t.id === ticket.id ? updatedTicket : t
    );
    const existingLogs = store.logs[ticket.id] ?? [];
    store.logs[ticket.id] = [
      { id: `log-${Date.now()}`, ...logEntry },
      ...existingLogs,
    ];
    writeDemoStore(store);
  } else {
    await updateDoc(doc(fb.db, "tickets", ticket.id), patch);
    await addDoc(collection(fb.db, "tickets", ticket.id, "logs"), logEntry);
    updatedTicket = { ...ticket, ...patch };
  }

  const eventMap: Partial<Record<TicketStatus, NotifyEventPayload["event"]>> = {
    assigned: "ticket_assigned",
    in_progress: "ticket_in_progress",
    waiting_procurement: "ticket_waiting_procurement",
    completed: "ticket_completed",
    cancelled: "ticket_cancelled",
  };
  const notifyEvent = eventMap[nextStatus];
  if (notifyEvent) {
    await dispatchNotification({
      event: notifyEvent,
      ticket: updatedTicket,
      actorName: actor.fullName,
      note: logEntry.note,
    });
  }

  return updatedTicket;
}

export async function rateRepairTicket(
  ticket: RepairTicket,
  score: number,
  comment: string,
  actor: OasUser
): Promise<RepairTicket> {
  const nowIso = new Date().toISOString();
  const rating = {
    score,
    comment: comment.trim(),
    ratedAt: nowIso,
  };

  const logEntry: Omit<TicketLog, "id"> = {
    action: "rated",
    fromStatus: ticket.status,
    toStatus: ticket.status,
    actionBy: actor.email.toLowerCase(),
    actorName: actor.fullName,
    note: `ให้คะแนนความพึงพอใจ ${score}/5 ดาว${comment.trim() ? `: "${comment.trim()}"` : ""}`,
    createdAt: nowIso,
  };

  const fb = getFirebaseClient();
  if (!fb) {
    const store = readDemoStore();
    const updated: RepairTicket = { ...ticket, rating };
    store.tickets = store.tickets.map((t) => (t.id === ticket.id ? updated : t));
    store.logs[ticket.id] = [
      { id: `log-${Date.now()}`, ...logEntry },
      ...(store.logs[ticket.id] ?? []),
    ];
    writeDemoStore(store);
    return updated;
  }

  // อัปเดตเฉพาะฟิลด์ rating เพื่อให้ตรงกับ firestore.rules (affectedKeys().hasOnly(['rating']))
  await updateDoc(doc(fb.db, "tickets", ticket.id), { rating });
  await addDoc(collection(fb.db, "tickets", ticket.id, "logs"), logEntry);
  return { ...ticket, rating };
}

export async function updateOwnContactProfile(
  user: OasUser,
  patch: { tel: string; lineUserId: string | null }
): Promise<OasUser> {
  const fb = getFirebaseClient();
  const updated: OasUser = {
    ...user,
    tel: patch.tel.trim(),
    lineUserId: patch.lineUserId?.trim() || null,
  };

  if (!fb) {
    const users = await fetchUsers();
    const nextUsers = users.map((u) =>
      u.email.toLowerCase() === user.email.toLowerCase() ? updated : u
    );
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(nextUsers));
    }
    return updated;
  }

  // อัปเดตเฉพาะ lineUserId และ tel ตาม firestore.rules
  await updateDoc(doc(fb.db, "users", user.email.toLowerCase()), {
    tel: updated.tel,
    lineUserId: updated.lineUserId,
  });
  return updated;
}
