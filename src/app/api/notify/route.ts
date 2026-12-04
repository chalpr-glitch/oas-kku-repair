import { NextResponse } from "next/server";
import {
  CATEGORY_MAP,
  PRIORITY_META,
  STATUS_META,
} from "@/lib/constants";
import type { NotifyEventPayload } from "@/types/repair";

const EVENT_TITLES: Record<NotifyEventPayload["event"], string> = {
  ticket_created: "แจ้งซ่อมใหม่เข้าสู่ระบบ",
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

function buildLineFlexMessage(payload: NotifyEventPayload, appUrl: string) {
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
              {
                type: "text",
                text: `สถานะ: ${status.label}`,
                size: "sm",
                wrap: true,
                color: "#334155",
              },
              {
                type: "text",
                text: `ผู้แจ้ง: ${ticket.requester.fullName} (โทร. ${ticket.requester.tel})`,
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
        paddingAll: "12px",
        contents: [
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
    lineConfigured: Boolean(process.env.LINE_CHANNEL_ACCESS_TOKEN),
    emailConfigured: Boolean(process.env.RESEND_API_KEY),
  });
}

export async function POST(req: Request) {
  try {
    const payload = (await req.json()) as NotifyEventPayload;
    if (!payload?.event || (!payload.ticket && !payload.procurement && !payload.inventoryItem)) {
      return NextResponse.json(
        { ok: false, error: "Invalid notification payload" },
        { status: 400 }
      );
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3001";
    const lineToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;
    const defaultLineGroup = process.env.LINE_DEFAULT_GROUP_ID;
    const resendKey = process.env.RESEND_API_KEY;
    const fromEmail =
      process.env.NOTIFY_FROM_EMAIL || "noreply@oas-repair.kku.ac.th";

    const flexMessage = buildLineFlexMessage(payload, appUrl);

    // 1. LINE Messaging API Push
    const targetLineId =
      payload.event === "ticket_created"
        ? payload.ticket?.assignee?.lineUserId || defaultLineGroup
        : defaultLineGroup || payload.ticket?.assignee?.lineUserId;

    let lineResult: Record<string, unknown> = {
      status: "simulated",
      reason: !lineToken
        ? "LINE_CHANNEL_ACCESS_TOKEN not set"
        : "No LINE recipient ID configured",
    };

    if (lineToken && targetLineId) {
      const lineRes = await fetch("https://api.line.me/v2/bot/message/push", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${lineToken}`,
        },
        body: JSON.stringify({
          to: targetLineId,
          messages: [flexMessage],
        }),
      });
      lineResult = {
        status: lineRes.ok ? "sent" : "failed",
        httpStatus: lineRes.status,
      };
    }

    // 2. Email Notification (Resend API)
    const emailRecipient =
      payload.event === "low_stock_alert"
        ? "cprako@kku.ac.th"
        : payload.event === "pr_created"
        ? "praysu@kku.ac.th"
        : payload.event === "ticket_created"
        ? payload.ticket?.assignee?.email || payload.ticket?.requester.email
        : payload.ticket?.requester.email || payload.procurement?.createdBy;

    let emailResult: Record<string, unknown> = {
      status: "simulated",
      to: emailRecipient,
      reason: "RESEND_API_KEY not set",
    };

    if (resendKey && emailRecipient) {
      const refCode =
        payload.ticket?.ticketNo ||
        payload.procurement?.prNo ||
        payload.inventoryItem?.sku ||
        "OAS";
      const subject = `[${refCode}] ${EVENT_TITLES[payload.event]}`;
      const targetUrl = payload.ticket
        ? `${appUrl.replace(/\/$/, "")}/tickets/${payload.ticket.id}`
        : payload.procurement
        ? `${appUrl.replace(/\/$/, "")}/procurements`
        : `${appUrl.replace(/\/$/, "")}/inventory`;

      const html = `
        <div style="font-family:sans-serif;line-height:1.6;color:#1e293b">
          <h2 style="color:#A73B24;margin-bottom:4px">${EVENT_TITLES[payload.event]}</h2>
          <p><strong>รหัสอ้างอิง:</strong> ${refCode}</p>
          ${payload.ticket ? `<p><strong>หัวข้อ:</strong> ${payload.ticket.title}</p><p><strong>สถานที่:</strong> ห้อง ${payload.ticket.location.roomCode} ${payload.ticket.location.name}</p>` : ""}
          ${payload.procurement ? `<p><strong>เรื่อง:</strong> ${payload.procurement.subject}</p><p><strong>วงเงินประมาณการ:</strong> ${payload.procurement.totalAmount.toLocaleString()} บาท</p>` : ""}
          ${payload.inventoryItem ? `<p><strong>รายการพัสดุ:</strong> ${payload.inventoryItem.name} (คงเหลือ ${payload.inventoryItem.qtyOnHand} ${payload.inventoryItem.unit})</p>` : ""}
          ${payload.note ? `<p><strong>หมายเหตุ:</strong> ${payload.note}</p>` : ""}
          <p style="margin-top:16px">
            <a href="${targetUrl}" style="background:#A73B24;color:#fff;padding:10px 16px;text-decoration:none;border-radius:6px">
              เปิดดูในระบบ OAS KKU Repair
            </a>
          </p>
        </div>
      `;

      const mailRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [emailRecipient],
          subject,
          html,
        }),
      });
      emailResult = {
        status: mailRes.ok ? "sent" : "failed",
        to: emailRecipient,
        httpStatus: mailRes.status,
      };
    }

    return NextResponse.json({
      ok: true,
      channels: {
        line: lineResult,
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
