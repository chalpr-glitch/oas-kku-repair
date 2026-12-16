import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import admin from "firebase-admin";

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
      });
      return admin.firestore();
    }
    const p =
      process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
      path.join(process.cwd(), "service-account.json");
    if (!fs.existsSync(p)) return null;
    admin.initializeApp({
      credential: admin.credential.cert(JSON.parse(fs.readFileSync(p, "utf8"))),
    });
    return admin.firestore();
  } catch {
    return null;
  }
}

async function replyLine(replyToken: string, text: string) {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token || !replyToken) return;
  await fetch("https://api.line.me/v2/bot/message/reply", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      replyToken,
      messages: [{ type: "text", text }],
    }),
  });
}

export async function GET() {
  return NextResponse.json({
    service: "OAS KKU Repair — LINE OA Webhook",
    configured: Boolean(
      process.env.LINE_CHANNEL_ACCESS_TOKEN && process.env.LINE_CHANNEL_SECRET
    ),
    instructions:
      "ตั้งค่า Webhook URL นี้ใน LINE Developers Console เพื่อให้บุคลากรพิมพ์อีเมล @kku.ac.th ผูกแจ้งเตือนอัตโนมัติ",
  });
}

export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    const secret = process.env.LINE_CHANNEL_SECRET;
    const signature = req.headers.get("x-line-signature") || "";

    // ตรวจสอบลายเซ็น HMAC-SHA256 จาก LINE Platform เมื่อตั้งค่า LINE_CHANNEL_SECRET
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
        message?: { type: string; text?: string };
        postback?: { data?: string };
      }>;
    };

    const events = parsed.events ?? [];
    const db = getAdminDb();

    for (const ev of events) {
      const replyToken = ev.replyToken || "";
      const userId = ev.source?.userId;
      const groupId = ev.source?.groupId;

      // 0. รับการประเมินความพึงพอใจ 1–5 ดาวจากปุ่ม Postback ใน LINE Flex Message
      if (ev.type === "postback" && ev.postback?.data) {
        const params = new URLSearchParams(ev.postback.data);
        if (params.get("action") === "rate") {
          const ticketId = (params.get("ticketId") || "").trim();
          const score = Number(params.get("score"));
          if (!db || !ticketId || !Number.isInteger(score) || score < 1 || score > 5) {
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

      if (ev.type !== "message" || ev.message?.type !== "text") continue;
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

      // 2. ผูกบัญชีอัตโนมัติเมื่อพิมพ์อีเมล @kku.ac.th (เช่น "chalpr@kku.ac.th" หรือ "ผูก chalpr@kku.ac.th")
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

      // 3. ข้อความแนะนำเมื่อทักแชทส่วนตัว
      if (ev.source?.type === "user") {
        await replyLine(
          replyToken,
          `สวัสดีครับ ระบบแจ้งซ่อมบำรุง OAS KKU\n\n• พิมพ์อีเมล @kku.ac.th ของคุณ เพื่อผูกรับแจ้งเตือนอัตโนมัติ\n• พิมพ์ "id" เพื่อดู LINE User ID ของคุณ\n• แจ้งซ่อมออนไลน์: ${
            process.env.NEXT_PUBLIC_APP_URL ||
            "https://oas-kku-repair.vercel.app"
          }/report`
        );
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("LINE webhook error:", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
