import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import admin from "firebase-admin";
import rawLocations from "../../../../seed-locations.json";
import rawUsers from "../../../../seed-users.json";
import {
  CATEGORY_MAP,
  formatTicketNo,
  getCurrentThaiYearKey,
  PRIORITY_META,
  resolveAutoAssignee,
  STATUS_META,
  ZONE_LABELS,
} from "@/lib/constants";
import {
  lookupUserLineIdByEmail,
  pushLineFlex,
  sendEmailMessage,
} from "@/lib/notification-service";
import type {
  LocationZone,
  OasLocation,
  OasUser,
  RepairCategory,
  RepairTicket,
} from "@/types/repair";

const SEED_LOCATIONS = rawLocations as OasLocation[];
const SEED_USERS = rawUsers as OasUser[];
const SESSION_TTL_MS = 30 * 60 * 1000;

interface LineChatSession {
  step: "awaiting_location" | "awaiting_category" | "awaiting_symptom";
  locationId?: string;
  category?: RepairCategory;
  title?: string;
  photosBefore?: string[];
  updatedAt: string;
}

function getAdminDb(): admin.firestore.Firestore | null {
  try {
    if (admin.apps.length > 0) return admin.firestore();
    const rawEnvJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
    if (rawEnvJson) {
      const jsonText = rawEnvJson.startsWith("{")
        ? rawEnvJson
        : Buffer.from(rawEnvJson, "base64").toString("utf8");
      admin.initializeApp({
        credential: admin.credential.cert(JSON.parse(jsonText)),
        storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
      });
      return admin.firestore();
    }
    const p =
      process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
      path.join(process.cwd(), "service-account.json");
    if (!fs.existsSync(p)) return null;
    admin.initializeApp({
      credential: admin.credential.cert(JSON.parse(fs.readFileSync(p, "utf8"))),
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    });
    return admin.firestore();
  } catch {
    return null;
  }
}

async function replyLineMessages(
  replyToken: string,
  messages: Array<Record<string, unknown>>
) {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token || !replyToken || messages.length === 0) return;
  await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      replyToken,
      messages: messages.slice(0, 5),
    }),
  });
}

async function replyLine(
  replyToken: string,
  text: string,
  quickReplyItems?: Array<{ label: string; text: string }>
) {
  const msg: Record<string, unknown> = { type: "text", text };
  if (quickReplyItems && quickReplyItems.length > 0) {
    msg.quickReply = {
      items: quickReplyItems.slice(0, 13).map((item) => ({
        type: "action",
        action: {
          type: "message",
          label: item.label.slice(0, 20),
          text: item.text,
        },
      })),
    };
  }
  await replyLineMessages(replyToken, [msg]);
}

async function fetchLineDisplayName(userId: string): Promise<string> {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token || !userId) return "ผู้แจ้งซ่อมทาง LINE";
  try {
    const res = await fetch(`https://api.line.me/v2/bot/profile/${userId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return "ผู้แจ้งซ่อมทาง LINE";
    const data = (await res.json()) as { displayName?: string };
    return data.displayName?.trim() || "ผู้แจ้งซ่อมทาง LINE";
  } catch {
    return "ผู้แจ้งซ่อมทาง LINE";
  }
}

async function uploadLineImageToStorage(messageId: string): Promise<string | null> {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  const bucketName = process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
  if (!token || !messageId || !bucketName || admin.apps.length === 0) {
    return null;
  }
  try {
    const res = await fetch(
      `https://api-data.line.me/v2/bot/message/${messageId}/content`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!res.ok) return null;
    const contentType = res.headers.get("content-type") || "image/jpeg";
    const ext = contentType.includes("png") ? "png" : "jpg";
    const buffer = Buffer.from(await res.arrayBuffer());
    const filePath = `line-uploads/${Date.now()}-${messageId}.${ext}`;
    const bucket = admin.storage().bucket(bucketName);
    const file = bucket.file(filePath);
    const downloadToken = crypto.randomUUID();
    await file.save(buffer, {
      metadata: {
        contentType,
        metadata: { firebaseStorageDownloadTokens: downloadToken },
      },
    });
    return `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodeURIComponent(
      filePath
    )}?alt=media&token=${downloadToken}`;
  } catch (err) {
    console.warn("LINE image upload skipped:", err);
    return null;
  }
}

function detectCategoryFromText(text: string): RepairCategory | null {
  const t = text.toLowerCase();
  if (/(แอร์|ปรับอากาศ|ไม่เย็น|น้ำหยด|รีโมทแอร์)/.test(t)) return "ac";
  if (
    /(คอม|โน้ตบุ๊ก|notebook|wifi|wi-fi|เน็ต|อินเทอร์เน็ต|lan|ปริ้น|พิมพ์|printer|โปรเจคเตอร์|จอ|เมาส์|คีย์บอร์ด)/.test(
      t
    )
  ) {
    return "it_computer";
  }
  if (/(ไฟ|หลอด|ปลั๊ก|สวิตช์|เบรกเกอร์|ไฟดับ)/.test(t)) return "electrical";
  if (/(น้ำ|ประปา|ก๊อก|ชักโครก|ส้วม|ห้องน้ำ|ท่อ|อ่าง|สายฉีด)/.test(t)) {
    return "sanitary";
  }
  return null;
}

