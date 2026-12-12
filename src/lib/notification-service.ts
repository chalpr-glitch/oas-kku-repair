import fs from "node:fs";
import path from "node:path";
import admin from "firebase-admin";
import nodemailer from "nodemailer";

export interface FlexField {
  label: string;
  value: string;
}

export interface UnifiedNotifyInput {
  source: "repair" | "training" | "borrow" | "portal";
  title: string;
  subtitle?: string;
  accentColor?: string;
  recipientEmails?: string[];
  recipientLineIds?: string[];
  sendToDefaultLineGroup?: boolean;
  fields?: FlexField[];
  note?: string;
  actionLabel?: string;
  actionUrl?: string;
}

export function getFirebaseAdminDb(): admin.firestore.Firestore | null {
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
      process.env.GOOGLE_APPLICATION_CREDENTIALS ||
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

export async function lookupUserLineIdByEmail(
  email: string
): Promise<string | null> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  const db = getFirebaseAdminDb();
  if (!db) return null;
  try {
    const snap = await db.collection("users").doc(normalized).get();
    if (!snap.exists) return null;
    const id = snap.data()?.lineUserId;
    return typeof id === "string" && id.trim() ? id.trim() : null;
  } catch {
    return null;
  }
}

export const SOURCE_LABELS: Record<UnifiedNotifyInput["source"], string> = {
  repair: "OAS KKU REPAIR • แจ้งซ่อมบำรุง",
  training: "OAS KKU TRAINING • ขออนุมัติฝึกอบรม",
  borrow: "OAS KKU BORROW • ยืม-คืนอุปกรณ์",
  portal: "OAS KKU NOTIFICATION HUB",
};

export const SOURCE_SENDER_NAMES: Record<UnifiedNotifyInput["source"], string> = {
  repair: "ระบบแจ้งซ่อมบำรุง สำนักบริการวิชาการ มข.",
  training: "ระบบขออนุมัติฝึกอบรม สำนักบริการวิชาการ มข.",
  borrow: "ระบบยืม-คืนอุปกรณ์ สำนักบริการวิชาการ มข.",
  portal: "ระบบแจ้งเตือนกลาง สำนักบริการวิชาการ มข.",
};

export const SOURCE_SUBJECT_PREFIXES: Record<UnifiedNotifyInput["source"], string> = {
  repair: "ระบบแจ้งซ่อม มข.",
  training: "ระบบฝึกอบรม มข.",
  borrow: "ระบบยืม-คืนอุปกรณ์ มข.",
  portal: "ระบบแจ้งเตือนกลาง สำนักบริการวิชาการ มข.",
};

function extractEmailAddress(raw?: string): string {
  const trimmed = raw?.trim() || "";
  if (!trimmed) return "";
  const angleMatch = trimmed.match(/<([^<>]+)>/);
  return (angleMatch ? angleMatch[1] : trimmed).trim();
}

export function resolveEmailFrom(params: {
  rawFrom?: string;
  fallbackEmail?: string;
  displayName?: string;
}): string {
  const email =
    extractEmailAddress(params.rawFrom) ||
    extractEmailAddress(params.fallbackEmail);
  const name = params.displayName?.trim();
  if (email && name) {
    const safeName = name.replace(/"/g, "");
    return `"${safeName}" <${email}>`;
  }
  if (params.rawFrom?.trim()) return params.rawFrom.trim();
  return email ? `"ระบบแจ้งเตือนกลาง สำนักบริการวิชาการ มข." <${email}>` : "";
}

export function buildUnifiedLineFlex(input: UnifiedNotifyInput) {
  const accentColor = input.accentColor || "#246B45";
  const badgeText = SOURCE_LABELS[input.source] || SOURCE_LABELS.portal;
  const actionUrl =
    input.actionUrl ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "https://oas-kku-repair.vercel.app";

  const detailContents = (input.fields ?? []).map((f) => ({
    type: "text",
    text: `${f.label}: ${f.value}`,
    size: "sm",
    wrap: true,
    color: "#334155",
  }));

  return {
    type: "flex",
    altText: `[${badgeText}] ${input.title}${
      input.subtitle ? ` — ${input.subtitle}` : ""
    }`,
    contents: {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: accentColor,
        paddingAll: "14px",
        contents: [
          {
            type: "text",
            text: badgeText,
            color: "#E4F0E8",
            size: "xs",
            weight: "bold",
          },
          {
            type: "text",
            text: input.title,
            color: "#FFFFFF",
            size: "md",
            weight: "bold",
            margin: "xs",
            wrap: true,
          },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        paddingAll: "16px",
        contents: [
          ...(input.subtitle
            ? [
                {
                  type: "text",
                  text: input.subtitle,
                  weight: "bold",
                  size: "sm",
                  color: accentColor,
                  wrap: true,
                },
              ]
            : []),
          ...(detailContents.length > 0
            ? [
                { type: "separator", margin: "md" },
                {
                  type: "box",
                  layout: "vertical",
                  margin: "md",
                  spacing: "xs",
                  contents: detailContents,
                },
              ]
            : []),
          ...(input.note
            ? [
                {
                  type: "text",
                  text: `หมายเหตุ: ${input.note}`,
                  size: "xs",
                  wrap: true,
                  color: "#64748B",
                  margin: "md",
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
            color: accentColor,
            action: {
              type: "uri",
              label: input.actionLabel || "เปิดดูในระบบ",
              uri: actionUrl,
            },
          },
        ],
      },
    },
  };
}

export async function pushLineFlex(
  targetId: string,
  flexMessage: Record<string, unknown>
): Promise<{ status: "sent" | "failed" | "simulated"; httpStatus?: number; reason?: string }> {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  if (!token) {
    return { status: "simulated", reason: "LINE_CHANNEL_ACCESS_TOKEN not set" };
  }
  if (!targetId) {
    return { status: "simulated", reason: "No LINE target ID" };
  }

  const res = await fetch("https://api.line.me/v2/bot/message/push", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      to: targetId,
      messages: [flexMessage],
    }),
  });
  return {
    status: res.ok ? "sent" : "failed",
    httpStatus: res.status,
  };
}

