"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Building2,
  QrCode,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { getRoleLabels } from "@/lib/constants";

const QUICK_DEMO_ACCOUNTS = [
  {
    email: "lalada@kku.ac.th",
    tag: "ผู้แจ้งซ่อมทั่วไป",
    desc: "ทดลองแจ้งซ่อมและติดตามสถานะ",
  },
  {
    email: "chalpr@kku.ac.th",
    tag: "ช่าง IT & Admin",
    desc: "รับงานหมวดคอมพิวเตอร์ / IT",
  },
  {
    email: "tiwaga@kku.ac.th",
    tag: "ช่างอาคารสถานที่",
    desc: "รับงานไฟฟ้า แอร์ สุขภัณฑ์ อาคาร",
  },
  {
    email: "praysu@kku.ac.th",
    tag: "ผู้อนุมัติลำดับ 1",
    desc: "รักษาการ ผอ.กองฯ / หัวหน้าพัสดุ",
  },
  {
    email: "cprako@kku.ac.th",
    tag: "พัสดุ & คลัง 015",
    desc: "ผู้อนุมัติลำดับ 2 / คุม Stock อะไหล่",
  },
  {
    email: "karnchanabo@kku.ac.th",
    tag: "การเงิน (ลำดับ 3)",
    desc: "ตรวจสอบงบประมาณและอนุมัติขั้นสุดท้าย",
  },
];

export default function LoginPage() {
  const {
    user,
    allUsers,
    loading,
    authError,
    isDemoMode,
    signInWithGoogle,
    signInAsDemoUser,
  } = useAuth();
  const router = useRouter();
  const [selectedEmail, setSelectedEmail] = useState("lalada@kku.ac.th");
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    if (!loading && user) {
      router.replace("/");
    }
  }, [loading, user, router]);

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <main className="min-h-screen flex flex-col justify-center bg-surface-50 px-4 py-10">
      <div className="max-w-md w-full mx-auto">
        {/* Header */}
        <div className="text-center mb-6">
          <div className="w-14 h-14 rounded-2xl bg-kku-600 text-white flex items-center justify-center mx-auto mb-3 shadow-md">
            <Wrench className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold text-stone-900">
            ระบบแจ้งซ่อมบำรุง OAS KKU
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            สำนักบริการวิชาการ มหาวิทยาลัยขอนแก่น
          </p>
          <p className="text-xs text-stone-500 mt-0.5 inline-flex items-center gap-1">
            <Building2 className="w-3.5 h-3.5" />
            อาคารพิมล กลกิจ ชั้น 5 (บุคลากร 27 ท่าน)
          </p>
        </div>

        {/* Main Card */}
        <div className="bg-white rounded-2xl border border-surface-200 shadow-sm p-6 space-y-5">
          {authError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {/* Google Sign-In Section */}
          <div>
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={signingIn || isDemoMode}
              className={`w-full flex items-center justify-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-colors ${
                isDemoMode
                  ? "bg-stone-100 text-stone-400 cursor-not-allowed border border-stone-200"
                  : "bg-kku-600 text-white hover:bg-kku-700 shadow-sm"
              }`}
            >
              <ShieldCheck className="w-5 h-5" />
              {signingIn
                ? "กำลังเชื่อมต่อ Google…"
                : "เข้าสู่ระบบด้วยอีเมล @kku.ac.th"}
            </button>
            <p className="text-xs text-stone-500 text-center mt-2">
              {isDemoMode
                ? "ยังไม่ได้ตั้งค่า Firebase ใน .env.local — สามารถทดสอบได้ทันทีผ่าน Demo Mode ด้านล่าง"
                : "รองรับเฉพาะบุคลากรสำนักบริการวิชาการที่ได้รับสิทธิ์ในระบบ"}
            </p>
          </div>

          {/* Public QR / Guest Report & Track Shortcuts */}
          <div className="pt-3 border-t border-surface-100 space-y-2">
            <Link
              href="/report"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-kku-300 bg-kku-50/50 hover:bg-kku-50 px-4 py-2.5 text-xs font-semibold text-kku-800 transition-colors"
            >
              <QrCode className="w-4 h-4 text-kku-600" />
              แจ้งซ่อมด่วนโดยไม่ต้องเข้าสู่ระบบ (กรอกชื่อ + อีเมล) →
            </Link>
            <Link
              href="/track"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-surface-200 bg-white hover:bg-surface-50 px-4 py-2 text-xs font-medium text-stone-700 transition-colors"
            >
              ติดตามสถานะใบแจ้งซ่อมด้วยเลขใบงาน / อีเมล →
            </Link>
          </div>

          {/* Demo Mode Panel */}
          {isDemoMode && (
            <div className="pt-4 border-t border-surface-200 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide text-amber-800 bg-amber-100 px-2 py-0.5 rounded">
                  Demo Mode — ทดสอบระบบทันที
                </span>
                <span className="text-[11px] text-stone-500">
                  ข้อมูลจริงจาก seed-users.json
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2">
                {QUICK_DEMO_ACCOUNTS.map((acc) => {
                  const found = allUsers.find((u) => u.email === acc.email);
                  if (!found) return null;
                  return (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => signInAsDemoUser(acc.email)}
                      className="text-left rounded-xl border border-surface-200 hover:border-kku-400 hover:bg-kku-50/40 px-3.5 py-2.5 transition-colors flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="text-sm font-semibold text-stone-900">
                          {found.fullName}
                        </p>
                        <p className="text-xs text-stone-500">{acc.desc}</p>
                      </div>
                      <span className="shrink-0 text-[11px] font-medium px-2 py-0.5 rounded-full bg-surface-100 text-kku-700 border border-surface-200">
                        {acc.tag}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 space-y-2">
                <label
                  htmlFor="all-staff-select"
                  className="block text-xs font-medium text-stone-600"
                >
                  หรือเลือกบุคลากรทั้ง 27 ท่าน:
                </label>
                <div className="flex gap-2">
                  <select
                    id="all-staff-select"
                    value={selectedEmail}
                    onChange={(e) => setSelectedEmail(e.target.value)}
                    className="flex-1 min-w-0 rounded-lg border border-surface-200 bg-white px-3 py-2 text-sm text-stone-800 focus:outline-none focus:ring-2 focus:ring-kku-500"
                  >
                    {allUsers.map((u) => (
                      <option key={u.email} value={u.email}>
                        {u.fullName} ({getRoleLabels(u).join(", ")})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => signInAsDemoUser(selectedEmail)}
                    className="shrink-0 rounded-lg bg-stone-900 text-white px-4 py-2 text-sm font-medium hover:bg-stone-800"
                  >
                    เข้าใช้งาน
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
