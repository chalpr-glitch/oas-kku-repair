"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Cpu,
  Map,
  MessageSquare,
  Package,
  Phone,
  QrCode,
  Save,
  Shield,
  ShoppingCart,
  User,
  Wrench,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import {
  getRoleLabels,
  isAdminUser,
  isApprover1User,
  isFinanceUser,
  isProcurementUser,
  isStockManagerUser,
  isTechnicianUser,
} from "@/lib/constants";
import { updateOwnContactProfile } from "@/lib/repository";

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const [tel, setTel] = useState("");
  const [lineUserId, setLineUserId] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (user) {
      setTel(user.tel || "");
      setLineUserId(user.lineUserId || "");
    }
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setSaved(false);
    try {
      const updated = await updateOwnContactProfile(user, {
        tel,
        lineUserId: lineUserId.trim() || null,
      });
      refreshUser(updated);
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="max-w-xl mx-auto space-y-5">
        <div>
          <h1 className="text-xl font-bold text-stone-900 flex items-center gap-2">
            <User className="w-5 h-5 text-kku-600" />
            โปรไฟล์บุคลากร &amp; ผูกการแจ้งเตือน LINE OA
          </h1>
          <p className="text-xs text-stone-500 mt-0.5">
            สามารถแก้ไขเบอร์โทรภายในและ LINE User ID ของตนเองได้ (ตรงตามสิทธิ์ใน firestore.rules)
          </p>
        </div>

        {user && (
          <div className="bg-white rounded-2xl border border-surface-200 p-6 space-y-5 shadow-sm">
            <div className="space-y-1 pb-4 border-b border-surface-100">
              <p className="text-lg font-bold text-stone-900">
                {user.fullName}
              </p>
              <p className="text-sm text-stone-600">{user.position}</p>
              <p className="text-xs text-stone-500">
                {user.departmentMain} • {user.departmentSub}
              </p>
              <p className="text-xs text-stone-500">
                อีเมล: <strong>{user.email}</strong> • เลขสารบรรณ:{" "}
                <strong>{user.sarabanPrefix}</strong>
              </p>
              <div className="flex flex-wrap gap-1.5 pt-2">
                {getRoleLabels(user).map((r) => (
                  <span
                    key={r}
                    className="inline-flex rounded-full bg-kku-50 border border-kku-200 px-2.5 py-0.5 text-xs font-medium text-kku-700"
                  >
                    {r}
                  </span>
                ))}
              </div>
            </div>

            {saved && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                บันทึกข้อมูลติดต่อและ LINE User ID เรียบร้อยแล้ว
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label
                  htmlFor="profile-tel"
                  className="block text-sm font-semibold text-stone-800 mb-1"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Phone className="w-4 h-4 text-stone-500" />
                    เบอร์โทรศัพท์ภายใน / มือถือ
                  </span>
                </label>
                <input
                  id="profile-tel"
                  type="tel"
                  required
                  value={tel}
                  onChange={(e) => setTel(e.target.value)}
                  className="w-full rounded-xl border border-surface-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-kku-500"
                />
              </div>

              <div>
                <label
                  htmlFor="profile-line"
                  className="block text-sm font-semibold text-stone-800 mb-1"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <MessageSquare className="w-4 h-4 text-emerald-600" />
                    LINE User ID (สำหรับรับ Flex Message รายบุคคล)
                  </span>
                </label>
                <span className="block text-xs text-stone-500 mb-1.5">
                  เริ่มต้นด้วยตัว U (เช่น U1234567890abcdef...) ได้จากการแอด LINE OA ของระบบแล้วพิมพ์คำสั่งเช็ก ID
                </span>
                <input
                  id="profile-line"
                  type="text"
                  value={lineUserId}
                  onChange={(e) => setLineUserId(e.target.value)}
                  placeholder="Uxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  className="w-full rounded-xl border border-surface-200 px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-kku-500"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-full bg-[#222428] text-white px-6 py-2.5 text-sm font-semibold hover:bg-[#1E1F24] disabled:opacity-60 transition-colors"
              >
                <Save className="w-4 h-4" />
                {saving ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
              </button>
            </form>
          </div>
        )}

        {/* Role-based Secondary Features & Back-office Menu */}
        {user && (
          <div className="bg-white rounded-3xl border border-stone-200/80 p-5 space-y-3 shadow-xs">
            <h2 className="text-sm font-bold text-[#1E1F24]">
              {isTechnicianUser(user) ||
              isStockManagerUser(user) ||
              isAdminUser(user) ||
              isApprover1User(user) ||
              isProcurementUser(user) ||
              isFinanceUser(user)
                ? "เมนูจัดการงานซ่อม & ระบบหลังบ้าน"
                : "เครื่องมือเพิ่มเติม"}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Link
                href="/floor-plan"
                className="flex items-center justify-between rounded-2xl bg-[#EDF4FF] border border-[#DBEAFE] px-4 py-3 text-xs font-semibold text-[#1E3A8A] hover:opacity-90 transition-opacity"
              >
                <span className="inline-flex items-center gap-2">
                  <Map className="w-4 h-4" />
                  ผังอาคาร 3D ชั้น 5
                </span>
                <ChevronRight className="w-4 h-4" />
              </Link>

              {isTechnicianUser(user) && (
                <Link
                  href="/tech"
                  className="flex items-center justify-between rounded-2xl bg-[#222428] text-white px-4 py-3 text-xs font-semibold hover:bg-[#1E1F24] transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <Wrench className="w-4 h-4" />
                    คิวงานช่าง
                  </span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              )}

              {(isTechnicianUser(user) ||
                isStockManagerUser(user) ||
                isAdminUser(user) ||
                isApprover1User(user) ||
                isProcurementUser(user) ||
                isFinanceUser(user)) && (
                <Link
                  href="/dashboard"
                  className="flex items-center justify-between rounded-2xl bg-[#FDF7DF] border border-[#FEF08A] px-4 py-3 text-xs font-semibold text-[#854D0E] hover:opacity-90 transition-opacity"
                >
                  <span className="inline-flex items-center gap-2">
                    <BarChart3 className="w-4 h-4" />
                    Executive Dashboard
                  </span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              )}

              {(isTechnicianUser(user) ||
                isStockManagerUser(user) ||
                isAdminUser(user)) && (
                <>
                  <Link
                    href="/inventory"
                    className="flex items-center justify-between rounded-2xl bg-[#FCEEF2] border border-[#FCE7F3] px-4 py-3 text-xs font-semibold text-[#9D174D] hover:opacity-90 transition-opacity"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Package className="w-4 h-4" />
                      คลัง Stock ห้อง 015
                    </span>
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href="/assets"
                    className="flex items-center justify-between rounded-2xl bg-[#F3F4F6] border border-[#E5E7EB] px-4 py-3 text-xs font-semibold text-[#222428] hover:opacity-90 transition-opacity"
                  >
                    <span className="inline-flex items-center gap-2">
                      <Cpu className="w-4 h-4" />
                      ทะเบียนครุภัณฑ์
                    </span>
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                </>
              )}

              {(isTechnicianUser(user) ||
                isAdminUser(user) ||
                isApprover1User(user) ||
                isProcurementUser(user) ||
                isFinanceUser(user)) && (
                <Link
                  href="/procurements"
                  className="flex items-center justify-between rounded-2xl bg-[#EDF4FF] border border-[#DBEAFE] px-4 py-3 text-xs font-semibold text-[#1E3A8A] hover:opacity-90 transition-opacity"
                >
                  <span className="inline-flex items-center gap-2">
                    <ShoppingCart className="w-4 h-4" />
                    จัดซื้อ / อนุมัติ 3 ระดับ
                  </span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              )}

              {(isTechnicianUser(user) || isAdminUser(user)) && (
                <>
                  <Link
                    href="/pm"
                    className="flex items-center justify-between rounded-2xl bg-[#FDF7DF] border border-[#FEF08A] px-4 py-3 text-xs font-semibold text-[#854D0E] hover:opacity-90 transition-opacity"
                  >
                    <span className="inline-flex items-center gap-2">
                      <CalendarClock className="w-4 h-4" />
                      แผนบำรุงรักษา (PM)
                    </span>
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href="/qr-codes"
                    className="flex items-center justify-between rounded-2xl bg-[#F3F4F6] border border-[#E5E7EB] px-4 py-3 text-xs font-semibold text-[#222428] hover:opacity-90 transition-opacity"
                  >
                    <span className="inline-flex items-center gap-2">
                      <QrCode className="w-4 h-4" />
                      พิมพ์ป้าย QR หน้าห้อง
                    </span>
                    <ChevronRight className="w-4 h-4" />
                  </Link>
                </>
              )}

              {isAdminUser(user) && (
                <Link
                  href="/admin"
                  className="flex items-center justify-between rounded-2xl bg-[#FCEEF2] border border-[#FCE7F3] px-4 py-3 text-xs font-semibold text-[#9D174D] hover:opacity-90 transition-opacity"
                >
                  <span className="inline-flex items-center gap-2">
                    <Shield className="w-4 h-4" />
                    จัดการระบบ (Admin)
                  </span>
                  <ChevronRight className="w-4 h-4" />
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