function detectLocationFromText(
  text: string,
  locations: OasLocation[]
): OasLocation | null {
  const trimmed = text.trim();
  const lower = trimmed.toLowerCase();

  // Exact or prefixed roomCode match (e.g., "ห้อง 05", "015", "room:05")
  const codeMatch = lower.match(/(?:ห้อง|room[:\s]*)?(\d{2,4}[a-z]?)/);
  if (codeMatch) {
    const code = codeMatch[1];
    const byCode = locations.find(
      (l) => l.roomCode.toLowerCase() === code || l.id.toLowerCase() === code
    );
    if (byCode) return byCode;
  }

  // Substring match against location name
  const byName = locations.find(
    (l) =>
      lower.includes(l.name.toLowerCase()) ||
      lower.includes(`ห้อง ${l.roomCode.toLowerCase()}`)
  );
  return byName ?? null;
}

async function loadLocations(
  db: admin.firestore.Firestore
): Promise<OasLocation[]> {
  try {
    const snap = await db.collection("locations").get();
    if (!snap.empty) {
      return snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<OasLocation, "id">),
      }));
    }
  } catch {
    // fallback to seed
  }
  return SEED_LOCATIONS;
}

function buildZoneQuickReplies(): Array<{ label: string; text: string }> {
  return [
    { label: "ห้องประชุม/อบรม", text: "โซน:meeting_room" },
    { label: "ห้องปฏิบัติงาน", text: "โซน:office" },
    { label: "ผู้บริหาร", text: "โซน:executive" },
    { label: "ส่วนกลาง/ห้องน้ำ", text: "โซน:common" },
    { label: "คลังพัสดุ", text: "โซน:storage" },
    { label: "❌ ยกเลิก", text: "ยกเลิก" },
  ];
}

function buildRoomQuickReplies(
  zone: LocationZone,
  locations: OasLocation[]
): Array<{ label: string; text: string }> {
  const rooms = locations.filter((l) => l.zone === zone && l.isActive !== false);
  const items = rooms.slice(0, 12).map((r) => ({
    label: `${r.roomCode} ${r.name}`.slice(0, 20),
    text: `ห้อง ${r.roomCode}`,
  }));
  items.push({ label: "❌ ยกเลิก", text: "ยกเลิก" });
  return items;
}

function buildCategoryQuickReplies(): Array<{ label: string; text: string }> {
  return [
    { label: "แอร์/ปรับอากาศ", text: "หมวด:ac" },
    { label: "คอมฯ/Wi-Fi/IT", text: "หมวด:it_computer" },
    { label: "ไฟฟ้า/หลอดไฟ", text: "หมวด:electrical" },
    { label: "ประปา/ห้องน้ำ", text: "หมวด:sanitary" },
    { label: "ประตู/อาคาร/อื่นๆ", text: "หมวด:other" },
    { label: "❌ ยกเลิก", text: "ยกเลิก" },
  ];
}

function buildSymptomQuickReplies(
  category: RepairCategory
): Array<{ label: string; text: string }> {
  const presets: Record<RepairCategory, string[]> = {
    ac: ["แอร์ไม่เย็น", "แอร์มีน้ำหยด", "แอร์เปิดไม่ติด"],
    it_computer: ["Wi-Fi ใช้งานไม่ได้", "ปริ้นเตอร์เสีย", "คอมพิวเตอร์เปิดไม่ติด"],
    electrical: ["หลอดไฟขาด/กระพริบ", "ปลั๊กไฟชำรุด", "สวิตช์ไฟเสีย"],
    sanitary: ["ก๊อกน้ำรั่ว", "ชักโครกตัน", "สายฉีดชำระชำรุด"],
    other: ["ประตู/ลูกบิดชำรุด", "โต๊ะ/เก้าอี้ชำรุด", "เครื่องเสียง/โปรเจคเตอร์"],
  };
  return [
    ...presets[category].map((s) => ({ label: s.slice(0, 20), text: s })),
    { label: "❌ ยกเลิก", text: "ยกเลิก" },
  ];
}

