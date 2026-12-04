"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BellRing,
  Building2,
  CheckCircle2,
  Copy,
  Plus,
  Save,
  Search,
  Shield,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import { isAdminUser, ZONE_LABELS } from "@/lib/constants";
import { fetchLocations, fetchUsers } from "@/lib/repository";
import { fetchAssets } from "@/lib/assets-repository";
import {
  adminCreateUser,
  adminUpdateLocation,
  adminUpdateUser,
} from "@/lib/admin-repository";
import type { AssetItem, OasLocation, OasUser, UserRole } from "@/types/repair";

const ALL_ROLES: Array<{ id: UserRole; label: string }> = [
  { id: "user", label: "ผู้แจ้งซ่อม" },
  { id: "tech_it", label: "ช่าง IT" },
  { id: "tech_building", label: "ช่างอาคาร" },
  { id: "approver_1", label: "อนุมัติขั้น 1" },
  { id: "procurement", label: "พัสดุ" },
  { id: "stock_manager", label: "คุมคลัง 015" },
  { id: "finance", label: "การเงิน" },
  { id: "admin", label: "Admin" },
];

export default function AdminPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<"users" | "locations" | "integrations">(
    "users"
  );
  const [users, setUsers] = useState<OasUser[]>([]);
  const [locations, setLocations] = useState<OasLocation[]>([]);
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Add user form
  const [showAddUser, setShowAddUser] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newPos, setNewPos] = useState("นักวิชาการศึกษา");
  const [newDept, setNewDept] = useState("กองบริหารงานสำนัก");
  const [newTel, setNewTel] = useState("50400");

  // Room inline edits
  const [roomNameEdits, setRoomNameEdits] = useState<Record<string, string>>(
    {}
  );

  // Integration health
  const [health, setHealth] = useState<{
    lineConfigured: boolean;
    lineGroupConfigured: boolean;
    webhookConfigured: boolean;
    gmailConfigured: boolean;
    resendConfigured: boolean;
    emailConfigured: boolean;
    hubKeyConfigured: boolean;
  } | null>(null);
  const [testEmail, setTestEmail] = useState("chalpr@kku.ac.th");
  const [testSending, setTestSending] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);

  const isAdmin = isAdminUser(user);

  const loadAll = () => {
    setLoading(true);
    Promise.all([
      fetchUsers(),
      fetchLocations(),
      fetchAssets(),
      fetch("/api/notify-hub").then((r) => r.json()).catch(() => null),
    ])
      .then(([uList, lList, aList, hubInfo]) => {
        setUsers(uList);
        setLocations(lList);
        setAssets(aList);
        setRoomNameEdits(
          Object.fromEntries(lList.map((l) => [l.id, l.name]))
        );
        setHealth({
          lineConfigured: Boolean(hubInfo?.lineConfigured),
          lineGroupConfigured: Boolean(hubInfo?.lineGroupConfigured),
          webhookConfigured: Boolean(hubInfo?.webhookConfigured),
          gmailConfigured: Boolean(hubInfo?.gmailConfigured),
          resendConfigured: Boolean(hubInfo?.resendConfigured),
          emailConfigured: Boolean(hubInfo?.emailConfigured),
          hubKeyConfigured: Boolean(hubInfo?.hubKeyConfigured),
        });
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAll();
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.departmentMain.toLowerCase().includes(q)
    );
  }, [users, search]);

  const handleToggleRole = async (target: OasUser, role: UserRole) => {
    const has = target.roles.includes(role);
    const nextRoles: UserRole[] = has
      ? target.roles.filter((r) => r !== role)
      : [...target.roles, role];
    if (nextRoles.length === 0) nextRoles.push("user");

    setSavingId(target.email);
    try {
      const updated = await adminUpdateUser(target, { roles: nextRoles });
      setUsers((prev) =>
        prev.map((u) => (u.email === updated.email ? updated : u))
      );
      showToast(`อัปเดตสิทธิ์ของ ${target.fullName} แล้ว`);
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleActive = async (target: OasUser) => {
    setSavingId(target.email);
    try {
      const updated = await adminUpdateUser(target, {
        isActive: !target.isActive,
      });
      setUsers((prev) =>
        prev.map((u) => (u.email === updated.email ? updated : u))
      );
      showToast(
        `${updated.isActive ? "เปิดใช้งาน" : "ปิดสิทธิ์"} ${target.fullName} แล้ว`
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim().endsWith("@kku.ac.th")) {
      alert("กรุณาระบุอีเมล @kku.ac.th เท่านั้น");
      return;
    }
    setSavingId("new-user");
    try {
      const created = await adminCreateUser({
        email: newEmail,
        fullName: newName,
        position: newPos,
        departmentMain: newDept,
        tel: newTel,
        roles: ["user"],
      });
      setUsers((prev) => [created, ...prev]);
      setNewEmail("");
      setNewName("");
      setShowAddUser(false);
      showToast(`เพิ่มบุคลากร ${created.fullName} สำเร็จ`);
    } finally {
      setSavingId(null);
    }
  };

  const handleSaveLocation = async (loc: OasLocation) => {
    const nextName = (roomNameEdits[loc.id] || loc.name).trim();
    if (!nextName) return;
    setSavingId(loc.id);
    try {
      const updated = await adminUpdateLocation(loc, { name: nextName });
      setLocations((prev) =>
        prev.map((l) => (l.id === updated.id ? updated : l))
      );
      showToast(`บันทึกชื่อห้อง ${loc.roomCode} เรียบร้อย`);
    } finally {
      setSavingId(null);
    }
  };

  const handleTogglePriority = async (loc: OasLocation) => {
    const nextPriority = loc.defaultPriority === "high" ? "normal" : "high";
    setSavingId(loc.id);
    try {
      const updated = await adminUpdateLocation(loc, {
        defaultPriority: nextPriority,
      });
      setLocations((prev) =>
        prev.map((l) => (l.id === updated.id ? updated : l))
      );
      showToast(`ปรับระดับความสำคัญห้อง ${loc.roomCode} เป็น ${nextPriority}`);
    } finally {
      setSavingId(null);
    }
  };

  const webhookUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/line-webhook`
      : "https://oas-kku-repair.vercel.app/api/line-webhook";

  const hubApiUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/api/notify-hub`
      : "https://oas-kku-repair.vercel.app/api/notify-hub";

  const handleTestSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testEmail.trim()) return;
    setTestSending(true);
    setTestResult(null);
    try {
      const res = await fetch("/api/notify-hub", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-oas-internal-test": "1",
        },
        body: JSON.stringify({
          source: "portal",
          title: "ทดสอบระบบแจ้งเตือนกลาง OAS KKU Notification Hub",
          subtitle: "ข้อความทดสอบจากหน้า Admin Console",
          recipientEmails: [testEmail.trim().toLowerCase()],
          sendToDefaultLineGroup: true,
          fields: [
            { label: "ผู้ทดสอบ", value: user?.fullName || "Admin" },
            { label: "สถานะ", value: "เชื่อมต่อ Notification Hub สำเร็จ" },
          ],
          actionUrl:
            typeof window !== "undefined"
              ? window.location.origin
              : "https://oas-kku-repair.vercel.app",
          actionLabel: "เปิดระบบ OAS KKU",
        }),
      });
      const data = await res.json();
      setTestResult(JSON.stringify(data.channels ?? data, null, 2));
    } catch {
      setTestResult("เกิดข้อผิดพลาดในการทดสอบส่งแจ้งเตือน");
    } finally {
      setTestSending(false);
    }
  };

  if (!isAdmin) {
    return (
      <AppShell>
        <div className="max-w-lg mx-auto bg-white rounded-2xl border border-surface-200 p-8 text-center space-y-3">
          <AlertCircle className="w-10 h-10 text-amber-500 mx-auto" />
          <h1 className="text-lg font-bold text-stone-900">
            เฉพาะผู้ดูแลระบบ (Admin) เท่านั้น
          </h1>
          <p className="text-sm text-stone-600">
            หน้าจัดการบุคลากรและห้องสงวนสิทธิ์เฉพาะผู้ดูแลระบบ (`chalpr@kku.ac.th`)
          </p>
          <Link
            href="/"
            className="inline-flex rounded-full bg-kku-600 text-white px-5 py-2 text-sm font-semibold"
          >
            กลับหน้าหลัก
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-stone-900 flex items-center gap-2">
              <Shield className="w-6 h-6 text-kku-600" />
              จัดการระบบ (Admin Console)
            </h1>
            <p className="text-sm text-stone-600 mt-0.5">
              จัดการรายชื่อบุคลากร สิทธิ์การใช้งาน ชื่อห้องชั้น 5 และสถานะการเชื่อมต่อ LINE OA / Email
            </p>
          </div>
          {tab === "users" && (
            <button
              type="button"
              onClick={() => setShowAddUser((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full bg-kku-600 text-white px-4 py-2 text-xs font-semibold hover:bg-kku-700 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              เพิ่มบุคลากรใหม่
            </button>
          )}
        </div>

        {toast && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {toast}
          </div>
        )}

        {/* Tabs */}
        <div className="flex items-center gap-1 bg-white p-1 rounded-full border border-surface-200 overflow-x-auto self-start">
          <button
            type="button"
            onClick={() => setTab("users")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap ${
              tab === "users"
                ? "bg-kku-600 text-white"
                : "text-stone-600 hover:bg-surface-100"
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            บุคลากร ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("locations")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap ${
              tab === "locations"
                ? "bg-kku-600 text-white"
                : "text-stone-600 hover:bg-surface-100"
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            ห้อง / สถานที่ ({locations.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("integrations")}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap ${
              tab === "integrations"
                ? "bg-kku-600 text-white"
                : "text-stone-600 hover:bg-surface-100"
            }`}
          >
            <BellRing className="w-3.5 h-3.5" />
            LINE OA &amp; Email
          </button>
        </div>

        {/* Add User Form */}
        {tab === "users" && showAddUser && (
          <form
            onSubmit={handleAddUser}
            className="bg-white rounded-2xl border border-kku-200 p-5 space-y-3 shadow-sm"
          >
            <h2 className="text-sm font-bold text-stone-900">
              เพิ่มบุคลากรใหม่ (@kku.ac.th)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="อีเมล @kku.ac.th *"
                className="rounded-xl border border-surface-200 px-3 py-2 text-xs"
              />
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="ชื่อ-นามสกุล *"
                className="rounded-xl border border-surface-200 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={newPos}
                onChange={(e) => setNewPos(e.target.value)}
                placeholder="ตำแหน่ง"
                className="rounded-xl border border-surface-200 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={newDept}
                onChange={(e) => setNewDept(e.target.value)}
                placeholder="สังกัด/ศูนย์"
                className="rounded-xl border border-surface-200 px-3 py-2 text-xs sm:col-span-2"
              />
              <input
                type="tel"
                value={newTel}
                onChange={(e) => setNewTel(e.target.value)}
                placeholder="เบอร์โทรภายใน"
                className="rounded-xl border border-surface-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddUser(false)}
                className="rounded-full border border-surface-200 px-4 py-1.5 text-xs font-medium text-stone-600"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={savingId === "new-user"}
                className="rounded-full bg-kku-600 text-white px-4 py-1.5 text-xs font-semibold"
              >
                บันทึกบุคลากรใหม่
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="bg-white rounded-2xl border border-surface-200 p-10 text-center text-sm text-stone-500">
            กำลังโหลดข้อมูลระบบ...
          </div>
        ) : tab === "users" ? (
          <div className="space-y-3">
            <div className="relative max-w-sm">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อ, อีเมล, สังกัด..."
                className="w-full rounded-full border border-surface-200 bg-white pl-10 pr-4 py-2 text-xs"
              />
            </div>

            <div className="space-y-2.5">
              {filteredUsers.map((u) => (
                <div
                  key={u.email}
                  className="bg-white rounded-2xl border border-surface-200 p-4 space-y-3 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-stone-900">
                        {u.fullName}{" "}
                        <span className="font-mono text-xs font-normal text-stone-500">
                          ({u.email})
                        </span>
                      </p>
                      <p className="text-xs text-stone-500">
                        {u.position} • {u.departmentMain} • โทร. {u.tel}
                        {u.lineUserId ? " • ผูก LINE แล้ว ✓" : ""}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={savingId === u.email}
                      onClick={() => handleToggleActive(u)}
                      className={`rounded-full px-3 py-1 text-xs font-semibold border ${
                        u.isActive
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : "bg-rose-50 text-rose-700 border-rose-200"
                      }`}
                    >
                      {u.isActive ? "Active" : "ปิดการใช้งาน"}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-surface-100">
                    {ALL_ROLES.map((r) => {
                      const active = u.roles.includes(r.id);
                      return (
                        <button
                          key={r.id}
                          type="button"
                          disabled={savingId === u.email}
                          onClick={() => handleToggleRole(u, r.id)}
                          className={`rounded-full px-2.5 py-1 text-[11px] font-semibold border transition-colors ${
                            active
                              ? "bg-kku-600 text-white border-kku-600"
                              : "bg-surface-50 text-stone-600 border-surface-200 hover:bg-surface-100"
                          }`}
                        >
                          {r.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : tab === "locations" ? (
          <div className="bg-white rounded-2xl border border-surface-200 divide-y divide-surface-100 shadow-sm">
            {locations.map((loc) => (
              <div
                key={loc.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between"
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <span className="font-mono text-xs font-bold text-kku-700 bg-kku-50 border border-kku-200 px-2.5 py-1 rounded-lg shrink-0">
                    {loc.roomCode}
                  </span>
                  <div className="flex-1 min-w-0">
                    <input
                      type="text"
                      value={roomNameEdits[loc.id] ?? loc.name}
                      onChange={(e) =>
                        setRoomNameEdits((prev) => ({
                          ...prev,
                          [loc.id]: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-surface-200 px-3 py-1.5 text-xs font-medium text-stone-900"
                    />
                    <p className="text-[11px] text-stone-400 mt-0.5">
                      โซน: {ZONE_LABELS[loc.zone]} •{" "}
                      <span className="text-kku-700 font-semibold">
                        ครุภัณฑ์ผูกอยู่{" "}
                        {assets.filter((a) => a.locationId === loc.id).length}{" "}
                        เครื่อง
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={savingId === loc.id}
                    onClick={() => handleTogglePriority(loc)}
                    className={`rounded-full px-3 py-1.5 text-xs font-semibold border ${
                      loc.defaultPriority === "high"
                        ? "bg-orange-50 text-orange-800 border-orange-200"
                        : "bg-surface-50 text-stone-600 border-surface-200"
                    }`}
                  >
                    {loc.defaultPriority === "high" ? "★ High" : "Normal"}
                  </button>
                  <button
                    type="button"
                    disabled={savingId === loc.id}
                    onClick={() => handleSaveLocation(loc)}
                    className="inline-flex items-center gap-1 rounded-full bg-kku-600 text-white px-3.5 py-1.5 text-xs font-semibold hover:bg-kku-700"
                  >
                    <Save className="w-3.5 h-3.5" />
                    บันทึก
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-surface-200 p-5 space-y-5 shadow-sm">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-surface-200 p-4">
                <p className="text-xs text-stone-500">LINE Messaging API</p>
                <p
                  className={`text-xs font-bold mt-1 ${
                    health?.lineConfigured
                      ? "text-emerald-700"
                      : "text-amber-700"
                  }`}
                >
                  {health?.lineConfigured
                    ? "เชื่อมต่อแล้ว ✓"
                    : "รอ LINE_CHANNEL_ACCESS_TOKEN"}
                </p>
              </div>
              <div className="rounded-xl border border-surface-200 p-4">
                <p className="text-xs text-stone-500">LINE Auto-Link Webhook</p>
                <p
                  className={`text-xs font-bold mt-1 ${
                    health?.webhookConfigured
                      ? "text-emerald-700"
                      : "text-amber-700"
                  }`}
                >
                  {health?.webhookConfigured
                    ? "พร้อมผูก LINE อัตโนมัติ ✓"
                    : "รอ LINE_CHANNEL_SECRET"}
                </p>
              </div>
              <div className="rounded-xl border border-surface-200 p-4">
                <p className="text-xs text-stone-500">
                  Email (Gmail SMTP / Resend)
                </p>
                <p
                  className={`text-xs font-bold mt-1 ${
                    health?.emailConfigured
                      ? "text-emerald-700"
                      : "text-amber-700"
                  }`}
                >
                  {health?.gmailConfigured
                    ? "Gmail SMTP พร้อมใช้ ✓"
                    : health?.resendConfigured
                    ? "Resend API พร้อมใช้ ✓"
                    : "รอ GMAIL_USER / RESEND_API_KEY"}
                </p>
              </div>
              <div className="rounded-xl border border-surface-200 p-4">
                <p className="text-xs text-stone-500">Hub API Key (ระบบอื่น)</p>
                <p
                  className={`text-xs font-bold mt-1 ${
                    health?.hubKeyConfigured
                      ? "text-emerald-700"
                      : "text-stone-600"
                  }`}
                >
                  {health?.hubKeyConfigured
                    ? "ตั้งค่ายืนยันสิทธิ์แล้ว ✓"
                    : "ยังไม่ได้ตั้ง OAS_NOTIFY_HUB_KEY"}
                </p>
              </div>
            </div>

            {/* Test Send Form */}
            <form
              onSubmit={handleTestSend}
              className="rounded-xl border border-surface-200 bg-surface-50 p-4 space-y-3"
            >
              <p className="text-xs font-bold text-stone-900">
                ทดสอบยิงแจ้งเตือนจริง (LINE Flex Message + Email)
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="email"
                  required
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="อีเมลผู้รับทดสอบ เช่น chalpr@kku.ac.th"
                  className="flex-1 rounded-xl border border-surface-200 bg-white px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={testSending}
                  className="rounded-full bg-kku-600 text-white px-5 py-2 text-xs font-semibold hover:bg-kku-700 disabled:opacity-60"
                >
                  {testSending ? "กำลังส่ง..." : "ส่งทดสอบทันที"}
                </button>
              </div>
              {testResult && (
                <pre className="rounded-xl bg-stone-900 text-emerald-300 p-3 text-[11px] overflow-x-auto">
                  {testResult}
                </pre>
              )}
            </form>

            {/* LINE Webhook URL */}
            <div className="rounded-xl bg-kku-50 border border-kku-200 p-4 space-y-2">
              <p className="text-xs font-bold text-kku-900">
                1. LINE Webhook URL (วางใน LINE Developers Console → Messaging API):
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded-lg bg-white border border-kku-200 px-3 py-2 text-xs font-mono text-stone-800 truncate">
                  {webhookUrl}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(webhookUrl);
                    showToast("คัดลอก LINE Webhook URL แล้ว");
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-kku-600 text-white px-3 py-2 text-xs font-semibold hover:bg-kku-700"
                >
                  <Copy className="w-3.5 h-3.5" />
                  คัดลอก
                </button>
              </div>
              <p className="text-[11px] text-kku-800">
                บุคลากรแอด LINE OA แล้วพิมพ์อีเมล <code>@kku.ac.th</code> เพื่อผูกบัญชีอัตโนมัติ หรือพิมพ์ <code>id</code> ในกลุ่ม LINE เพื่อดึง Group ID
              </p>
            </div>

            {/* Central Notification Hub API for other OAS systems */}
            <div className="rounded-xl bg-surface-50 border border-surface-200 p-4 space-y-2">
              <p className="text-xs font-bold text-stone-900">
                2. Central Notification Hub Endpoint (สำหรับระบบขออนุมัติอบรม / ยืม-คืนอุปกรณ์ เรียกใช้ร่วมกัน):
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 rounded-lg bg-white border border-surface-200 px-3 py-2 text-xs font-mono text-stone-800 truncate">
                  POST {hubApiUrl}
                </code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(hubApiUrl);
                    showToast("คัดลอก Hub API URL แล้ว");
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-stone-900 text-white px-3 py-2 text-xs font-semibold hover:bg-stone-800"
                >
                  <Copy className="w-3.5 h-3.5" />
                  คัดลอก
                </button>
              </div>
              <pre className="rounded-xl bg-stone-900 text-stone-100 p-3 text-[11px] overflow-x-auto">
{`fetch("${hubApiUrl}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-oas-hub-key": process.env.OAS_NOTIFY_HUB_KEY
  },
  body: JSON.stringify({
    source: "training", // หรือ "borrow" | "repair"
    title: "คำขออนุมัติฝึกอบรมใหม่",
    recipientEmails: ["praysu@kku.ac.th"],
    actionUrl: "https://oaskkuapprove.vercel.app"
  })
})`}
              </pre>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
