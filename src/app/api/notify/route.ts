import { NextResponse } from "next/server";
import {
  CATEGORY_MAP,
  PRIORITY_META,
  STATUS_META,
} from "@/lib/constants";
import {
  getFirebaseAdminDb,
  getNotificationHubHealth,
  lookupUserLineIdByEmail,
  pushLineFlex,
  sendEmailMessage,
} from "@/lib/notification-service";
import type {
  InventoryItem,
  NotifyEventPayload,
  ProcurementRequest,
  RepairTicket,
} from "@/types/repair";

const notifyRateMap = new Map<string, { count: number; resetAt: number }>();
const NOTIFY_RATE_MAX = 20;
const NOTIFY_RATE_WINDOW_MS = 5 * 60 * 1000;

function checkNotifyRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = notifyRateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    notifyRateMap.set(ip, { count: 1, resetAt: now + NOTIFY_RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= NOTIFY_RATE_MAX) return false;
  entry.count += 1;
  return true;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) =>
    ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[char] || char
  );
}

const EVENT_TITLES: Record<NotifyEventPayload["event"], string> = {
  ticket_created: "แจ้งซ่อมใหม่เข้าสู่ระบบ (รออนุมัติ)",
  ticket_assigned: "อนุมัติซ่อมและจ่ายงานให้ช่างแล้ว",
  ticket_in_progress: "ช่างรับงานและกำลังดำเนินการซ่อม",
  ticket_waiting_procurement: "ใบงานเปลี่ยนเป็นรอจัดซื้อ/จัดจ้าง",
  ticket_completed: "งานซ่อมเสร็จสิ้นแล้ว",
  ticket_cancelled: "ใบแจ้งซ่อมถูกยกเลิก",
  low_stock_alert: "แจ้งเตือนสต็อกอะไหล่ห้อง 015 ใกล้หมด",
  pr_created: "มีใบขอจัดซื้อ/จัดจ้างรออนุมัติ",
  pr_step_approved: "ใบขอจัดซื้อ/จัดจ้างผ่านการอนุมัติขั้นต่อไป",
  pr_approved: "ใบขอจัดซื้อ/จัดจ้างอนุมัติครบ 3 ขั้นแล้ว",
  pr_rejected: "ใบขอจัดซื้อ/จัดจ้างถูกตีกลับเพื่อแก้ไข",
};

const EVENT_COLORS: Record<NotifyEventPayload["event"], string> = {
  ticket_created: "#A73B24",
  ticket_assigned: "#2563EB",
  ticket_in_progress: "#D97706",
  ticket_waiting_procurement: "#7C3AED",
  ticket_completed: "#059669",
  ticket_cancelled: "#DC2626",
  low_stock_alert: "#DC2626",
  pr_created: "#7C3AED",
  pr_step_approved: "#2563EB",
  pr_approved: "#059669",
  pr_rejected: "#E11D48",
};