async function createTicketFromLineSession(params: {
  db: admin.firestore.Firestore;
  userId: string;
  location: OasLocation;
  category: RepairCategory;
  title: string;
  photosBefore: string[];
}) {
  const { db, userId, location, category, title, photosBefore } = params;
  let matchedStaff: OasUser | undefined;
  const lineSnap = await db
    .collection("users")
    .where("lineUserId", "==", userId)
    .limit(1)
    .get();
  if (!lineSnap.empty) {
    const d = lineSnap.docs[0];
    matchedStaff = { id: d.id, ...(d.data() as Omit<OasUser, "id">) };
  }

  const displayName = matchedStaff?.fullName || (await fetchLineDisplayName(userId));
  const requesterEmail =
    matchedStaff?.email || `line-${userId.slice(-8).toLowerCase()}@line.local`;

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
  const priority = location.defaultPriority ?? "normal";
  const initialStatus = "pending";

  const ticketData: Omit<RepairTicket, "id"> = {
    ticketNo,
    category,
    title: title.slice(0, 140),
    description: "แจ้งซ่อมผ่านแชท LINE OA (Traffy-style)",
    location: {
      id: location.id,
      roomCode: location.roomCode,
      name: location.name,
      building: location.building,
      floor: location.floor,
      zone: location.zone,
    },
    asset: null,
    priority,
    status: initialStatus,
    requester: {
      email: requesterEmail,
      fullName: displayName,
      position: matchedStaff?.position || "ผู้แจ้งซ่อม (LINE Chat)",
      departmentMain:
        matchedStaff?.departmentMain || "สำนักบริการวิชาการ (แจ้งผ่าน LINE)",
      departmentSub: matchedStaff?.departmentSub || "-",
      tel: matchedStaff?.tel || "-",
      sarabanPrefix: matchedStaff?.sarabanPrefix || "อว 660206.1/",
      lineUserId: userId,
    },
    assignee: null,
    photosBefore: photosBefore.slice(0, 4),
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
      actionBy: requesterEmail,
      actionByName: displayName,
      note: "สร้างใบแจ้งซ่อมจากแชท LINE OA (รอรักษาการผู้อำนวยการกองบริหารงานสำนัก รับทราบ/อนุมัติ)",
      createdAt: nowIso,
    });

  // แจ้งเตือนนายประหยัด สืบเมืองซ้าย (praysu@kku.ac.th) เพื่อรับทราบ/อนุมัติก่อนจ่ายงานช่าง
  const appUrl =
    process.env.NEXT_PUBLIC_APP_URL || "https://oas-kku-repair.vercel.app";
  const approverEmail = "praysu@kku.ac.th";
  const approverLineId =
    (await lookupUserLineIdByEmail(approverEmail)) ||
    process.env.LINE_DEFAULT_GROUP_ID ||
    "";
  const catMeta = CATEGORY_MAP[category];
  const prioMeta = PRIORITY_META[priority];
  if (approverLineId) {
    await pushLineFlex(approverLineId, {
      type: "flex",
      altText: `[${ticketNo}] รอรับทราบ/อนุมัติซ่อม — ห้อง ${location.roomCode} ${location.name}`,
      contents: {
        type: "bubble",
        size: "mega",
        header: {
          type: "box",
          layout: "vertical",
          backgroundColor: "#A73B24",
          paddingAll: "14px",
          contents: [
            {
              type: "text",
              text: "OAS KKU REPAIR • รอรับทราบ/อนุมัติซ่อม",
              color: "#FBE5E0",
              size: "xs",
              weight: "bold",
            },
            {
              type: "text",
              text: `${ticketNo} • ${prioMeta.label}`,
              color: "#FFFFFF",
              size: "md",
              weight: "bold",
              margin: "xs",
            },
          ],
        },
        body: {
          type: "box",
          layout: "vertical",
          spacing: "xs",
          paddingAll: "16px",
          contents: [
            { type: "text", text: title, weight: "bold", size: "md", wrap: true },
            {
              type: "text",
              text: `สถานที่: ห้อง ${location.roomCode} ${location.name}`,
              size: "sm",
              wrap: true,
              color: "#334155",
            },
            {
              type: "text",
              text: `หมวดหมู่: ${catMeta.label}`,
              size: "sm",
              color: "#334155",
            },
            {
              type: "text",
              text: `ผู้แจ้ง: ${displayName}`,
              size: "sm",
              color: "#334155",
            },
          ],
        },
        footer: {
          type: "box",
          layout: "vertical",
          spacing: "sm",
          paddingAll: "12px",
          contents: [
            {
              type: "box",
              layout: "horizontal",
              spacing: "sm",
              contents: [
                {
                  type: "button",
                  style: "primary",
                  color: "#059669",
                  height: "sm",
                  flex: 1,
                  action: {
                    type: "postback",
                    label: "✓ อนุมัติซ่อม",
                    displayText: `อนุมัติซ่อม ${ticketNo}`,
                    data: `action=approve_ticket&ticketId=${encodeURIComponent(ticketNo)}`,
                  },
                },
                {
                  type: "button",
                  style: "secondary",
                  height: "sm",
                  flex: 1,
                  action: {
                    type: "postback",
                    label: "✗ ไม่อนุมัติ",
                    displayText: `ไม่อนุมัติ ${ticketNo}`,
                    data: `action=reject_ticket&ticketId=${encodeURIComponent(ticketNo)}`,
                  },
                },
              ],
            },
            {
              type: "button",
              style: "link",
              height: "sm",
              action: {
                type: "uri",
                label: "เปิดดูใบงาน",
                uri: `${appUrl.replace(/\/$/, "")}/tickets/${ticketNo}`,
              },
            },
          ],
        },
      },
    }).catch(() => undefined);
  }

  await sendEmailMessage({
    to: [approverEmail],
    subject: `[ระบบแจ้งซ่อม มข. • ${ticketNo}] แจ้งซ่อมใหม่รออนุมัติ (${catMeta.shortLabel})`,
    html: `<div style="font-family:sans-serif;line-height:1.6;color:#1e293b">
      <h2 style="color:#A73B24">มีใบแจ้งซ่อมใหม่รออนุมัติก่อนจ่ายงานช่าง (${ticketNo})</h2>
      <p><strong>อาการ:</strong> ${title}</p>
      <p><strong>สถานที่:</strong> ห้อง ${location.roomCode} ${location.name}</p>
      <p><strong>หมวดหมู่:</strong> ${catMeta.label}</p>
      <p><strong>ผู้แจ้ง:</strong> ${displayName}</p>
      <p style="margin-top:16px"><a href="${appUrl.replace(/\/$/, "")}/tickets/${ticketNo}" style="background:#246B45;color:#fff;padding:10px 18px;text-decoration:none;border-radius:999px;font-weight:bold">เปิดพิจารณาอนุมัติในระบบ</a></p>
    </div>`,
    source: "repair",
  }).catch(() => undefined);

  return { ticketNo, ticketData, displayName };
}

