"use client";

import React, { useEffect, useState } from "react";
import { CheckCircle2, MessageSquare, Phone, Save, User } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { getRoleLabels } from "@/lib/constants";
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
                className="inline-flex items-center gap-2 rounded-xl bg-kku-600 text-white px-5 py-2.5 text-sm font-semibold hover:bg-kku-700 disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                {saving ? "กำลังบันทึก..." : "บันทึกข้อมูล"}
              </button>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}
