"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Plus,
  Wrench,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import {
  CATEGORY_MAP,
  formatThaiDateTime,
  isTechnicianUser,
  REPAIR_CATEGORIES,
  resolveAutoAssignee,
} from "@/lib/constants";
import { fetchLocations } from "@/lib/repository";
import {
  completePmCycle,
  createPmSchedule,
  fetchPmSchedules,
} from "@/lib/phase3-repository";
import type {
  OasLocation,
  PmSchedule,
  RepairCategory,
} from "@/types/repair";

function getPmUrgency(nextDueDate: string): "overdue" | "due_soon" | "ok" {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(nextDueDate);
  due.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((due.getTime() - today.getTime()) / 86400000);
  if (diffDays < 0) return "overdue";
  if (diffDays <= 14) return "due_soon";
  return "ok";
}

export default function PmSchedulesPage() {
  const { user, allUsers } = useAuth();
  const [schedules, setSchedules] = useState<PmSchedule[]>([]);
  const [locations, setLocations] = useState<OasLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  // Add form state
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<RepairCategory>("ac");
  const [locationId, setLocationId] = useState("019");
  const [intervalDays, setIntervalDays] = useState("90");
  const [nextDueDate, setNextDueDate] = useState(() =>
    new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)
  );
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  // Complete cycle note per PM id
  const [doneNotes, setDoneNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const isTech = isTechnicianUser(user);

  const loadAll = () => {
    setLoading(true);
    Promise.all([fetchPmSchedules(), fetchLocations()])
      .then(([pm, locs]) => {
        setSchedules(pm);
        setLocations(locs);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAll();
  }, []);

  const counts = useMemo(() => {
    let overdue = 0;
    let dueSoon = 0;
    let ok = 0;
    for (const s of schedules) {
      const u = getPmUrgency(s.nextDueDate);
      if (u === "overdue") overdue++;
      else if (u === "due_soon") dueSoon++;
      else ok++;
    }
    return { overdue, dueSoon, ok };
  }, [schedules]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const loc = locations.find((l) => l.id === locationId);
    const assignee = resolveAutoAssignee(category, allUsers) ?? user;
    if (!loc || !assignee || !title.trim()) return;

    setSaving(true);
    try {
      await createPmSchedule({
        title,
        category,
        location: loc,
        intervalDays: Number(intervalDays),
        nextDueDate,
        assignee,
        notes,
      });
      setTitle("");
      setNotes("");
      setShowAdd(false);
      loadAll();
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteCycle = async (pm: PmSchedule) => {
    if (!user) return;
    setBusyId(pm.id);
    try {
      const updated = await completePmCycle(pm, doneNotes[pm.id] || "", user);
      setSchedules((prev) =>
        prev
          .map((item) => (item.id === updated.id ? updated : item))
          .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate))
      );
      setDoneNotes((prev) => ({ ...prev, [pm.id]: "" }));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-stone-900 flex items-center gap-2">
              <CalendarClock className="w-6 h-6 text-kku-600" />
              แผนบำรุงรักษาเชิงป้องกันตามรอบ (Preventive Maintenance)
            </h1>
            <p className="text-sm text-stone-600 mt-0.5">
              ติดตามรอบล้างแอร์ ตรวจเช็ก UPS/Wi-Fi ระบบไฟฟ้า และสุขภัณฑ์ เพื่อลดเหตุชำรุดฉุกเฉิน
            </p>
          </div>
          {isTech && (
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-kku-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-kku-700 shadow-sm self-start sm:self-auto"
            >
              <Plus className="w-4 h-4" />
              เพิ่มแผน PM ใหม่
            </button>
          )}
        </div>

        {/* Summary Counters */}
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white rounded-xl border border-surface-200 p-4">
            <p className="text-xs font-medium text-red-700 flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              เกินกำหนด
            </p>
            <p className="text-2xl font-bold text-red-600 mt-1">
              {counts.overdue}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-surface-200 p-4">
            <p className="text-xs font-medium text-amber-700 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              ใกล้ครบกำหนด (≤ 14 วัน)
            </p>
            <p className="text-2xl font-bold text-amber-600 mt-1">
              {counts.dueSoon}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-surface-200 p-4">
            <p className="text-xs font-medium text-emerald-700 flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              ตามแผนปกติ
            </p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">
              {counts.ok}
            </p>
          </div>
        </div>

        {/* Add Form */}
        {showAdd && isTech && (
          <form
            onSubmit={handleCreate}
            className="bg-white rounded-2xl border border-kku-200 p-5 space-y-4 shadow-sm"
          >
            <h2 className="text-base font-bold text-stone-900">
              เพิ่มแผนบำรุงรักษาตามรอบ (PM)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  ชื่องานบำรุงรักษา *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="เช่น ล้างเครื่องปรับอากาศห้องมณีเทวา"
                  className="w-full rounded-lg border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  หมวดหมู่ (จ่ายช่างอัตโนมัติ)
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as RepairCategory)}
                  className="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-sm"
                >
                  {REPAIR_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  ห้อง / พื้นที่
                </label>
                <select
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-sm"
                >
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      ห้อง {l.roomCode} — {l.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  รอบความถี่ (ทุกกี่วัน)
                </label>
                <select
                  value={intervalDays}
                  onChange={(e) => setIntervalDays(e.target.value)}
                  className="w-full rounded-lg border border-surface-200 bg-white px-3 py-2 text-sm"
                >
                  <option value="30">ทุก 30 วัน (รายเดือน)</option>
                  <option value="60">ทุก 60 วัน (2 เดือน)</option>
                  <option value="90">ทุก 90 วัน (รายไตรมาส)</option>
                  <option value="180">ทุก 180 วัน (6 เดือน)</option>
                  <option value="365">ทุก 365 วัน (รายปี)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  วันครบกำหนดรอบถัดไป
                </label>
                <input
                  type="date"
                  required
                  value={nextDueDate}
                  onChange={(e) => setNextDueDate(e.target.value)}
                  className="w-full rounded-lg border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  รายการตรวจเช็ก (Checklist)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="ระบุขั้นตอนที่ต้องตรวจสอบ..."
                  className="w-full rounded-lg border border-surface-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="rounded-lg border border-surface-200 px-4 py-2 text-xs font-medium text-stone-600"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-kku-600 px-4 py-2 text-xs font-semibold text-white hover:bg-kku-700"
              >
                {saving ? "กำลังบันทึก..." : "บันทึกแผน PM"}
              </button>
            </div>
          </form>
        )}

        {/* Schedules List */}
        {loading ? (
          <div className="bg-white rounded-xl border border-surface-200 p-10 text-center text-sm text-stone-500">
            กำลังโหลดแผนบำรุงรักษา...
          </div>
        ) : (
          <div className="space-y-3">
            {schedules.map((pm) => {
              const urgency = getPmUrgency(pm.nextDueDate);
              const cat = CATEGORY_MAP[pm.category];
              return (
                <div
                  key={pm.id}
                  className={`bg-white rounded-2xl border p-5 space-y-3 shadow-sm ${
                    urgency === "overdue"
                      ? "border-red-300"
                      : urgency === "due_soon"
                      ? "border-amber-300"
                      : "border-surface-200"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                          urgency === "overdue"
                            ? "bg-red-50 text-red-700 border-red-200"
                            : urgency === "due_soon"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-emerald-50 text-emerald-800 border-emerald-200"
                        }`}
                      >
                        {urgency === "overdue"
                          ? "เกินกำหนดรอบ PM"
                          : urgency === "due_soon"
                          ? "ใกล้ครบกำหนด"
                          : "ตามแผนปกติ"}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 border text-[11px] font-medium ${cat.accentClass}`}
                      >
                        {cat.shortLabel}
                      </span>
                      <span className="text-xs text-stone-500">
                        ทุก {pm.intervalDays} วัน
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-stone-800">
                      กำหนดถัดไป: {pm.nextDueDate}
                    </span>
                  </div>

                  <div>
                    <h2 className="font-bold text-stone-900 text-base">
                      {pm.title}
                    </h2>
                    <p className="text-xs text-stone-600 mt-1">{pm.notes}</p>
                    <p className="text-xs text-stone-500 mt-1.5">
                      สถานที่: <strong>{pm.roomLabel}</strong> • ผู้รับผิดชอบ:{" "}
                      <strong>{pm.assigneeName}</strong>
                      {pm.lastDoneAt && (
                        <> • ทำล่าสุด: {formatThaiDateTime(pm.lastDoneAt)}</>
                      )}
                    </p>
                  </div>

                  {isTech && (
                    <div className="pt-3 border-t border-surface-100 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                      <input
                        type="text"
                        value={doneNotes[pm.id] ?? ""}
                        onChange={(e) =>
                          setDoneNotes((prev) => ({
                            ...prev,
                            [pm.id]: e.target.value,
                          }))
                        }
                        placeholder="บันทึกผลการตรวจเช็กรอบนี้…"
                        aria-label={`บันทึกผลการตรวจเช็ค ${pm.title}`}
                        className="flex-1 rounded-xl border border-surface-200 px-3 py-1.5 text-xs"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === pm.id}
                          onClick={() => handleCompleteCycle(pm)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-3.5 py-2 text-xs font-semibold hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          บันทึกทำ PM เสร็จ (เลื่อนรอบถัดไป)
                        </button>
                        <Link
                          href={`/report?room=${pm.locationId}`}
                          className="inline-flex items-center gap-1 rounded-xl border border-surface-200 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-surface-100"
                        >
                          <Wrench className="w-3.5 h-3.5 text-kku-600" />
                          พบชำรุด/แจ้งซ่อม
                        </Link>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