function buildLineFlexMessage(
  payload: NotifyEventPayload,
  appUrl: string,
  options?: { includeRatingButtons?: boolean; includeApprovalButtons?: boolean }
) {
  const { ticket, procurement, inventoryItem, event, note } = payload;
  const headerColor = EVENT_COLORS[event];
  const title = EVENT_TITLES[event];

  if (!ticket) {
    const targetUrl = procurement
      ? `${appUrl.replace(/\/$/, "")}/procurements`
      : `${appUrl.replace(/\/$/, "")}/inventory`;
    const subtitle = procurement
      ? `${procurement.prNo} • ${procurement.totalAmount.toLocaleString()} บาท`
      : inventoryItem
      ? `${inventoryItem.sku} • คงเหลือ ${inventoryItem.qtyOnHand} ${inventoryItem.unit}`
      : "OAS KKU Operations";
    const bodyText = procurement
      ? `${procurement.subject} (${procurement.roomLabel})`
      : inventoryItem
      ? `${inventoryItem.name} ต่ำกว่าจุดสั่งซื้อ (${inventoryItem.minStock} ${inventoryItem.unit})`
      : note || title;

    return {
      type: "flex",
      altText: `${title}: ${subtitle}`,
      contents: {
        type: "bubble",
        size: "mega",
        header: {
          type: "box",
          layout: "vertical",
          backgroundColor: headerColor,
          paddingAll: "14px",
          contents: [
            {
              type: "text",
              text: "OAS KKU REPAIR • PHASE 2",
              color: "#FBE5E0",
              size: "xs",
              weight: "bold",
            },
            {
              type: "text",
              text: title,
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
          spacing: "sm",
          paddingAll: "16px",
          contents: [
            {
              type: "text",
              text: subtitle,
              weight: "bold",
              size: "sm",
              color: headerColor,
            },
            {
              type: "text",
              text: bodyText,
              size: "sm",
              wrap: true,
              color: "#334155",
            },
            ...(note
              ? [
                  {
                    type: "text",
                    text: `หมายเหตุ: ${note}`,
                    size: "xs",
                    wrap: true,
                    color: "#64748B",
                  },
                ]
              : []),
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
              color: headerColor,
              action: {
                type: "uri",
                label: "เปิดดูในระบบ",
                uri: targetUrl,
              },
            },
          ],
        },
      },
    };
  }

  const category = CATEGORY_MAP[ticket.category];
  const status = STATUS_META[ticket.status];
  const priority = PRIORITY_META[ticket.priority];
  const ticketUrl = `${appUrl.replace(/\/$/, "")}/tickets/${ticket.id}`;

  const rawDesc = (ticket.description || "").trim();
  const scheduleMatch = rawDesc.match(/\[เวลาที่สะดวก:\s*([^\]]+)\]/);
  const preferredSchedule = scheduleMatch ? scheduleMatch[1].trim() : "";
  const cleanSymptomDesc = rawDesc
    .replace(/\[เวลาที่สะดวก:\s*[^\]]+\]/g, "")
    .replace(/\[(เครื่องประจำตัว|อุปกรณ์ส่วนกลาง\/ห้องประชุม)[^\]]*\]/g, "")
    .trim();
  const assetCodeText = (ticket.assetNumber || ticket.asset?.assetCode || "").trim();
  const isItTicket = ticket.category === "it_computer";

  return {
    type: "flex",
    altText: `[${ticket.ticketNo}] ${title} — ห้อง ${ticket.location.roomCode} ${ticket.location.name}`,
    contents: {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: headerColor,
        paddingAll: "14px",
        contents: [
          {
            type: "text",
            text: "OAS KKU REPAIR",
            color: "#FBE5E0",
            size: "xs",
            weight: "bold",
          },
          {
            type: "text",
            text: title,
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
        spacing: "sm",
        paddingAll: "16px",
        contents: [
          {
            type: "text",
            text: `${ticket.ticketNo} • ${priority.label}`,
            weight: "bold",
            size: "sm",
            color: headerColor,
          },
          {
            type: "text",
            text: ticket.title,
            weight: "bold",
            size: "md",
            wrap: true,
          },
          { type: "separator", margin: "md" },
          {
            type: "box",
            layout: "vertical",
            margin: "md",
            spacing: "xs",
            contents: [
              {
                type: "text",
                text: `สถานที่: ห้อง ${ticket.location.roomCode} ${ticket.location.name}`,
                size: "sm",
                wrap: true,
                color: "#334155",
              },
              {
                type: "text",
                text: `หมวดหมู่: ${category.label}`,
                size: "sm",
                wrap: true,
                color: "#334155",
              },
              ...(isItTicket && ticket.itScope
                ? [
                    {
                      type: "text",
                      text: `ประเภทอุปกรณ์: ${
                        ticket.itScope === "shared"
                          ? "อุปกรณ์ส่วนกลาง / ห้องประชุม"
                          : "เครื่องประจำตัว"
                      }`,
                      size: "sm",
                      wrap: true,
                      color: "#334155",
                    },
                  ]
                : []),
              ...(isItTicket && ticket.equipmentType
                ? [
                    {
                      type: "text",
                      text: `ชนิดอุปกรณ์: ${ticket.equipmentType}`,
                      size: "sm",
                      wrap: true,
                      color: "#334155",
                    },
                  ]
                : []),
              ...(isItTicket && ticket.targetUserName
                ? [
                    {
                      type: "text",
                      text: `เจ้าของเครื่อง: ${ticket.targetUserName}`,
                      size: "sm",
                      wrap: true,
                      color: "#334155",
                    },
                  ]
                : []),
              ...(assetCodeText
                ? [
                    {
                      type: "text",
                      text: `เลขครุภัณฑ์: ${assetCodeText}`,
                      size: "sm",
                      wrap: true,
                      color: "#334155",
                    },
                  ]
                : []),
              ...(preferredSchedule
                ? [
                    {
                      type: "text",
                      text: `วัน/เวลาที่สะดวก: ${preferredSchedule}`,
                      size: "sm",
                      wrap: true,
                      color: "#334155",
                    },
                  ]
                : []),
              ...(cleanSymptomDesc
                ? [
                    {
                      type: "text",
                      text: `อาการที่พบ: ${cleanSymptomDesc.slice(0, 160)}${
                        cleanSymptomDesc.length > 160 ? "…" : ""
                      }`,
                      size: "sm",
                      wrap: true,
                      color: "#334155",
                    },
                  ]
                : []),
              {
                type: "text",
                text: `สถานะ: ${status.label}`,
                size: "sm",
                wrap: true,
                color: "#334155",
              },
              {
                type: "text",
                text: `ผู้แจ้ง: ${ticket.requester.fullName} (โทร. ${ticket.requester.tel || "-"})`,
                size: "sm",
                wrap: true,
                color: "#334155",
              },
              {
                type: "text",
                text: `ผู้รับผิดชอบ: ${ticket.assignee?.fullName ?? "รอจ่ายงาน"}`,
                size: "sm",
                wrap: true,
                color: "#334155",
              },
              ...(note
                ? [
                    {
                      type: "text",
                      text: `หมายเหตุ: ${note}`,
                      size: "sm",
                      wrap: true,
                      color: "#64748B",
                    },
                  ]
                : []),
            ],
          },
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        paddingAll: "12px",
        contents: [
          ...(options?.includeApprovalButtons &&
          event === "ticket_created" &&
          ticket.status === "pending"
            ? [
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
                        displayText: `อนุมัติซ่อม ${ticket.ticketNo}`,
                        data: `action=approve_ticket&ticketId=${encodeURIComponent(
                          ticket.id
                        )}`,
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
                        displayText: `ไม่อนุมัติ ${ticket.ticketNo}`,
                        data: `action=reject_ticket&ticketId=${encodeURIComponent(
                          ticket.id
                        )}`,
                      },
                    },
                  ],
                },
              ]
            : []),
          ...(options?.includeRatingButtons && event === "ticket_completed"
            ? [
                {
                  type: "text",
                  text: "กรุณาให้คะแนนความพึงพอใจงานซ่อม:",
                  size: "xs",
                  weight: "bold",
                  color: "#475569",
                  align: "center",
                },
                {
                  type: "box",
                  layout: "horizontal",
                  spacing: "xs",
                  contents: [1, 2, 3, 4, 5].map((score) => ({
                    type: "button",
                    style: "secondary",
                    height: "sm",
                    flex: 1,
                    action: {
                      type: "postback",
                      label: `${score}★`,
                      displayText: `ให้คะแนน ${score} ดาว (${ticket.ticketNo})`,
                      data: `action=rate&ticketId=${encodeURIComponent(
                        ticket.id
                      )}&score=${score}`,
                    },
                  })),
                },
              ]
            : []),
          {
            type: "button",
            style: "primary",
            color: headerColor,
            action: {
              type: "uri",
              label: "เปิดดูรายละเอียดใบงาน",
              uri: ticketUrl,
            },
          },
        ],
      },
    },
  };
}