export async function sendEmailMessage(params: {
  to: string[];
  subject: string;
  html: string;
  source?: UnifiedNotifyInput["source"];
  fromName?: string;
}): Promise<{
  provider: "gmail_smtp" | "resend" | "simulated";
  status: "sent" | "failed" | "simulated";
  to: string[];
  reason?: string;
}> {
  const recipients = Array.from(
    new Set(params.to.map((e) => e.trim().toLowerCase()).filter(Boolean))
  );
  if (recipients.length === 0) {
    return {
      provider: "simulated",
      status: "simulated",
      to: [],
      reason: "No email recipients",
    };
  }

  const displayName =
    params.fromName?.trim() ||
    (params.source ? SOURCE_SENDER_NAMES[params.source] : undefined);

  // 1. SMTP (รองรับทั้ง SMTP_HOST/SMTP_USER/SMTP_PASS และ GMAIL_USER/GMAIL_APP_PASSWORD)
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpPort = Number(process.env.SMTP_PORT || "587");
  const smtpUser = (process.env.SMTP_USER || process.env.GMAIL_USER)?.trim();
  const smtpPass = (
    process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD
  )?.trim();
  const smtpFrom = resolveEmailFrom({
    rawFrom: process.env.SMTP_FROM,
    fallbackEmail: smtpUser,
    displayName,
  });

  if (smtpUser && smtpPass) {
    try {
      const transporter = smtpHost
        ? nodemailer.createTransport({
            host: smtpHost,
            port: smtpPort,
            secure: smtpPort === 465,
            auth: { user: smtpUser, pass: smtpPass },
          })
        : nodemailer.createTransport({
            service: "gmail",
            auth: { user: smtpUser, pass: smtpPass },
          });
      await transporter.sendMail({
        from: smtpFrom,
        to: recipients.join(", "),
        subject: params.subject,
        html: params.html,
      });
      return { provider: "gmail_smtp", status: "sent", to: recipients };
    } catch (err) {
      console.error("SMTP send error:", err);
      return {
        provider: "gmail_smtp",
        status: "failed",
        to: recipients,
        reason: err instanceof Error ? err.message : "SMTP error",
      };
    }
  }

  // 2. Resend API
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = resolveEmailFrom({
    rawFrom: process.env.RESEND_FROM_EMAIL || process.env.NOTIFY_FROM_EMAIL,
    fallbackEmail: "noreply@oas-repair.kku.ac.th",
    displayName,
  });
  if (resendKey) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${resendKey}`,
      },
      body: JSON.stringify({
        from: fromEmail,
        to: recipients,
        subject: params.subject,
        html: params.html,
      }),
    });
    return {
      provider: "resend",
      status: res.ok ? "sent" : "failed",
      to: recipients,
      reason: res.ok ? undefined : `HTTP ${res.status}`,
    };
  }

  return {
    provider: "simulated",
    status: "simulated",
    to: recipients,
    reason: "GMAIL_USER/GMAIL_APP_PASSWORD and RESEND_API_KEY not set",
  };
}

export function getNotificationHubHealth() {
  const smtpReady = Boolean(
    (process.env.SMTP_USER && process.env.SMTP_PASS) ||
      (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD)
  );
  return {
    lineConfigured: Boolean(process.env.LINE_CHANNEL_ACCESS_TOKEN),
    lineGroupConfigured: Boolean(process.env.LINE_DEFAULT_GROUP_ID),
    webhookConfigured: Boolean(
      process.env.LINE_CHANNEL_ACCESS_TOKEN && process.env.LINE_CHANNEL_SECRET
    ),
    gmailConfigured: smtpReady,
    resendConfigured: Boolean(process.env.RESEND_API_KEY),
    emailConfigured: Boolean(smtpReady || process.env.RESEND_API_KEY),
    hubKeyConfigured: Boolean(process.env.OAS_NOTIFY_HUB_KEY),
  };
}
