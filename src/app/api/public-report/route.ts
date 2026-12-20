import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import admin from "firebase-admin";
import rawLocations from "../../../../seed-locations.json";
import rawUsers from "../../../../seed-users.json";
import {
  formatTicketNo,
  getCurrentThaiYearKey,
} from "@/lib/constants";
import type {
  OasLocation,
  OasUser,
  RepairCategory,
  RepairTicket,
  TicketAssetSnapshot,
  TicketPriority,
} from "@/types/repair";

const SEED_LOCATIONS = rawLocations as OasLocation[];
const SEED_USERS = rawUsers as OasUser[];
const VALID_CATEGORIES: RepairCategory[] = [
  "it_computer",
  "electrical",
  "ac",
  "sanitary",
  "other",
];

// Simple in-memory rate limit (max 10 requests per 10 minutes per IP)
const rateMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 10;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) return false;
  entry.count += 1;
  return true;
}

function getAdminDb(): admin.firestore.Firestore | null {
  try {
    if (admin.apps.length > 0) {
      return admin.firestore();
    }

    // 1. รองรับ Vercel Environment Variable (JSON string หรือ Base64)
    const rawEnvJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
    if (rawEnvJson) {
      const jsonText = rawEnvJson.startsWith("{")
        ? rawEnvJson
        : Buffer.from(rawEnvJson, "base64").toString("utf8");
      const serviceAccount = JSON.parse(jsonText);
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
      });
      return admin.firestore();
    }

    // 2. Fallback: อ่านจากไฟล์ในเครื่อง (local dev)
    const serviceAccountPath =
      process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS ||
      path.join(process.cwd(), "service-account.json");

    if (!fs.existsSync(serviceAccountPath)) {
      return null;
    }
    const serviceAccount = JSON.parse(
      fs.readFileSync(serviceAccountPath, "utf8")
    );
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
    return admin.firestore();
  } catch (err) {
    console.error("Admin SDK init error:", err);
    return null;
  }
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const ticketNo = searchParams.get("ticketNo")?.trim();
  const email = searchParams.get("email")?.trim().toLowerCase();

  if (!ticketNo && !email) {
    return NextResponse.json(
      { ok: false, error: "กรุณาระบุเลขใบงานหรืออีเมลผู้แจ้ง" },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  if (!db) {
    return NextResponse.json({ ok: true, mode: "demo", ticket: null, tickets: [] });
  }

  // ค้นหาด้วยอีเมลผู้แจ้ง (คืนรายการใบงานเฉพาะของอีเมลนั้น)
  if (email) {
    const snap = await db
      .collection("tickets")
      .where("requester.email", "==", email)
      .orderBy("createdAt", "desc")
      .limit(20)
      .get();
    const list = snap.docs.map((d) => {
      const data = d.data() as Omit<RepairTicket, "id">;
      return {
        id: d.id,
        ticketNo: data.ticketNo,
        title: data.title,
        category: data.category,
        location: data.location,
        status: data.status,
        priority: data.priority,
        rating: data.rating ?? null,
        createdAt: data.createdAt,
      };
    });
    return NextResponse.json({ ok: true, mode: "firebase", tickets: list });
  }

  const snap = await db.collection("tickets").doc(ticketNo!).get();
  if (!snap.exists) {
    return NextResponse.json(
      { ok: false, error: "ไม่พบเลขใบงานนี้ในระบบ" },
      { status: 404 }
    );
  }

  const data = snap.data() as Omit<RepairTicket, "id">;
  const logsSnap = await db
    .collection("tickets")
    .doc(ticketNo!)
    .collection("logs")
    .orderBy("createdAt", "desc")
    .get();

  // ส่งกลับเฉพาะข้อมูลที่จำเป็นสำหรับการติดตามสถานะสาธารณะ
  return NextResponse.json({
    ok: true,
    mode: "firebase",
    ticket: {
      id: snap.id,
      ticketNo: data.ticketNo,
      title: data.title,
      description: data.description,
      category: data.category,
      location: data.location,
      asset: data.asset ?? null,
      priority: data.priority,
      status: data.status,
      requester: {
        fullName: data.requester.fullName,
        email: data.requester.email,
      },
      assignee: data.assignee
        ? { fullName: data.assignee.fullName, tel: data.assignee.tel }
        : null,
      photosBefore: data.photosBefore ?? [],
      photosAfter: data.photosAfter ?? [],
      rating: data.rating ?? null,
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
      completedAt: data.completedAt ?? null,
    },
    logs: logsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
  });
}

// ให้คะแนนความพึงพอใจ 1–5 ดาว สำหรับผู้แจ้งผ่าน QR (ยืนยันอีเมลผู้แจ้งก่อนบันทึก)
export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as {
      ticketNo?: string;
      email?: string;
      score?: number;
      comment?: string;
    };
    const ticketNo = (body.ticketNo || "").trim();
    const email = (body.email || "").trim().toLowerCase();
    const score = Number(body.score || 0);
    const comment = (body.comment || "").trim();

    if (!ticketNo || !email || score < 1 || score > 5) {
      return NextResponse.json(
        { ok: false, error: "ข้อมูลการให้คะแนนไม่ครบถ้วน" },
        { status: 400 }
      );
    }

    const db = getAdminDb();
    if (!db) {
      return NextResponse.json({ ok: true, mode: "demo" });
    }

    const docRef = db.collection("tickets").doc(ticketNo);
    const snap = await docRef.get();
    if (!snap.exists) {
      return NextResponse.json(
        { ok: false, error: "ไม่พบใบแจ้งซ่อมนี้" },
        { status: 404 }
      );
    }
    const data = snap.data() as Omit<RepairTicket, "id">;
    if (data.status !== "completed") {
      return NextResponse.json(
        { ok: false, error: "สามารถประเมินได้เฉพาะใบงานที่ซ่อมเสร็จสิ้นแล้ว" },
        { status: 400 }
      );
    }
    if (data.requester.email.toLowerCase() !== email) {
      return NextResponse.json(
        { ok: false, error: "อีเมลไม่ตรงกับผู้แจ้งซ่อมของใบงานนี้" },
        { status: 403 }
      );
    }

    const nowIso = new Date().toISOString();
    const rating = { score, comment, ratedAt: nowIso };
    await docRef.update({ rating });
    await docRef.collection("logs").add({
      action: "rated",
      fromStatus: data.status,
      toStatus: data.status,
      actionBy: email,
      actorName: data.requester.fullName,
      note: `ให้คะแนนความพึงพอใจผ่านหน้าติดตามสาธารณะ ${score}/5 ดาว${
        comment ? `: "${comment}"` : ""
      }`,
      createdAt: nowIso,
    });

    return NextResponse.json({ ok: true, mode: "firebase", rating });
  } catch (err) {
    console.error("Public rating PATCH error:", err);
    return NextResponse.json(
      { ok: false, error: "ไม่สามารถบันทึกคะแนนได้" },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (!checkRateLimit(ip)) {
      return NextResponse.json(
        {
          ok: false,
          error: "ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่อีกครั้ง",
        },
        { status: 429 }
      );
    }

    const body = (await req.json()) as {
      reporterName?: string;
      reporterEmail?: string;
      reporterLineUserId?: string;
      locationId?: string;
      category?: RepairCategory;
      title?: string;
      description?: string;
      priority?: TicketPriority;
      asset?: TicketAssetSnapshot | null;
      itScope?: "personal" | "shared";
      targetUserName?: string | null;
      equipmentType?: string | null;
      assetNumber?: string | null;
      photosBefore?: string[];
      website?: string; // Honeypot field
    };

    // Anti-bot honeypot check
    if (body.website && body.website.trim().length > 0) {
      return NextResponse.json({ ok: true, mode: "ignored" });
    }

    const reporterName = (body.reporterName || "").trim();
    const reporterLineUserId = (body.reporterLineUserId || "").trim();
    const rawEmail = (body.reporterEmail || "").trim().toLowerCase();
    const reporterEmail =
      rawEmail ||
      (reporterLineUserId
        ? `line-${reporterLineUserId.slice(-8).toLowerCase()}@line.local`
        : "");
    const title = (body.title || "").trim();
    const description = (body.description || "").trim();
    const category = body.category as RepairCategory;

    if (reporterName.length < 2) {
      return NextResponse.json(
        { ok: false, error: "กรุณาระบุชื่อผู้แจ้งซ่อม" },
        { status: 400 }
      );
    }
    if (!reporterLineUserId && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reporterEmail)) {
      return NextResponse.json(
        { ok: false, error: "กรุณาระบุอีเมลที่ถูกต้องเพื่อรับการแจ้งเตือนสถานะ" },
        { status: 400 }
      );
    }
    if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      return NextResponse.json(
        { ok: false, error: "รูปแบบอีเมลไม่ถูกต้อง" },
        { status: 400 }
      );
    }
    if (!VALID_CATEGORIES.includes(category)) {
      return NextResponse.json(
        { ok: false, error: "หมวดหมู่งานซ่อมไม่ถูกต้อง" },
        { status: 400 }
      );
    }
    if (title.length < 5) {
      return NextResponse.json(
        { ok: false, error: "กรุณาระบุหัวข้ออาการอย่างน้อย 5 ตัวอักษร" },
        { status: 400 }
      );
    }

    const db = getAdminDb();

    let location: OasLocation | undefined;
    if (db && body.locationId) {
      const directSnap = await db
        .collection("locations")
        .doc(body.locationId)
        .get();
      if (directSnap.exists) {
        location = {
          id: directSnap.id,
          ...(directSnap.data() as Omit<OasLocation, "id">),
        };
      } else {
        const byCodeSnap = await db
          .collection("locations")
          .where("roomCode", "==", body.locationId)
          .limit(1)
          .get();
        if (!byCodeSnap.empty) {
          const d = byCodeSnap.docs[0];
          location = { id: d.id, ...(d.data() as Omit<OasLocation, "id">) };
        }
      }
    }
    if (!location) {
      location = SEED_LOCATIONS.find(
        (l) => l.id === body.locationId || l.roomCode === body.locationId
      );
    }
    if (!location) {
      return NextResponse.json(
        { ok: false, error: "ไม่พบห้องหรือสถานที่ที่ระบุ" },
        { status: 400 }
      );
    }

    // ถ้าอีเมลหรือ LINE User ID ตรงกับบุคลากรในสำนักฯ ดึงข้อมูลสังกัดให้อัตโนมัติ
    let matchedStaff: OasUser | undefined;
    if (db) {
      if (rawEmail) {
        const userSnap = await db.collection("users").doc(rawEmail).get();
        if (userSnap.exists) {
          matchedStaff = {
            id: userSnap.id,
            ...(userSnap.data() as Omit<OasUser, "id">),
          };
        }
      }
      if (!matchedStaff && reporterLineUserId) {
        const lineSnap = await db
          .collection("users")
          .where("lineUserId", "==", reporterLineUserId)
          .limit(1)
          .get();
        if (!lineSnap.empty) {
          const d = lineSnap.docs[0];
          matchedStaff = {
            id: d.id,
            ...(d.data() as Omit<OasUser, "id">),
          };
        }
      }
    }
    if (!matchedStaff && rawEmail) {
      matchedStaff = SEED_USERS.find(
        (u) => u.email.toLowerCase() === rawEmail
      );
    }
    const effectiveLineUserId =
      reporterLineUserId || matchedStaff?.lineUserId || null;
    const requesterProfile: OasUser = matchedStaff
      ? {
          ...matchedStaff,
          fullName: matchedStaff.fullName,
          lineUserId: effectiveLineUserId,
        }
      : {
          id: reporterEmail,
          oasId: "GUEST",
          prefix: "",
          firstName: reporterName,
          lastName: "",
          fullName: reporterName,
          position: reporterLineUserId
            ? "ผู้แจ้งซ่อม (LINE LIFF)"
            : "ผู้แจ้งซ่อม (QR Public)",
          departmentMain: reporterLineUserId
            ? "สำนักบริการวิชาการ (แจ้งผ่าน LINE)"
            : "สำนักบริการวิชาการ (แจ้งผ่าน QR)",
          departmentSub: "-",
          status: reporterLineUserId ? "ผู้แจ้งผ่าน LINE" : "ผู้แจ้งผ่าน QR",
          email: reporterEmail,
          supervisorEmail: "",
          tel: "-",
          sarabanPrefix: "อว 660206.1/",
          staffType: "บุคคลภายนอก/ผู้ใช้งาน",
          legacyUserType: reporterLineUserId ? "ผู้แจ้งผ่าน LINE" : "ผู้แจ้งผ่าน QR",
          legacyRole: "ผู้ใช้งาน",
          roles: ["user"],
          assignedCategories: [],
          lineUserId: effectiveLineUserId,
          isActive: true,
        };

    // กรณี Demo Mode (ยังไม่มี Firebase Service Account): คืนข้อมูลที่ตรวจสอบแล้วให้ Client บันทึกใน Demo Store
    if (!db) {
      return NextResponse.json({
        ok: true,
        mode: "demo",
        requesterProfile,
        locationId: location.id,
      });
    }

    // Live Firebase Mode: เขียนผ่าน Admin SDK อย่างปลอดภัย (ไม่ต้องเปิด public write ใน firestore.rules)
    const nowIso = new Date().toISOString();
    const yearKey = getCurrentThaiYearKey();
    const counterRef = db.collection("counters").doc(yearKey);

    const nextSeq = await db.runTransaction(async (tx) => {
      const snap = await tx.get(counterRef);
      const current = snap.exists ? Number(snap.data()?.ticketSeq || 0) : 0;
      const updated = current + 1;
      if (snap.exists) {
        tx.update(counterRef, { ticketSeq: updated });
      } else {
        tx.set(counterRef, { ticketSeq: updated, prSeq: 0 });
      }
      return updated;
    });

    const ticketNo = formatTicketNo(nextSeq);
    const priority: TicketPriority =
      body.priority ?? location.defaultPriority ?? "normal";
    const initialStatus = "pending";

    const ticketData: Omit<RepairTicket, "id"> = {
      ticketNo,
      category,
      title,
      description,
      location: {
        id: location.id,
        roomCode: location.roomCode,
        name: location.name,
        building: location.building,
        floor: location.floor,
        zone: location.zone,
      },
      asset: body.asset ?? null,
      ...(category === "it_computer"
        ? {
            itScope: body.itScope === "shared" ? "shared" : "personal",
            targetUserName: body.targetUserName?.trim() || null,
            equipmentType: body.equipmentType?.trim() || null,
            assetNumber: body.assetNumber?.trim() || null,
          }
        : {}),
      priority,
      status: initialStatus,
      requester: {
        email: requesterProfile.email,
        fullName: requesterProfile.fullName,
        position: requesterProfile.position,
        departmentMain: requesterProfile.departmentMain,
        departmentSub: requesterProfile.departmentSub,
        tel: requesterProfile.tel,
        sarabanPrefix: requesterProfile.sarabanPrefix,
        lineUserId: requesterProfile.lineUserId ?? null,
      },
      assignee: null,
      photosBefore: (body.photosBefore ?? []).slice(0, 4),
      photosAfter: [],
      usedParts: [],
      procurementId: null,
      rating: null,
      assignedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      completedAt: null,
    };

    await db.collection("tickets").doc(ticketNo).set(ticketData);
    await db
      .collection("tickets")
      .doc(ticketNo)
      .collection("logs")
      .add({
        action: "created",
        fromStatus: null,
        toStatus: initialStatus,
        actionBy: requesterProfile.email,
        actorName: requesterProfile.fullName,
        note: "แจ้งซ่อมผ่าน QR/LIFF (รอรักษาการผู้อำนวยการกองบริหารงานสำนัก รับทราบ/อนุมัติก่อนจ่ายงานช่าง)",
        createdAt: nowIso,
      });

    return NextResponse.json({
      ok: true,
      mode: "firebase",
      ticket: { id: ticketNo, ...ticketData },
    });
  } catch (err) {
    console.error("Public report API error:", err);
    return NextResponse.json(
      { ok: false, error: "ไม่สามารถบันทึกใบแจ้งซ่อมได้ กรุณาลองใหม่อีกครั้ง" },
      { status: 500 }
    );
  }
}
