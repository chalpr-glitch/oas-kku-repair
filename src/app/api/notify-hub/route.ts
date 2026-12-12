import { NextResponse } from "next/server";
import {
  buildUnifiedLineFlex,
  getFirebaseAdminDb,
  getNotificationHubHealth,
  lookupUserLineIdByEmail,
  pushLineFlex,
  sendEmailMessage,
  SOURCE_LABELS,
  SOURCE_SUBJECT_PREFIXES,
  type UnifiedNotifyInput,
} from "@/lib/notification-service";

export async function GET() {
  return NextResponse.json({
    service: "OAS KKU Central Notification Hub",
    ...getNotificationHubHealth(),
  });
}

export async function POST(req: Request) {
  try {
    // ตรวจสอบ API Key สำหรับระบบภายนอก (เช่น oaskkuapprove, Borrow_OAS)
    // อนุญาตให้หน้า Admin Test ภายในระบบเรียกได้เมื่อส่ง x-oas-internal-test: 1
    const configuredHubKey = process.env.OAS_NOTIFY_HUB_KEY?.trim();
    const providedKey = req.headers.get("x-oas-hub-key")?.trim();
    const isInternalTest = req.headers.get("x-oas-internal-test") === "1";

    if (configuredHubKey && !isInternalTest && providedKey !== configuredHubKey) {
      return NextResponse.json(
        { ok: false, error: "Unauthorized: invalid x-oas-hub-key" },
        { status: 401 }
      );
    }

    const body = (await req.json()) as UnifiedNotifyInput;
    if (!body?.title || !body?.source) {
      return NextResponse.json(
        { ok: false, error: "Missing required fields: source, title" },
        { status: 400 }
      );
    }

    const recipientEmails = (body.recipientEmails ?? [])
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);

    // 1. ค้นหา LINE User ID อัตโนมัติจากอีเมลผู้รับใน Firestore users/{email}
    const resolvedLineIds = new Set<string>(body.recipientLineIds ?? []);
    for (const email of recipientEmails) {
      const foundId = await lookupUserLineIdByEmail(email);
      if (foundId) resolvedLineIds.add(foundId);
    }
    if (body.sendToDefaultLineGroup && process.env.LINE_DEFAULT_GROUP_ID) {
      resolvedLineIds.add(process.env.LINE_DEFAULT_GROUP_ID);
    }

    const flexMessage = buildUnifiedLineFlex(body);

    // 2. ยิง LINE Flex Message ไปยังทุกเป้าหมาย
    const lineTargets = Array.from(resolvedLineIds);
    const lineResults =
      lineTargets.length > 0
        ? await Promise.all(
            lineTargets.map(async (targetId) => ({
              target: targetId.slice(0, 6) + "...",
              ...(await pushLineFlex(targetId, flexMessage)),
            }))
          )
        : [
            {
              target: "none",
              status: "simulated" as const,
              reason:
                "No linked LINE User ID found for recipients and no default group configured",
            },
          ];

    // 3. ยิง Email (Gmail SMTP หรือ Resend API)
    const accent = body.accentColor || "#246B45";
    const actionUrl =
      body.actionUrl ||
      process.env.NEXT_PUBLIC_APP_URL ||
      "https://oas-kku-repair.vercel.app";
    const fieldsHtml = (body.fields ?? [])
      .map((f) => `<p style="margin:4px 0"><strong>${f.label}:</strong> ${f.value}</p>`)
      .join("");

    const sourceLabel = SOURCE_LABELS[body.source] || SOURCE_LABELS.portal;
    const subjectPrefix = SOURCE_SUBJECT_PREFIXES[body.source] || SOURCE_SUBJECT_PREFIXES.portal;

    const emailHtml = `
      <div style="font-family:sans-serif;line-height:1.6;color:#1e293b;max-width:560px">
        <div style="background:${accent};color:#fff;padding:16px 20px;border-radius:12px 12px 0 0">
          <div style="font-size:11px;opacity:0.85;text-transform:uppercase">${sourceLabel}</div>
          <h2 style="margin:4px 0 0;font-size:18px">${body.title}</h2>
        </div>
        <div style="border:1px solid #e2e8f0;border-top:none;padding:18px 20px;border-radius:0 0 12px 12px">
          ${body.subtitle ? `<p style="font-weight:bold;color:${accent};margin-top:0">${body.subtitle}</p>` : ""}
          ${fieldsHtml}
          ${body.note ? `<p style="color:#64748b;font-size:13px">หมายเหตุ: ${body.note}</p>` : ""}
          <p style="margin-top:18px">
            <a href="${actionUrl}" style="background:${accent};color:#fff;padding:10px 18px;text-decoration:none;border-radius:999px;font-weight:bold;font-size:13px">
              ${body.actionLabel || "เปิดดูในระบบ"}
            </a>
          </p>
        </div>
      </div>
    `;

    const emailResult = await sendEmailMessage({
      to: recipientEmails,
      subject: `[${subjectPrefix}] ${body.title}`,
      html: emailHtml,
      source: body.source,
    });

    // 4. บันทึก Log ลง Firestore (ผ่าน Admin SDK)
    const db = getFirebaseAdminDb();
    if (db) {
      await db
        .collection("notification_logs")
        .add({
          source: body.source,
          title: body.title,
          recipientEmails,
          lineTargetCount: lineTargets.length,
          lineResults,
          emailResult,
          createdAt: new Date().toISOString(),
        })
        .catch(() => null);
    }

    return NextResponse.json({
      ok: true,
      channels: {
        line: lineResults,
        email: emailResult,
      },
      flexPreview: flexMessage,
    });
  } catch (err) {
    console.error("Notify Hub error:", err);
    return NextResponse.json(
      { ok: false, error: "Failed to dispatch hub notification" },
      { status: 500 }
    );
  }
}