export async function GET() {
  return NextResponse.json({
    service: "OAS KKU Repair — LINE OA Webhook (Traffy-style Chat + Postback)",
    configured: Boolean(
      process.env.LINE_CHANNEL_ACCESS_TOKEN && process.env.LINE_CHANNEL_SECRET
    ),
    instructions:
      "รองรับการแจ้งซ่อมในแชท LINE (ส่งรูป/ข้อความ + Quick Reply), ติดตามสถานะ, ผูกอีเมล @kku.ac.th และให้คะแนน 1-5 ดาว",
  });
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const secret = process.env.LINE_CHANNEL_SECRET;
    const signature = req.headers.get("x-line-signature") || "";

    if (secret) {
      const expected = crypto
        .createHmac("sha256", secret)
        .update(rawBody)
        .digest("base64");
      if (signature !== expected) {
        return NextResponse.json(
          { ok: false, error: "Invalid LINE signature" },
          { status: 401 }
        );
      }
    }

    const parsed = JSON.parse(rawBody) as {
      events?: Array<{
        type: string;
        replyToken?: string;
        source?: { type: string; userId?: string; groupId?: string };
        message?: { id?: string; type: string; text?: string };
        postback?: { data?: string };
      }>;
    };

    const events = parsed.events ?? [];
    const db = getAdminDb();

    for (const ev of events) {
      const replyToken = ev.replyToken || "";
      const userId = ev.source?.userId;
      const groupId = ev.source?.groupId;

      // 0. รับ Postback จาก LINE Flex Message (อนุมัติซ่อม, ไม่อนุมัติ, ให้คะแนน 1–5 ดาว)
      if (ev.type === "postback" && ev.postback?.data) {
        const params = new URLSearchParams(ev.postback.data);
        const action = params.get("action");
        const ticketId = (params.get("ticketId") || "").trim();

        if (action === "approve_ticket" || action === "reject_ticket") {
          if (!db || !ticketId) {
            await replyLine(replyToken, "ไม่สามารถดำเนินการได้ในขณะนี้");
            continue;
          }
          const ticketRef = db.collection("tickets").doc(ticketId);
          const snap = await ticketRef.get();
          if (!snap.exists) {
            await replyLine(replyToken, `ไม่พบใบงาน ${ticketId} ในระบบ`);
            continue;
          }
          const tData = snap.data() as Omit<RepairTicket, "id">;
          if (tData.status !== "pending") {
            await replyLine(
              replyToken,
              `ใบงาน ${tData.ticketNo || ticketId} ถูกดำเนินการไปแล้ว (${STATUS_META[tData.status]?.label || tData.status})`
            );
            continue;
          }

          const nowIso = new Date().toISOString();
          const appUrl =
            process.env.NEXT_PUBLIC_APP_URL || "https://oas-kku-repair.vercel.app";

          if (action === "approve_ticket") {
            const autoAssignee = resolveAutoAssignee(tData.category, SEED_USERS);
            const assigneeObj = autoAssignee
              ? {
                  email: autoAssignee.email.toLowerCase(),
                  fullName: autoAssignee.fullName,
                  tel: autoAssignee.tel,
                  lineUserId: autoAssignee.lineUserId,
                }
              : null;

            await ticketRef.update({
              status: "assigned",
              assignee: assigneeObj,
              assignedAt: nowIso,
              updatedAt: nowIso,
            });
            await ticketRef.collection("logs").add({
              action: "status_changed",
              fromStatus: "pending",
              toStatus: "assigned",
              actionBy: "praysu@kku.ac.th",
              actorName: "นายประหยัด สืบเมืองซ้าย",
              note: assigneeObj
                ? `อนุมัติรับทราบซ่อมผ่าน LINE และจ่ายงานให้ ${assigneeObj.fullName}`
                : "อนุมัติรับทราบซ่อมผ่าน LINE",
              createdAt: nowIso,
            });

            await replyLine(
              replyToken,
              `✅ อนุมัติใบงาน ${tData.ticketNo} และแจ้งไปยัง ${assigneeObj?.fullName ?? "ช่างผู้รับผิดชอบ"} เรียบร้อยแล้วครับ`
            );

            // แจ้งเตือนช่างผู้รับผิดชอบทาง LINE + Email
            if (assigneeObj) {
              const techLineId =
                assigneeObj.lineUserId ||
                (await lookupUserLineIdByEmail(assigneeObj.email));
              if (techLineId) {
                await pushLineFlex(techLineId, {
                  type: "flex",
                  altText: `[${tData.ticketNo}] ได้รับอนุมัติซ่อม — ห้อง ${tData.location.roomCode}`,
                  contents: {
                    type: "bubble",
                    size: "mega",
                    header: {
                      type: "box",
                      layout: "vertical",
                      backgroundColor: "#2563EB",
                      paddingAll: "14px",
                      contents: [
                        {
                          type: "text",
                          text: "OAS KKU REPAIR • จ่ายงานซ่อม",
                          color: "#DBEAFE",
                          size: "xs",
                          weight: "bold",
                        },
                        {
                          type: "text",
                          text: `${tData.ticketNo} • อนุมัติซ่อมแล้ว`,
                          color: "#FFFFFF",
                          size: "md",
                          weight: "bold",
                          margin: "xs",
                        },
                      ],
                    },
                    body: {
                      type: "box",
                      layout: "vertical",
                      spacing: "xs",
                      paddingAll: "16px",
                      contents: [
                        { type: "text", text: tData.title, weight: "bold", size: "md", wrap: true },
                        { type: "text", text: `สถานที่: ห้อง ${tData.location.roomCode} ${tData.location.name}`, size: "sm", wrap: true, color: "#334155" },
                        { type: "text", text: `ผู้แจ้ง: ${tData.requester.fullName}`, size: "sm", color: "#334155" },
                      ],
                    },
                    footer: {
                      type: "box",
                      layout: "vertical",
                      paddingAll: "12px",
                      contents: [
                        {
                          type: "button",
                          style: "primary",
                          color: "#2563EB",
                          action: {
                            type: "uri",
                            label: "เปิดรับงานซ่อม",
                            uri: `${appUrl.replace(/\/$/, "")}/tickets/${tData.ticketNo}`,
                          },
                        },
                      ],
                    },
                  },
                }).catch(() => undefined);
              }
              await sendEmailMessage({
                to: [assigneeObj.email],
                subject: `[ระบบแจ้งซ่อม มข. • ${tData.ticketNo}] อนุมัติซ่อมและจ่ายงานให้คุณแล้ว`,
                html: `<div style="font-family:sans-serif;line-height:1.6;color:#1e293b">
                  <h2 style="color:#2563EB">ใบแจ้งซ่อม ${tData.ticketNo} ผ่านการรับทราบ/อนุมัติแล้ว</h2>
                  <p><strong>หัวข้อ:</strong> ${tData.title}</p>
                  <p><strong>สถานที่:</strong> ห้อง ${tData.location.roomCode} ${tData.location.name}</p>
                  <p style="margin-top:16px"><a href="${appUrl.replace(/\/$/, "")}/tickets/${tData.ticketNo}" style="background:#2563EB;color:#fff;padding:10px 18px;text-decoration:none;border-radius:999px;font-weight:bold">เปิดรับงานในระบบ</a></p>
                </div>`,
                source: "repair",
              }).catch(() => undefined);
            }
          } else {
            await ticketRef.update({
              status: "cancelled",
              updatedAt: nowIso,
            });
            await ticketRef.collection("logs").add({
              action: "cancelled",
              fromStatus: "pending",
              toStatus: "cancelled",
              actionBy: "praysu@kku.ac.th",
              actorName: "นายประหยัด สืบเมืองซ้าย",
              note: "ไม่อนุมัติคำขอแจ้งซ่อมผ่าน LINE",
              createdAt: nowIso,
            });
            await replyLine(
              replyToken,
              `❌ บันทึกไม่อนุมัติ/ยกเลิกใบงาน ${tData.ticketNo} เรียบร้อยแล้ว`
            );
          }
          continue;
        }

        if (action === "rate") {
          const score = Number(params.get("score"));
          if (
            !db ||
            !ticketId ||
            !Number.isInteger(score) ||
            score < 1 ||
            score > 5
          ) {
            await replyLine(replyToken, "ไม่สามารถบันทึกคะแนนได้ในขณะนี้");
            continue;
          }
          const ticketRef = db.collection("tickets").doc(ticketId);
          const snap = await ticketRef.get();
          if (!snap.exists) {
            await replyLine(replyToken, `ไม่พบใบงาน ${ticketId} ในระบบ`);
            continue;
          }
          const nowIso = new Date().toISOString();
          await ticketRef.update({
            rating: score,
            ratedAt: nowIso,
            updatedAt: nowIso,
          });
          const ticketNo = String(snap.data()?.ticketNo || ticketId);
          await replyLine(
            replyToken,
            `🙏 ขอบคุณสำหรับการประเมิน ${score}/5 ดาวครับ!\nระบบบันทึกคะแนนเข้าใบงาน ${ticketNo} เรียบร้อยแล้ว`
          );
        }
        continue;
      }

      if (ev.type !== "message" || !ev.message) continue;

      // กรณีส่งรูปภาพเข้ามาในแชทส่วนตัว -> บันทึกรูปเข้า Session และถามห้อง/อาการต่อแบบ Traffy Fondue
      if (ev.message.type === "image" && ev.source?.type === "user" && userId) {
        if (!db) {
          await replyLine(
            replyToken,
            "ได้รับรูปภาพแล้ว แต่ระบบยังไม่ได้เชื่อมต่อฐานข้อมูล"
          );
          continue;
        }
        const sessionRef = db.collection("lineSessions").doc(userId);
        const sessionSnap = await sessionRef.get();
        let session: LineChatSession | null = sessionSnap.exists
          ? (sessionSnap.data() as LineChatSession)
          : null;
        if (
          session &&
          Date.now() - Date.parse(session.updatedAt) > SESSION_TTL_MS
        ) {
          session = null;
        }

        const photoUrl = ev.message.id
          ? await uploadLineImageToStorage(ev.message.id)
          : null;
        const nextPhotos = [
          ...(session?.photosBefore ?? []),
          ...(photoUrl ? [photoUrl] : []),
        ].slice(0, 4);

        const nextSession: LineChatSession = {
          step: session?.locationId ? "awaiting_symptom" : "awaiting_location",
          locationId: session?.locationId,
          category: session?.category,
          title: session?.title,
          photosBefore: nextPhotos,
          updatedAt: new Date().toISOString(),
        };
        await sessionRef.set(nextSession);

        if (!nextSession.locationId) {
          await replyLine(
            replyToken,
            "📸 ได้รับรูปภาพเรียบร้อยแล้วครับ!\nกรุณาเลือกโซนของสถานที่ หรือพิมพ์เลขห้อง (เช่น ห้อง 05):",
            buildZoneQuickReplies()
          );
        } else {
          await replyLine(
            replyToken,
            "📸 แนบรูปภาพเพิ่มเติมเรียบร้อยครับ\nกรุณาพิมพ์อาการชำรุดสั้นๆ (เช่น แอร์ไม่เย็น, ไฟดับ):"
          );
        }
        continue;
      }

      if (ev.message.type !== "text") continue;
      const text = (ev.message.text || "").trim();
      const lower = text.toLowerCase();

      // 1. เช็ก Group ID / User ID สำหรับตั้งค่า
      if (lower === "id" || lower === "groupid" || lower === "เช็กไอดี") {
        const msg = groupId
          ? `LINE Group ID ของกลุ่มนี้คือ:\n${groupId}\n(นำไปใส่ใน LINE_DEFAULT_GROUP_ID บน Vercel)`
          : `LINE User ID ของคุณคือ:\n${userId ?? "ไม่พบ"}`;
        await replyLine(replyToken, msg);
        continue;
      }

      // 2. ผูกบัญชีอัตโนมัติเมื่อพิมพ์อีเมล @kku.ac.th
      const emailMatch = lower.match(/[a-z0-9._%+-]+@kku\.ac\.th/);
      if (emailMatch && userId) {
        const email = emailMatch[0];
        if (!db) {
          await replyLine(
            replyToken,
            `ได้รับอีเมล ${email} แล้ว แต่ระบบยังไม่ได้เชื่อมต่อฐานข้อมูล Firebase Admin`
          );
          continue;
        }
        const userRef = db.collection("users").doc(email);
        const snap = await userRef.get();
        if (!snap.exists) {
          await replyLine(
            replyToken,
            `ไม่พบอีเมล ${email} ในรายชื่อบุคลากรสำนักบริการวิชาการ มข. กรุณาตรวจสอบอีเมลหรือติดต่อผู้ดูแลระบบ`
          );
          continue;
        }
        await userRef.update({ lineUserId: userId });
        const fullName = String(snap.data()?.fullName || email);
        await replyLine(
          replyToken,
          `✅ ผูกบัญชีแจ้งเตือนสำเร็จ!\n\nชื่อ: ${fullName}\nอีเมล: ${email}\n\nระบบจะส่งแจ้งเตือนงานซ่อมบำรุง OAS KKU มายัง LINE นี้โดยอัตโนมัติครับ`
        );
        continue;
      }

      // 3. โหมดแจ้งซ่อมและติดตามงานในแชทส่วนตัว (Traffy-style)
      if (ev.source?.type !== "user" || !userId) continue;

      if (!db) {
        const appUrl =
          process.env.NEXT_PUBLIC_APP_URL || "https://oas-kku-repair.vercel.app";
        await replyLine(
          replyToken,
          `แจ้งซ่อมออนไลน์ได้ที่: ${appUrl}/report`
        );
        continue;
      }

      const sessionRef = db.collection("lineSessions").doc(userId);

      // 3.1 ยกเลิก Flow ปัจจุบัน
      if (lower === "ยกเลิก" || lower === "cancel") {
        await sessionRef.delete().catch(() => undefined);
        await replyLine(
          replyToken,
          "ยกเลิกการทำรายการแล้วครับ หากต้องการแจ้งซ่อมใหม่ พิมพ์ \"แจ้งซ่อม\" หรือส่งรูป/อาการมาได้เลย"
        );
        continue;
      }

      // 3.2 ติดตามสถานะงานของฉัน
      if (
        lower === "ติดตามงาน" ||
        lower === "ติดตามสถานะ" ||
        lower === "สถานะ" ||
        lower === "เช็กงาน"
      ) {
        const snap = await db
          .collection("tickets")
          .where("requester.lineUserId", "==", userId)
          .orderBy("createdAt", "desc")
          .limit(5)
          .get()
          .catch(() => null);

        if (!snap || snap.empty) {
          const appUrl =
            process.env.NEXT_PUBLIC_APP_URL || "https://oas-kku-repair.vercel.app";
          await replyLine(
            replyToken,
            `ยังไม่มีรายการแจ้งซ่อมที่ผูกกับ LINE นี้ครับ\n• พิมพ์ "แจ้งซ่อม" เพื่อเริ่มแจ้งในแชท\n• หรือเช็กด้วยเลขใบงาน: ${appUrl}/track`
          );
          continue;
        }

        const lines = snap.docs.map((d) => {
          const t = d.data() as RepairTicket;
          const st = STATUS_META[t.status]?.label || t.status;
          return `• ${t.ticketNo} (${st})\n  ห้อง ${t.location.roomCode} — ${t.title}`;
        });
        await replyLine(
          replyToken,
          `📋 รายการแจ้งซ่อมล่าสุดของคุณ:\n\n${lines.join("\n\n")}`
        );
        continue;
      }

      // 3.3 คำทักทายทั่วไป -> แนะนำวิธีใช้งานสั้นๆ + Quick Reply
      if (
        lower === "สวัสดี" ||
        lower === "hello" ||
        lower === "hi" ||
        lower === "ช่วยเหลือ" ||
        lower === "help"
      ) {
        await replyLine(
          replyToken,
          `สวัสดีครับ ระบบแจ้งซ่อม OAS KKU\n\n• พิมพ์หรือส่งรูปอาการเข้ามาได้เลย เช่น "ห้อง 05 แอร์ไม่เย็น"\n• หรือกดปุ่ม "แจ้งซ่อม" ด้านล่างเพื่อเลือกห้องทีละขั้นตอน`,
          [
            { label: "🔧 แจ้งซ่อม", text: "แจ้งซ่อม" },
            { label: "📋 ติดตามงาน", text: "ติดตามงาน" },
          ]
        );
        continue;
      }

      const locations = await loadLocations(db);

      // 3.4 เริ่ม Flow "แจ้งซ่อม" ใหม่
      if (lower === "แจ้งซ่อม" || lower === "แจ้งปัญหา" || lower === "repair") {
        await sessionRef.set({
          step: "awaiting_location",
          photosBefore: [],
          updatedAt: new Date().toISOString(),
        } satisfies LineChatSession);
        await replyLine(
          replyToken,
          "🔧 เริ่มแจ้งซ่อมครับ (ส่งรูปประกอบได้ตลอด)\nกรุณาเลือกโซนสถานที่ หรือพิมพ์เลขห้องและอาการมาได้เลย เช่น \"ห้อง 05 แอร์ไม่เย็น\":",
          buildZoneQuickReplies()
        );
        continue;
      }

      // โหลด Session ปัจจุบัน (ถ้ามีและยังไม่หมดอายุ)
      const sessionSnap = await sessionRef.get();
      let session: LineChatSession | null = sessionSnap.exists
        ? (sessionSnap.data() as LineChatSession)
        : null;
      if (
        session &&
        Date.now() - Date.parse(session.updatedAt) > SESSION_TTL_MS
      ) {
        session = null;
      }

      // 3.5 เลือกโซนจาก Quick Reply ("โซน:meeting_room")
      if (text.startsWith("โซน:")) {
        const zone = text.replace("โซน:", "").trim() as LocationZone;
        if (ZONE_LABELS[zone]) {
          await replyLine(
            replyToken,
            `📍 กรุณาเลือกห้องในโซน "${ZONE_LABELS[zone]}":`,
            buildRoomQuickReplies(zone, locations)
          );
          continue;
        }
      }

      // 3.6 เลือกหมวดหมู่จาก Quick Reply ("หมวด:ac")
      let explicitCategory: RepairCategory | null = null;
      if (text.startsWith("หมวด:")) {
        const cat = text.replace("หมวด:", "").trim() as RepairCategory;
        if (CATEGORY_MAP[cat]) {
          explicitCategory = cat;
        }
      }

      const detectedLoc = detectLocationFromText(text, locations);
      const detectedCat = explicitCategory || detectCategoryFromText(text);

      // แยกกรณี: ข้อความนี้เป็นแค่การเลือกห้อง ("ห้อง 05") / เลือกหมวด ("หมวด:ac") หรือมีอาการชำรุดมาด้วย
      const isOnlyLocationSelect =
        Boolean(detectedLoc) &&
        text
          .replace(/(?:ห้อง|room[:\s]*)?\d{2,4}[a-z]?/gi, "")
          .replace(detectedLoc?.name || "", "")
          .trim().length < 4;
      const isOnlyCategorySelect = Boolean(explicitCategory);

      const nextLocationId = detectedLoc?.id || session?.locationId;
      const nextCategory = detectedCat || session?.category;
      const nextTitle =
        !isOnlyLocationSelect && !isOnlyCategorySelect
          ? text
          : session?.title;
      const nextPhotos = session?.photosBefore ?? [];

      // ยังไม่มีห้อง -> ถามเลือกโซน/ห้องก่อน
      if (!nextLocationId) {
        await sessionRef.set({
          step: "awaiting_location",
          category: nextCategory,
          title: nextTitle,
          photosBefore: nextPhotos,
          updatedAt: new Date().toISOString(),
        } satisfies LineChatSession);
        await replyLine(
          replyToken,
          nextTitle
            ? `รับทราบอาการ "${nextTitle}" แล้วครับ\nกรุณาเลือกโซนของสถานที่ หรือพิมพ์เลขห้อง (เช่น ห้อง 05):`
            : "กรุณาเลือกโซนของสถานที่ หรือพิมพ์เลขห้อง (เช่น ห้อง 05):",
          buildZoneQuickReplies()
        );
        continue;
      }

      const selectedLoc =
        locations.find((l) => l.id === nextLocationId) || locations[0];

      // มีห้องแล้ว แต่ยังไม่มีหมวดและยังไม่มีอาการ -> ถามหมวดหรืออาการ
      if (!nextTitle && !nextCategory) {
        await sessionRef.set({
          step: "awaiting_category",
          locationId: selectedLoc.id,
          photosBefore: nextPhotos,
          updatedAt: new Date().toISOString(),
        } satisfies LineChatSession);
        await replyLine(
          replyToken,
          `📍 ห้อง ${selectedLoc.roomCode} — ${selectedLoc.name}\nกรุณาเลือกหมวดหมู่งานซ่อม หรือพิมพ์อาการชำรุดได้เลย:`,
          buildCategoryQuickReplies()
        );
        continue;
      }

      // มีห้อง + มีหมวดแล้ว แต่ยังไม่มีอาการ -> ส่งอาการยอดฮิตให้จิ้ม 1 คลิก
      if (!nextTitle && nextCategory) {
        await sessionRef.set({
          step: "awaiting_symptom",
          locationId: selectedLoc.id,
          category: nextCategory,
          photosBefore: nextPhotos,
          updatedAt: new Date().toISOString(),
        } satisfies LineChatSession);
        await replyLine(
          replyToken,
          `📍 ห้อง ${selectedLoc.roomCode} (${CATEGORY_MAP[nextCategory].shortLabel})\nเลือกอาการด่วนด้านล่าง หรือพิมพ์อาการเข้ามาได้เลยครับ:`,
          buildSymptomQuickReplies(nextCategory)
        );
        continue;
      }

      // ครบทั้ง ห้อง + อาการ -> สร้างใบแจ้งซ่อมทันที!
      const finalCategory: RepairCategory = nextCategory || "other";
      const finalTitle = (nextTitle || "แจ้งซ่อมผ่าน LINE").trim();
      const { ticketNo, ticketData } = await createTicketFromLineSession({
        db,
        userId,
        location: selectedLoc,
        category: finalCategory,
        title: finalTitle,
        photosBefore: nextPhotos,
      });

      await sessionRef.delete().catch(() => undefined);

      const appUrl =
        process.env.NEXT_PUBLIC_APP_URL || "https://oas-kku-repair.vercel.app";
      const catMeta = CATEGORY_MAP[finalCategory];
      await replyLineMessages(replyToken, [
        {
          type: "flex",
          altText: `รับแจ้งซ่อม ${ticketNo} เรียบร้อยแล้ว`,
          contents: {
            type: "bubble",
            size: "mega",
            header: {
              type: "box",
              layout: "vertical",
              backgroundColor: "#246B45",
              paddingAll: "14px",
              contents: [
                {
                  type: "text",
                  text: "OAS KKU REPAIR • รับเรื่องแล้ว",
                  color: "#D1FAE5",
                  size: "xs",
                  weight: "bold",
                },
                {
                  type: "text",
                  text: `เลขใบงาน ${ticketNo}`,
                  color: "#FFFFFF",
                  size: "lg",
                  weight: "bold",
                  margin: "xs",
                },
              ],
            },
            body: {
              type: "box",
              layout: "vertical",
              spacing: "xs",
              paddingAll: "16px",
              contents: [
                {
                  type: "text",
                  text: finalTitle,
                  weight: "bold",
                  size: "md",
                  wrap: true,
                },
                {
                  type: "text",
                  text: `📍 ห้อง ${selectedLoc.roomCode} — ${selectedLoc.name}`,
                  size: "sm",
                  wrap: true,
                  color: "#334155",
                },
                {
                  type: "text",
                  text: `🔧 หมวด: ${catMeta.label}`,
                  size: "sm",
                  color: "#334155",
                },
                {
                  type: "text",
                  text: `👷 ผู้รับผิดชอบ: ${
                    ticketData.assignee?.fullName ?? "รอจ่ายงาน"
                  }`,
                  size: "sm",
                  color: "#334155",
                },
              ],
            },
            footer: {
              type: "box",
              layout: "vertical",
              paddingAll: "12px",
              contents: [
                {
                  type: "button",
                  style: "primary",
                  color: "#246B45",
                  action: {
                    type: "uri",
                    label: "ติดตามสถานะใบงาน",
                    uri: `${appUrl.replace(/\/$/, "")}/track/${ticketNo}`,
                  },
                },
              ],
            },
          },
        },
      ]);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("LINE webhook error:", err);
    return NextResponse.json(
      { ok: false, error: "LINE webhook processing error" },
      { status: 500 }
    );
  }
}
