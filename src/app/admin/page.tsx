"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  BellRing,
  Building2,
  Copy,
  Plus,
  Save,
  Search,
  Shield,
  Trash2,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  AlertDialog,
  Drawer,
  EmptyStateCard,
  FloatingToast,
} from "@/components/AstryxPrimitives";
import { useAuth } from "@/context/AuthContext";
import { isAdminUser, ZONE_LABELS } from "@/lib/constants";
import { fetchLocations, fetchUsers } from "@/lib/repository";
import { fetchAssets } from "@/lib/assets-repository";
import {
  adminCreateLocation,
  adminCreateUser,
  adminDeleteLocation,
  adminUpdateLocation,
  adminUpdateUser,
} from "@/lib/admin-repository";
import type {
  AssetItem,
  LocationZone,
  OasLocation,
  OasUser,
  UserRole,
} from "@/types/repair";

const ALL_ZONES: LocationZone[] = [
  "meeting_room",
  "executive",
  "office",
  "storage",
  "common",
];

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

function AdminPageContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab");
  const { user } = useAuth();
  const [tab, setTab] = useState<"users" | "locations" | "integrations">(
    initialTab === "locations" || initialTab === "integrations"
      ? initialTab
      : "users"
  );
  const [users, setUsers] = useState<OasUser[]>([]);
  const [locations, setLocations] = useState<OasLocation[]>([]);
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<"success" | "error">("success");
  const [pendingDeleteRoom, setPendingDeleteRoom] =
    useState<OasLocation | null>(null);

  // Add user form
  const [showAddUser, setShowAddUser] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newPos, setNewPos] = useState("นักวิชาการศึกษา");
  const [newDept, setNewDept] = useState("กองบริหารงานสำนัก");
  const [newTel, setNewTel] = useState("50400");

  // Room management states
  const [roomSearch, setRoomSearch] = useState("");
  const [roomZoneFilter, setRoomZoneFilter] = useState<string>("all");
  const [showAddRoom, setShowAddRoom] = useState(false);
  const [newRoomCode, setNewRoomCode] = useState("");
  const [newRoomName, setNewRoomName] = useState("");
  const [newRoomZone, setNewRoomZone] = useState<LocationZone>("office");
  const [newRoomBuilding, setNewRoomBuilding] = useState("อาคารพิมล กลกิจ");
  const [newRoomFloor, setNewRoomFloor] = useState(5);
  const [newRoomPriority, setNewRoomPriority] = useState<"normal" | "high">(
    "normal"
  );
  const [roomDrafts, setRoomDrafts] = useState<
    Record<
      string,
      {
        roomCode: string;
        name: string;
        zone: LocationZone;
        building: string;
        floor: number;
      }
    >
  >({});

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
      fetchLocations({ includeInactive: true }),
      fetchAssets(),
      fetch("/api/notify-hub").then((r) => r.json()).catch(() => null),
    ])
      .then(([uList, lList, aList, hubInfo]) => {
        setUsers(uList);
        setLocations(lList);
        setAssets(aList);
        setRoomDrafts(
          Object.fromEntries(
            lList.map((l) => [
              l.id,
              {
                roomCode: l.roomCode,
                name: l.name,
                zone: l.zone,
                building: l.building,
                floor: l.floor,
              },
            ])
          )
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

  useEffect(() => {
    if (
      initialTab === "users" ||
      initialTab === "locations" ||
      initialTab === "integrations"
    ) {
      setTab(initialTab);
    }
  }, [initialTab]);

  const showToast = (msg: string, tone: "success" | "error" = "success") => {
    setToastTone(tone);
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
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
      showToast("กรุณาระบุอีเมล @kku.ac.th เท่านั้น", "error");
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

  const filteredLocations = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return locations.filter((l) => {
      if (roomZoneFilter !== "all" && l.zone !== roomZoneFilter) return false;
      if (!q) return true;
      return (
        l.roomCode.toLowerCase().includes(q) ||
        l.name.toLowerCase().includes(q) ||
        l.building.toLowerCase().includes(q)
      );
    });
  }, [locations, roomSearch, roomZoneFilter]);

  const handleSaveLocation = async (loc: OasLocation) => {
    const draft = roomDrafts[loc.id];
    const nextCode = (draft?.roomCode ?? loc.roomCode).trim();
    const nextName = (draft?.name ?? loc.name).trim();
    if (!nextCode || !nextName) return;
    const nextZone = draft?.zone ?? loc.zone;
    const nextBuilding = (draft?.building ?? loc.building).trim() || "อาคารพิมล กลกิจ";
    const nextFloor = Number(draft?.floor ?? loc.floor) || 5;

    setSavingId(loc.id);
    try {
      const { location: updated, syncedAssets } = await adminUpdateLocation(
        loc,
        {
          roomCode: nextCode,
          name: nextName,
          zone: nextZone,
          building: nextBuilding,
          floor: nextFloor,
        }
      );
      setLocations((prev) =>
        prev.map((l) => (l.id === updated.id ? updated : l))
      );
      if (syncedAssets > 0) {
        const nextLabel = `ห้อง ${updated.roomCode} — ${updated.name}`;
        setAssets((prev) =>
          prev.map((a) =>
            a.locationId === updated.id ? { ...a, roomLabel: nextLabel } : a
          )
        );
      }
      showToast(
        syncedAssets > 0
          ? `บันทึกห้อง ${updated.roomCode} และซิงค์เลขห้อง/ชื่อห้องไปยังครุภัณฑ์ ${syncedAssets} เครื่องแล้ว`
          : `บันทึกข้อมูลห้อง ${updated.roomCode} เรียบร้อย`
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleTogglePriority = async (loc: OasLocation) => {
    const nextPriority = loc.defaultPriority === "high" ? "normal" : "high";
    setSavingId(loc.id);
    try {
      const { location: updated } = await adminUpdateLocation(loc, {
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

  const handleToggleRoomActive = async (loc: OasLocation) => {
    setSavingId(loc.id);
    try {
      const { location: updated } = await adminUpdateLocation(loc, {
        isActive: !loc.isActive,
      });
      setLocations((prev) =>
        prev.map((l) => (l.id === updated.id ? updated : l))
      );
      showToast(
        `${updated.isActive ? "เปิดใช้งาน" : "ปิดใช้งาน"}ห้อง ${loc.roomCode} แล้ว`
      );
    } finally {
      setSavingId(null);
    }
  };

  const handleCreateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomCode.trim() || !newRoomName.trim()) return;
    setSavingId("new-room");
    try {
      const created = await adminCreateLocation({
        roomCode: newRoomCode,
        name: newRoomName,
        zone: newRoomZone,
        building: newRoomBuilding,
        floor: newRoomFloor,
        defaultPriority: newRoomPriority,
      });
      setLocations((prev) => {
        const exists = prev.some((l) => l.id === created.id);
        return exists
          ? prev.map((l) => (l.id === created.id ? created : l))
          : [...prev, created];
      });
      setRoomDrafts((prev) => ({
        ...prev,
        [created.id]: {
          roomCode: created.roomCode,
          name: created.name,
          zone: created.zone,
          building: created.building,
          floor: created.floor,
        },
      }));
      setNewRoomCode("");
      setNewRoomName("");
      setShowAddRoom(false);
      showToast(`เพิ่มห้อง ${created.roomCode} — ${created.name} สำเร็จ`);
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteLocation = (loc: OasLocation, linkedCount: number) => {
    if (linkedCount > 0) {
      showToast(
        `ลบห้อง ${loc.roomCode} ไม่ได้ (มีครุภัณฑ์ผูกอยู่ ${linkedCount} เครื่อง)`,
        "error"
      );
      return;
    }
    setPendingDeleteRoom(loc);
  };

  const confirmDeleteLocation = async () => {
    if (!pendingDeleteRoom) return;
    const target = pendingDeleteRoom;
    setSavingId(target.id);
    try {
      await adminDeleteLocation(target.id);
      setLocations((prev) => prev.filter((l) => l.id !== target.id));
      setPendingDeleteRoom(null);
      showToast(`ลบห้อง ${target.roomCode} แล้ว`);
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
          {tab === "locations" && (
            <button
              type="button"
              onClick={() => setShowAddRoom((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-full bg-kku-600 text-white px-4 py-2 text-xs font-semibold hover:bg-kku-700 self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              เพิ่มห้องใหม่
            </button>
          )}
        </div>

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

        {/* Slide-Over Drawer: Add User */}
        <Drawer
          isOpen={tab === "users" && showAddUser}
          onClose={() => setShowAddUser(false)}
          title="เพิ่มบุคลากรใหม่"
          subtitle="เฉพาะอีเมล @kku.ac.th"
        >
          <form onSubmit={handleAddUser} className="space-y-4">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  อีเมล @kku.ac.th *
                </label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="name@kku.ac.th"
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  ชื่อ-นามสกุล *
                </label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="เช่น นายสมชาย ใจดี"
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  ตำแหน่ง
                </label>
                <input
                  type="text"
                  value={newPos}
                  onChange={(e) => setNewPos(e.target.value)}
                  placeholder="ตำแหน่ง"
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  สังกัด / ศูนย์
                </label>
                <input
                  type="text"
                  value={newDept}
                  onChange={(e) => setNewDept(e.target.value)}
                  placeholder="สังกัด/ศูนย์"
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  เบอร์โทรภายใน
                </label>
                <input
                  type="tel"
                  value={newTel}
                  onChange={(e) => setNewTel(e.target.value)}
                  placeholder="50400"
                  className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-surface-100">
              <button
                type="button"
                onClick={() => setShowAddUser(false)}
                className="rounded-xl border border-surface-200 px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-surface-100"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={savingId === "new-user"}
                className="rounded-xl bg-kku-600 text-white px-5 py-2 text-xs font-semibold hover:bg-kku-700 shadow-sm disabled:opacity-60"
              >
                {savingId === "new-user" ? "กำลังบันทึก..." : "บันทึกบุคลากรใหม่"}
              </button>
            </div>
          </form>
        </Drawer>

        {loading ? (
          <div className="bg-white rounded-2xl border border-surface-200 divide-y divide-surface-100 shadow-sm">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="p-4 space-y-2 animate-pulse">
                <div className="h-4 w-48 bg-surface-200 rounded" />
                <div className="h-3 w-72 bg-surface-100 rounded" />
              </div>
            ))}
          </div>
        ) : tab === "users" ? (
          <div className="space-y-3">
            <div className="relative max-w-sm">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อ, อีเมล, สังกัด…"
                aria-label="ค้นหารายชื่อบุคลากร"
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
          <div className="space-y-4">
            {/* Slide-Over Drawer: Add New Room */}
            <Drawer
              isOpen={showAddRoom}
              onClose={() => setShowAddRoom(false)}
              title="เพิ่มห้อง / สถานที่ใหม่"
              subtitle="อาคารพิมล กลกิจ"
            >
              <form onSubmit={handleCreateLocation} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      รหัสห้อง *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="เช่น 026 หรือ 501"
                      value={newRoomCode}
                      onChange={(e) => setNewRoomCode(e.target.value)}
                      className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      โซน / ประเภทห้อง
                    </label>
                    <select
                      value={newRoomZone}
                      onChange={(e) =>
                        setNewRoomZone(e.target.value as LocationZone)
                      }
                      className="w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm"
                    >
                      {ALL_ZONES.map((z) => (
                        <option key={z} value={z}>
                          {ZONE_LABELS[z]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      ชื่อห้อง / สถานที่ *
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="เช่น ห้องประชุมย่อย 1 หรือ ห้องปฏิบัติการ..."
                      value={newRoomName}
                      onChange={(e) => setNewRoomName(e.target.value)}
                      className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      อาคาร
                    </label>
                    <input
                      type="text"
                      value={newRoomBuilding}
                      onChange={(e) => setNewRoomBuilding(e.target.value)}
                      className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      ชั้น
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={newRoomFloor}
                      onChange={(e) =>
                        setNewRoomFloor(Number(e.target.value) || 5)
                      }
                      className="w-full rounded-xl border border-surface-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      ระดับความสำคัญ
                    </label>
                    <select
                      value={newRoomPriority}
                      onChange={(e) =>
                        setNewRoomPriority(
                          e.target.value as "normal" | "high"
                        )
                      }
                      className="w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-sm"
                    >
                      <option value="normal">Normal</option>
                      <option value="high">★ High</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-3 border-t border-surface-100">
                  <button
                    type="button"
                    onClick={() => setShowAddRoom(false)}
                    className="rounded-xl border border-surface-200 px-4 py-2 text-xs font-semibold text-stone-600 hover:bg-surface-100"
                  >
                    ยกเลิก
                  </button>
                  <button
                    type="submit"
                    disabled={savingId === "new-room"}
                    className="rounded-xl bg-kku-600 text-white px-5 py-2 text-xs font-semibold hover:bg-kku-700 shadow-sm disabled:opacity-60"
                  >
                    {savingId === "new-room" ? "กำลังบันทึก..." : "บันทึกห้องใหม่"}
                  </button>
                </div>
              </form>
            </Drawer>

            {/* Room Search & Zone Filter */}
            <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={roomSearch}
                  onChange={(e) => setRoomSearch(e.target.value)}
                  placeholder="ค้นหารหัสห้อง หรือชื่อห้อง..."
                  className="w-full rounded-full border border-surface-200 bg-white pl-10 pr-4 py-2 text-xs"
                />
              </div>
              <div className="flex items-center gap-2">
                <select
                  aria-label="กรองตามโซนห้อง"
                  value={roomZoneFilter}
                  onChange={(e) => setRoomZoneFilter(e.target.value)}
                  className="rounded-full border border-surface-200 bg-white px-3.5 py-2 text-xs text-stone-700"
                >
                  <option value="all">ทุกโซน ({locations.length} ห้อง)</option>
                  {ALL_ZONES.map((z) => (
                    <option key={z} value={z}>
                      {ZONE_LABELS[z]} (
                      {locations.filter((l) => l.zone === z).length})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-surface-200 divide-y divide-surface-100 shadow-sm">
              {filteredLocations.map((loc) => {
                const draft = roomDrafts[loc.id] ?? {
                  roomCode: loc.roomCode,
                  name: loc.name,
                  zone: loc.zone,
                  building: loc.building,
                  floor: loc.floor,
                };
                const linkedCount = assets.filter(
                  (a) => a.locationId === loc.id
                ).length;
                const isDirty =
                  draft.roomCode.trim() !== loc.roomCode ||
                  draft.name.trim() !== loc.name ||
                  draft.zone !== loc.zone ||
                  draft.building.trim() !== loc.building ||
                  Number(draft.floor) !== loc.floor;

                return (
                  <div
                    key={loc.id}
                    className={`p-4 space-y-3 ${
                      !loc.isActive ? "bg-surface-50/70 opacity-75" : ""
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center gap-2.5 justify-between">
                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 flex-1 min-w-0">
                        <input
                          type="text"
                          aria-label={`รหัสห้อง ${loc.roomCode}`}
                          value={draft.roomCode}
                          onChange={(e) =>
                            setRoomDrafts((prev) => ({
                              ...prev,
                              [loc.id]: { ...draft, roomCode: e.target.value },
                            }))
                          }
                          className="w-16 font-mono text-xs font-bold text-center text-kku-700 bg-kku-50 border border-kku-200 px-2 py-1.5 rounded-lg shrink-0"
                        />
                        <input
                          type="text"
                          aria-label={`ชื่อห้อง ${loc.roomCode}`}
                          value={draft.name}
                          onChange={(e) =>
                            setRoomDrafts((prev) => ({
                              ...prev,
                              [loc.id]: { ...draft, name: e.target.value },
                            }))
                          }
                          className="flex-1 min-w-[200px] rounded-xl border border-surface-200 px-3 py-1.5 text-xs font-medium text-stone-900"
                        />
                        <select
                          aria-label={`โซนของห้อง ${loc.roomCode}`}
                          value={draft.zone}
                          onChange={(e) =>
                            setRoomDrafts((prev) => ({
                              ...prev,
                              [loc.id]: {
                                ...draft,
                                zone: e.target.value as LocationZone,
                              },
                            }))
                          }
                          className="rounded-xl border border-surface-200 bg-white px-2.5 py-1.5 text-xs text-stone-700"
                        >
                          {ALL_ZONES.map((z) => (
                            <option key={z} value={z}>
                              {ZONE_LABELS[z]}
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-[11px] text-stone-500">ชั้น</span>
                          <input
                            type="number"
                            aria-label={`ชั้นของห้อง ${loc.roomCode}`}
                            min={1}
                            max={20}
                            value={draft.floor}
                            onChange={(e) =>
                              setRoomDrafts((prev) => ({
                                ...prev,
                                [loc.id]: {
                                  ...draft,
                                  floor: Number(e.target.value) || 5,
                                },
                              }))
                            }
                            className="w-14 rounded-xl border border-surface-200 px-2 py-1.5 text-xs text-center text-stone-900"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={savingId === loc.id}
                          onClick={() => handleTogglePriority(loc)}
                          className={`rounded-full px-2.5 py-1.5 text-[11px] font-semibold border ${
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
                          onClick={() => handleToggleRoomActive(loc)}
                          className={`rounded-full px-2.5 py-1.5 text-[11px] font-semibold border ${
                            loc.isActive
                              ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                              : "bg-red-50 text-red-700 border-red-200"
                          }`}
                        >
                          {loc.isActive ? "ใช้งานอยู่" : "ปิดใช้งาน"}
                        </button>
                        <button
                          type="button"
                          disabled={savingId === loc.id}
                          onClick={() => handleSaveLocation(loc)}
                          className={`inline-flex items-center gap-1 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                            isDirty
                              ? "bg-kku-600 text-white hover:bg-kku-700 shadow-sm"
                              : "bg-stone-900 text-white hover:bg-stone-800"
                          }`}
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingId === loc.id ? "กำลังบันทึก..." : "บันทึก"}
                        </button>
                        {linkedCount === 0 && (
                          <button
                            type="button"
                            disabled={savingId === loc.id}
                            onClick={() => handleDeleteLocation(loc, linkedCount)}
                            title="ลบห้องนี้"
                            className="p-1.5 rounded-full border border-surface-200 text-stone-400 hover:text-red-600 hover:border-red-200 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 pl-0 sm:pl-14">
                      <span>
                        {loc.building} ชั้น {loc.floor}
                      </span>
                      <div className="flex items-center gap-3">
                        <Link
                          href={`/assets?room=${encodeURIComponent(loc.id)}`}
                          className="font-semibold text-kku-700 hover:underline"
                        >
                          ครุภัณฑ์ผูกอยู่ {linkedCount} เครื่อง →
                        </Link>
                        <Link
                          href={`/report?room=${encodeURIComponent(loc.roomCode)}`}
                          className="text-stone-600 hover:text-kku-700 hover:underline"
                        >
                          ทดสอบลิงก์ QR
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
              {filteredLocations.length === 0 && (
                <div className="p-4">
                  <EmptyStateCard
                    icon={<Building2 className="w-6 h-6" />}
                    title="ไม่พบห้องที่ตรงกับเงื่อนไขการค้นหา"
                    description="ลองเปลี่ยนรหัสห้อง ชื่อห้อง หรือตัวกรองโซน เพื่อดูรายการห้องทั้งหมด"
                    action={
                      (roomSearch || roomZoneFilter !== "all") && (
                        <button
                          type="button"
                          onClick={() => {
                            setRoomSearch("");
                            setRoomZoneFilter("all");
                          }}
                          className="rounded-xl border border-surface-200 bg-white px-4 py-2 text-xs font-semibold text-stone-700 hover:bg-surface-100"
                        >
                          ล้างตัวกรอง
                        </button>
                      )
                    }
                  />
                </div>
              )}
            </div>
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

      <AlertDialog
        isOpen={Boolean(pendingDeleteRoom)}
        onClose={() => setPendingDeleteRoom(null)}
        onConfirm={confirmDeleteLocation}
        title={`ลบห้อง ${pendingDeleteRoom?.roomCode ?? ""}?`}
        description={`ต้องการลบ "${pendingDeleteRoom?.name ?? ""}" ออกจากระบบใช่หรือไม่`}
        confirmLabel="ยืนยันการลบ"
        tone="danger"
        isBusy={savingId === pendingDeleteRoom?.id}
      />

      <FloatingToast message={toast} tone={toastTone} />
    </AppShell>
  );
}

export default function AdminPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="bg-white rounded-xl border border-surface-200 p-10 text-center text-sm text-stone-500">
            กำลังโหลดหน้าจัดการระบบ...
          </div>
        </AppShell>
      }
    >
      <AdminPageContent />
    </Suspense>
  );
}