export async function GET() {
  return NextResponse.json({
    service: "OAS KKU Repair Notification Webhook",
    ...getNotificationHubHealth(),
  });
}

export async function POST(req: Request) {
  try {
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (!checkNotifyRateLimit(ip)) {
      return NextResponse.json(
        { ok: false, error: "Too many notification requests" },
        { status: 429 }
      );
    }

    const payload = (await req.json()) as NotifyEventPayload;
    if (
      !payload?.event ||
      !EVENT_TITLES[payload.event] ||
      (!payload.ticket && !payload.procurement && !payload.inventoryItem)
    ) {
      return NextResponse.json(
        { ok: false, error: "Invalid notification payload" },
        { status: 400 }
      );
    }

    // ในโหมด Live Firebase: ตรวจสอบว่าเอกสารอ้างอิงมีอยู่จริงใน Firestore และใช้ข้อมูลผู้รับจากฐานข้อมูลจริง
    let verifiedTicket = payload.ticket;
    let verifiedProcurement = payload.procurement;
    let verifiedInventory = payload.inventoryItem;

    const db = getFirebaseAdminDb();
    if (db) {
      if (payload.ticket) {
        const ticketId = (payload.ticket.ticketNo || payload.ticket.id || "").trim();
        if (!ticketId) {
          return NextResponse.json(
            { ok: false, error: "Missing ticket identifier" },
            { status: 400 }
          );
        }
        const snap = await db.collection("tickets").doc(ticketId).get();
        if (!snap.exists) {
          return NextResponse.json(
            { ok: false, error: "Ticket not found" },
            { status: 404 }
          );
        }
        verifiedTicket = {
          id: snap.id,
          ...(snap.data() as Omit<RepairTicket, "id">),
        };
      } else if (payload.procurement) {
        const prId = (payload.procurement.prNo || payload.procurement.id || "").trim();
        if (!prId) {
          return NextResponse.json(
            { ok: false, error: "Missing procurement identifier" },
            { status: 400 }
          );
        }
        const snap = await db.collection("procurements").doc(prId).get();
        if (!snap.exists) {
          return NextResponse.json(
            { ok: false, error: "Procurement request not found" },
            { status: 404 }
          );
        }
        verifiedProcurement = {
          id: snap.id,
          ...(snap.data() as Omit<ProcurementRequest, "id">),
        };
      } else if (payload.inventoryItem) {
        const itemId = (payload.inventoryItem.id || "").trim();
        if (!itemId) {
          return NextResponse.json(
            { ok: false, error: "Missing inventory item identifier" },
            { status: 400 }
          );
        }
        const snap = await db.collection("inventory").doc(itemId).get();
        if (!snap.exists) {
          return NextResponse.json(
            { ok: false, error: "Inventory item not found" },
            { status: 404 }
          );
        }
        verifiedInventory = {
          id: snap.id,
          ...(snap.data() as Omit<InventoryItem, "id">),
        };
      }
    }

    const verifiedPayload: NotifyEventPayload = {
      ...payload,
      ticket: verifiedTicket,
      procurement: verifiedProcurement,
      inventoryItem: verifiedInventory,
    };

    const appUrl =
      process.env.NEXT_PUBLIC_APP_URL || "https://oas-kku-repair.vercel.app";
    const defaultLineGroup = process.env.LINE_DEFAULT_GROUP_ID;

    // 1. ค้นหา LINE User ID และส่ง Flex Message ตามบทบาท
    const isTicketStatusForRequester =
      verifiedPayload.event === "ticket_in_progress" ||
      verifiedPayload.event === "ticket_waiting_procurement" ||
      verifiedPayload.event === "ticket_completed" ||
      verifiedPayload.event === "ticket_cancelled";

    const isPendingApproval =
      verifiedPayload.event === "ticket_created" &&
      verifiedTicket?.status === "pending";

    const flexMessage = buildLineFlexMessage(verifiedPayload, appUrl, {
      includeRatingButtons: verifiedPayload.event === "ticket_completed",
      includeApprovalButtons: isPendingApproval,
    });

    const primaryRecipientEmail =
      verifiedPayload.event === "low_stock_alert"
        ? "cprako@kku.ac.th"
        : verifiedPayload.event === "pr_created" || isPendingApproval
        ? "praysu@kku.ac.th"
        : verifiedPayload.event === "ticket_created" ||
          verifiedPayload.event === "ticket_assigned"
        ? verifiedTicket?.assignee?.email || verifiedTicket?.requester.email
        : verifiedTicket?.requester.email || verifiedProcurement?.createdBy;

    const lookedUpLineId =
      primaryRecipientEmail && !primaryRecipientEmail.endsWith("@line.local")
        ? await lookupUserLineIdByEmail(primaryRecipientEmail)
        : null;

    const requesterLineId =
      verifiedTicket?.requester.lineUserId ||
      (verifiedTicket?.requester.email &&
      !verifiedTicket.requester.email.endsWith("@line.local")
        ? await lookupUserLineIdByEmail(verifiedTicket.requester.email)
        : null);

    const targetLineId = isTicketStatusForRequester
      ? requesterLineId || defaultLineGroup || ""
      : isPendingApproval
      ? lookedUpLineId || defaultLineGroup || ""
      : verifiedTicket?.assignee?.lineUserId ||
        lookedUpLineId ||
        defaultLineGroup ||
        "";

    const lineResult = await pushLineFlex(targetLineId, flexMessage);

    // เมื่อเปิดใบงานใหม่, จ่ายงานหลังอนุมัติ, หรือปิดงาน: ส่งการ์ดแจ้งผู้แจ้งโดยตรงด้วย (Traffy Fondue Loop)
    let requesterLineResult: Awaited<ReturnType<typeof pushLineFlex>> | null =
      null;
    if (
      verifiedTicket &&
      requesterLineId &&
      (verifiedPayload.event === "ticket_created" ||
        verifiedPayload.event === "ticket_assigned" ||
        verifiedPayload.event === "ticket_completed")
    ) {
      if (
        (verifiedPayload.event === "ticket_created" ||
          verifiedPayload.event === "ticket_assigned") &&
        requesterLineId !== targetLineId
      ) {
        const requesterFlex = buildLineFlexMessage(verifiedPayload, appUrl, {
          includeApprovalButtons: false,
        });
        requesterLineResult = await pushLineFlex(requesterLineId, requesterFlex);
      } else if (verifiedPayload.event === "ticket_completed") {
        const ratingFlex = buildLineFlexMessage(verifiedPayload, appUrl, {
          includeRatingButtons: true,
        });
        requesterLineResult = await pushLineFlex(requesterLineId, ratingFlex);
      }
    }

    // 2. ส่ง Email (รองรับทั้ง Gmail SMTP และ Resend API อัตโนมัติ)
    const refCode =
      verifiedTicket?.ticketNo ||
      verifiedProcurement?.prNo ||
      verifiedInventory?.sku ||
      "OAS";
    const subject = `[ระบบแจ้งซ่อม มข. • ${refCode}] ${EVENT_TITLES[verifiedPayload.event]}`;
    const targetUrl = verifiedTicket
      ? `${appUrl.replace(/\/$/, "")}/tickets/${encodeURIComponent(verifiedTicket.id)}`
      : verifiedProcurement
      ? `${appUrl.replace(/\/$/, "")}/procurements`
      : `${appUrl.replace(/\/$/, "")}/inventory`;

    const html = `
      <div style="font-family:sans-serif;line-height:1.6;color:#1e293b">
        <h2 style="color:#246B45;margin-bottom:4px">${escapeHtml(EVENT_TITLES[verifiedPayload.event])}</h2>
        <p><strong>รหัสอ้างอิง:</strong> ${escapeHtml(refCode)}</p>
        ${
          verifiedTicket
            ? `<p><strong>หัวข้อ:</strong> ${escapeHtml(verifiedTicket.title)}</p>
               <p><strong>สถานที่:</strong> ห้อง ${escapeHtml(verifiedTicket.location.roomCode)} ${escapeHtml(verifiedTicket.location.name)}</p>
               ${
                 verifiedTicket.category === "it_computer" && verifiedTicket.itScope
                   ? `<p><strong>ประเภทอุปกรณ์:</strong> ${
                       verifiedTicket.itScope === "shared"
                         ? "อุปกรณ์ส่วนกลาง / ห้องประชุม"
                         : "เครื่องประจำตัว"
                     }${verifiedTicket.equipmentType ? ` (${escapeHtml(verifiedTicket.equipmentType)})` : ""}</p>`
                   : ""
               }
               ${
                 verifiedTicket.targetUserName
                   ? `<p><strong>เจ้าของเครื่อง:</strong> ${escapeHtml(verifiedTicket.targetUserName)}</p>`
                   : ""
               }
               ${
                 verifiedTicket.assetNumber || verifiedTicket.asset?.assetCode
                   ? `<p><strong>เลขครุภัณฑ์:</strong> ${escapeHtml(
                       verifiedTicket.assetNumber || verifiedTicket.asset?.assetCode || ""
                     )}</p>`
                   : ""
               }`
            : ""
        }
        ${verifiedProcurement ? `<p><strong>เรื่อง:</strong> ${escapeHtml(verifiedProcurement.subject)}</p><p><strong>วงเงินประมาณการ:</strong> ${verifiedProcurement.totalAmount.toLocaleString()} บาท</p>` : ""}
        ${verifiedInventory ? `<p><strong>รายการพัสดุ:</strong> ${escapeHtml(verifiedInventory.name)} (คงเหลือ ${verifiedInventory.qtyOnHand} ${escapeHtml(verifiedInventory.unit)})</p>` : ""}
        ${verifiedPayload.note ? `<p><strong>หมายเหตุ:</strong> ${escapeHtml(verifiedPayload.note)}</p>` : ""}
        <p style="margin-top:16px">
          <a href="${escapeHtml(targetUrl)}" style="background:#246B45;color:#fff;padding:10px 18px;text-decoration:none;border-radius:999px;font-weight:bold">
            เปิดดูในระบบ OAS KKU Repair
          </a>
        </p>
      </div>
    `;

    const canSendEmail =
      Boolean(primaryRecipientEmail) &&
      !primaryRecipientEmail!.endsWith("@line.local");

    const emailResult = await sendEmailMessage({
      to: canSendEmail ? [primaryRecipientEmail!] : [],
      subject,
      html,
      source: "repair",
    });

    return NextResponse.json({
      ok: true,
      channels: {
        line: lineResult,
        requesterLine: requesterLineResult,
        email: emailResult,
      },
      flexPreview: flexMessage,
    });
  } catch (err) {
    console.error("Notify webhook error:", err);
    return NextResponse.json(
      { ok: false, error: "Failed to process notification" },
      { status: 500 }
    );
  }
}
