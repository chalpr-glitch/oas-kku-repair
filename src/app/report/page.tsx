"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronDown,
  Cpu,
  LogIn,
  Mail,
  MapPin,
  Send,
  Sparkles,
  Trash2,
  User,
  UserCheck,
  Wrench,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/context/AuthContext";
import {
  PRIORITY_META,
  REPAIR_CATEGORIES,
  resolveAutoAssignee,
  STATUS_META,
  ZONE_LABELS,
} from "@/lib/constants";
import {
  createRepairTicket,
  dispatchNotification,
  fetchLocations,
  fetchTickets,
  uploadTicketPhoto,
} from "@/lib/repository";
import { SEED_LOCATIONS } from "@/lib/seed-data";
import { fetchAssets, SEED_ASSETS } from "@/lib/assets-repository";
import type {
  AssetItem,
  LocationZone,
  OasLocation,
  OasUser,
  RepairCategory,
  RepairTicket,
  TicketAssetSnapshot,
  TicketPriority,
} from "@/types/repair";

const ZONE_ORDER: LocationZone[] = [
  "meeting_room",
  "executive",
  "office",
  "storage",
  "common",
];

const QUICK_SYMPTOMS: Record<RepairCategory, string[]> = {
  it_computer: [
    "Wi-Fi / อินเทอร์เน็ตใช้งานไม่ได้",
    "เครื่องพิมพ์สั่งพิมพ์ไม่ได้",
    "คอมพิวเตอร์เปิดไม่ติด / หน้าจอไม่แสดงผล",
    "ขอติดตั้งหรืออัปเดตโปรแกรม",
  ],
  ac: [
    "เครื่องปรับอากาศไม่เย็น",
    "แอร์มีน้ำหยดลงพื้น",
    "แอร์เปิดไม่ติด / รีโมทไม่ทำงาน",
    "แอร์มีเสียงดังผิดปกติ / ขอทำความสะอาด",
  ],
  electrical: [
    "หลอดไฟเพดานขาด / กระพริบ",
    "ปลั๊กไฟชำรุด / ไม่มีไฟเข้า",
    "สวิตช์ไฟเสีย",
  ],
  sanitary: [
    "ก๊อกน้ำรั่ว / น้ำไหลตลอด",
    "สายฉีดชำระชำรุด",
    "ชักโครกตัน / กดน้ำไม่ลง",
  ],
  other: [
    "ประตู / ลูกบิดชำรุด",
    "โต๊ะ / เก้าอี้ชำรุด",
    "โปรเจคเตอร์ / ระบบเสียงห้องประชุมมีปัญหา",
  ],
};

function ReportFormContent() {
  const { user, allUsers, loading: authLoading } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRoomParam = searchParams.get("room") ?? "";
  const initialAssetParam = searchParams.get("asset") ?? "";
  const initialCatParam = searchParams.get("cat") as RepairCategory | null;

  const [locations, setLocations] = useState<OasLocation[]>(SEED_LOCATIONS);
  const [assets, setAssets] = useState<AssetItem[]>(SEED_ASSETS);
  const [existingTickets, setExistingTickets] = useState<RepairTicket[]>([]);
  const [locationId, setLocationId] = useState(() => {
    if (initialRoomParam) {
      const m = SEED_LOCATIONS.find(
        (l) => l.id === initialRoomParam || l.roomCode === initialRoomParam
      );
      if (m) return m.id;
    }
    if (initialAssetParam) {
      const a = SEED_ASSETS.find(
        (x) => x.id === initialAssetParam || x.assetCode === initialAssetParam
      );
      if (a) return a.locationId;
    }
    return initialRoomParam;
  });
  const [editingRoom, setEditingRoom] = useState(
    !initialRoomParam && !initialAssetParam
  );
  const [roomZoneFilter, setRoomZoneFilter] = useState<"all" | LocationZone>("all");
  const [roomQuery, setRoomQuery] = useState("");
  const [selectedAssetId, setSelectedAssetId] = useState(initialAssetParam);
  const [manualAssetCode, setManualAssetCode] = useState("");
  const [category, setCategory] = useState<RepairCategory>(
    initialCatParam &&
      ["it_computer", "electrical", "ac", "sanitary", "other"].includes(
        initialCatParam
      )
      ? initialCatParam
      : "it_computer"
  );
  const [editingCategory, setEditingCategory] = useState(
    !(
      (initialCatParam &&
        ["it_computer", "electrical", "ac", "sanitary", "other"].includes(
          initialCatParam
        )) ||
      initialAssetParam
    )
  );
  const [showOptional, setShowOptional] = useState(Boolean(initialAssetParam));

  // Public Guest Reporter fields (ใช้เมื่อไม่ได้ Login)
  const [reporterName, setReporterName] = useState("");
  const [reporterEmail, setReporterEmail] = useState("");
  const [liffProfile, setLiffProfile] = useState<{
    userId: string;
    displayName: string;
  } | null>(null);
  const [honeypot, setHoneypot] = useState("");

  useEffect(() => {
    const liffId = process.env.NEXT_PUBLIC_LINE_LIFF_ID?.trim();
    if (!liffId || typeof window === "undefined") return;

    type LiffGlobal = {
      init: (cfg: { liffId: string }) => Promise<void>;
      isLoggedIn: () => boolean;
      getProfile: () => Promise<{ userId: string; displayName: string }>;
    };

    const initLiff = async () => {
      const w = window as unknown as { liff?: LiffGlobal };
      if (!w.liff) return;
      try {
        await w.liff.init({ liffId });
        if (w.liff.isLoggedIn()) {
          const profile = await w.liff.getProfile();
          setLiffProfile({
            userId: profile.userId,
            displayName: profile.displayName,
          });
          setReporterName((prev) => prev || profile.displayName);
        }
      } catch (err) {
        console.warn("LINE LIFF init skipped:", err);
      }
    };

    const w = window as unknown as { liff?: LiffGlobal };
    if (w.liff) {
      initLiff();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://static.line-scdn.net/liff/edge/2/sdk.js";
    script.async = true;
    script.onload = () => {
      void initLiff();
    };
    document.body.appendChild(script);
  }, []);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TicketPriority>(() => {
    if (initialRoomParam) {
      const m = SEED_LOCATIONS.find(
        (l) => l.id === initialRoomParam || l.roomCode === initialRoomParam
      );
      if (m) return m.defaultPriority;
    }
    return "normal";
  });
  const [contactTel, setContactTel] = useState("");
  const [photoFiles, setPhotoFiles] = useState<
    Array<{ file: File; previewUrl: string }>
  >([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isGuest = !user;

  useEffect(() => {
    if (user && !contactTel) {
      setContactTel(user.tel || "");
    }
  }, [user, contactTel]);

  useEffect(() => {
    Promise.all([
      fetchLocations(),
      fetchAssets(),
      user ? fetchTickets() : Promise.resolve([] as RepairTicket[]),
    ]).then(([locs, asts, tks]) => {
      setLocations(locs);
      setAssets(asts);
      setExistingTickets(tks);
      if (initialRoomParam) {
        const matched = locs.find(
          (l) => l.id === initialRoomParam || l.roomCode === initialRoomParam
        );
        if (matched) {
          setLocationId(matched.id);
          setPriority(matched.defaultPriority);
          setEditingRoom(false);
        }
      }
      if (initialAssetParam) {
        const matchedAsset = asts.find(
          (a) =>
            a.id === initialAssetParam || a.assetCode === initialAssetParam
        );
        if (matchedAsset) {
          setSelectedAssetId(matchedAsset.id);
          setCategory(matchedAsset.category);
          setShowOptional(true);
          if (!initialRoomParam) {
            setLocationId(matchedAsset.locationId);
            setEditingRoom(false);
            const matchedLoc = locs.find(
              (l) => l.id === matchedAsset.locationId
            );
            if (matchedLoc) setPriority(matchedLoc.defaultPriority);
          }
        }
      }
    });
  }, [initialRoomParam, initialAssetParam, user]);

  // แจ้งเตือนหากห้องและหมวดนี้มีใบงานที่ยังไม่ปิดอยู่แล้ว (สำหรับผู้ที่ Login แล้ว)
  const duplicateActiveTickets = useMemo(() => {
    if (!locationId) return [];
    return existingTickets.filter(
      (t) =>
        t.location.id === locationId &&
        t.category === category &&
        t.status !== "completed" &&
        t.status !== "cancelled"
    );
  }, [existingTickets, locationId, category]);

  const roomAssets = useMemo(() => {
    if (!locationId) return assets;
    return assets.filter((a) => a.locationId === locationId);
  }, [assets, locationId]);

  const selectedLocation = useMemo(
    () => locations.find((l) => l.id === locationId) ?? null,
    [locations, locationId]
  );

  const handleLocationChange = (nextId: string) => {
    setLocationId(nextId);
    setSelectedAssetId("");
    setEditingRoom(false);
    const found = locations.find((l) => l.id === nextId);
    if (found) {
      setPriority(found.defaultPriority);
    }
  };

  const filteredRoomList = useMemo(() => {
    const q = roomQuery.trim().toLowerCase();
    return locations.filter((l) => {
      if (roomZoneFilter !== "all" && l.zone !== roomZoneFilter) return false;
      if (!q) return true;
      return (
        l.roomCode.toLowerCase().includes(q) ||
        l.name.toLowerCase().includes(q)
      );
    });
  }, [locations, roomZoneFilter, roomQuery]);

  const autoAssignee = useMemo(
    () => resolveAutoAssignee(category, allUsers),
    [category, allUsers]
  );

  const groupedLocations = useMemo(() => {
    return ZONE_ORDER.map((zone) => ({
      zone,
      label: ZONE_LABELS[zone],
      items: locations.filter((l) => l.zone === zone),
    })).filter((g) => g.items.length > 0);
  }, [locations]);

  const handleFilesSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const valid = files.filter(
      (f) => f.type.startsWith("image/") && f.size <= 5 * 1024 * 1024
    );
    if (valid.length < files.length) {
      setError("รองรับเฉพาะไฟล์รูปภาพขนาดไม่เกิน 5 MB ต่อรูป");
    } else {
      setError(null);
    }

    const next = valid.slice(0, 4 - photoFiles.length).map((file) => ({
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setPhotoFiles((prev) => [...prev, ...next]);
    e.target.value = "";
  };

  const removePhoto = (index: number) => {
    setPhotoFiles((prev) => {
      const target = prev[index];
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((_, idx) => idx !== index);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locationId) {
      setError("กรุณาเลือกห้องหรือสถานที่ที่พบปัญหา");
      return;
    }
    if (!title.trim()) {
      setError("กรุณากรอกหัวข้ออาการชำรุด");
      return;
    }
    if (isGuest) {
      if (reporterName.trim().length < 2) {
        setError("กรุณาระบุชื่อผู้แจ้งซ่อม");
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(reporterEmail.trim())) {
        setError("กรุณาระบุอีเมลที่ถูกต้องเพื่อรับแจ้งเตือนสถานะงานซ่อม");
        return;
      }
    }

    setSubmitting(true);
    setError(null);

    try {
      const tempUploadId = `upload-${Date.now()}`;
      const uploadedUrls: string[] = [];
      for (const item of photoFiles) {
        // Guest (ไม่ Login) ใช้ภาพย่อขนาดส่งผ่าน /api/public-report เพื่อคง storage.rules แบบ isSignedIn()
        const url = await uploadTicketPhoto(
          tempUploadId,
          "before",
          item.file,
          isGuest
        );
        uploadedUrls.push(url);
      }

      let assetSnapshot: TicketAssetSnapshot | null = null;
      if (selectedAssetId) {
        const foundAsset = assets.find((a) => a.id === selectedAssetId);
        if (foundAsset) {
          assetSnapshot = {
            id: foundAsset.id,
            assetCode: foundAsset.assetCode,
            name: foundAsset.name,
            brandModel: foundAsset.brandModel,
          };
        }
      } else if (manualAssetCode.trim()) {
        assetSnapshot = {
          id: `MANUAL-${Date.now()}`,
          assetCode: manualAssetCode.trim(),
          name: title.trim(),
          brandModel: "",
        };
      }

      // กรณีผู้ใช้งานที่ Login แล้ว
      if (user) {
        const { ticket } = await createRepairTicket(
          {
            category,
            title,
            description,
            locationId,
            asset: assetSnapshot,
            priority,
            contactTel,
            photosBefore: uploadedUrls,
          },
          user,
          allUsers,
          locations
        );
        router.push(`/tickets/${ticket.id}?created=1`);
        return;
      }

      // กรณีสแกน QR แจ้งซ่อมแบบไม่ต้อง Login -> ส่งผ่าน Server API (/api/public-report)
      const res = await fetch("/api/public-report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reporterName: reporterName.trim(),
          reporterEmail: reporterEmail.trim().toLowerCase(),
          reporterLineUserId: liffProfile?.userId || undefined,
          locationId,
          category,
          title: title.trim(),
          description: description.trim(),
          priority,
          asset: assetSnapshot,
          photosBefore: uploadedUrls,
          website: honeypot,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        mode?: "firebase" | "demo" | "ignored";
        error?: string;
        ticket?: RepairTicket;
        requesterProfile?: OasUser;
      };

      if (!res.ok || !data.ok) {
        throw new Error(data.error || "ไม่สามารถส่งใบแจ้งซ่อมได้");
      }

      if (data.mode === "firebase" && data.ticket) {
        await dispatchNotification({
          event: "ticket_created",
          ticket: data.ticket,
          actorName: reporterName.trim(),
        });
        router.push(`/track/${data.ticket.id}?created=1`);
        return;
      }

      if (data.mode === "demo" && data.requesterProfile) {
        const { ticket } = await createRepairTicket(
          {
            category,
            title,
            description,
            locationId,
            asset: assetSnapshot,
            priority,
            contactTel: contactTel || "-",
            photosBefore: uploadedUrls,
          },
          data.requesterProfile,
          allUsers,
          locations
        );
        router.push(`/track/${ticket.id}?created=1`);
        return;
      }
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : "ไม่สามารถบันทึกใบแจ้งซ่อมได้ กรุณาลองใหม่อีกครั้ง"
      );
      setSubmitting(false);
    }
  };

  const formBody = (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center gap-3">
        {user && (
          <Link
            href="/"
            className="p-2 rounded-lg border border-surface-200 bg-white text-stone-600 hover:bg-surface-100"
            aria-label="กลับหน้าหลัก"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
        )}
        <div>
          <h1 className="text-xl font-bold text-stone-900">
            แจ้งซ่อมบำรุงออนไลน์
          </h1>
          <p className="text-xs text-stone-500">
            {isGuest
              ? "สแกนแล้วแจ้งได้ทันทีโดยไม่ต้องเข้าสู่ระบบ • ระบบจะส่งสถานะงานกลับไปยังอีเมลของคุณ"
              : "ระบบจะออกเลขใบงานอัตโนมัติ (REP-69-XXXX) และจ่ายงานให้ช่างที่รับผิดชอบทันที"}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-surface-200 p-5 sm:p-6 space-y-6 shadow-sm"
      >
        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-800"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Anti-spam honeypot field (hidden from real users) */}
        <div className="hidden" aria-hidden="true">
          <label htmlFor="website-hp">Website</label>
          <input
            id="website-hp"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
          />
        </div>

        {/* Guest Reporter Info: ชื่อผู้แจ้ง + Email (หรือเชื่อม LINE LIFF อัตโนมัติ) */}
        {isGuest && (
          <div className="rounded-xl bg-kku-50/50 border border-kku-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-kku-900">
                ข้อมูลผู้แจ้งซ่อม (ไม่ต้องเข้าสู่ระบบ)
              </p>
              {liffProfile && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 border border-emerald-300 px-3 py-1 text-[11px] font-bold text-emerald-900">
                  ✓ เชื่อมต่อ LINE: {liffProfile.displayName} (แจ้งเตือนกลับทาง LINE)
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="reporterName"
                  className="block text-xs font-semibold text-stone-800"
                >
                  <span className="inline-flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-kku-600" />
                    ชื่อ-นามสกุลผู้แจ้ง <span className="text-red-600">*</span>
                  </span>
                </label>
                <input
                  id="reporterName"
                  type="text"
                  required
                  minLength={2}
                  autoComplete="name"
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  placeholder="เช่น นายสมชาย ใจดี"
                  className="w-full rounded-xl border border-surface-200 bg-white px-3.5 py-2 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-kku-500"
                />
                <p className="field-error-msg items-center gap-1 text-xs text-red-600">
                  กรุณาระบุชื่อผู้แจ้งซ่อม
                </p>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="reporterEmail"
                  className="block text-xs font-semibold text-stone-800"
                >
                  <span className="inline-flex items-center gap-1">
                    <Mail className="w-3.5 h-3.5 text-kku-600" />
                    อีเมลสำหรับรับแจ้งเตือน{" "}
                    {liffProfile ? (
                      <span className="text-[11px] font-normal text-stone-500">
                        (ไม่บังคับ — ส่งทาง LINE แล้ว)
                      </span>
                    ) : (
                      <span className="text-red-600">*</span>
                    )}
                  </span>
                </label>
                <input
                  id="reporterEmail"
                  type="email"
                  required={!liffProfile}
                  autoComplete="email"
                  value={reporterEmail}
                  onChange={(e) => setReporterEmail(e.target.value)}
                  placeholder="name@kku.ac.th หรืออีเมลของคุณ"
                  className="w-full rounded-xl border border-surface-200 bg-white px-3.5 py-2 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-kku-500"
                />
                <p className="field-error-msg items-center gap-1 text-xs text-red-600">
                  กรุณาระบุอีเมลในรูปแบบที่ถูกต้อง เช่น name@kku.ac.th
                </p>
              </div>
            </div>
          </div>
        )}

        {/* 1. Location (QR Default Card + ปุ่มเปลี่ยนห้องทีหลังได้) */}
        <div className="space-y-1.5">
          <label
            htmlFor="locationId"
            className="block text-sm font-semibold text-stone-800"
          >
            1. สถานที่ / ห้องที่พบปัญหา{" "}
            <span className="text-red-600">*</span>
          </label>

          {selectedLocation && !editingRoom ? (
            <div className="rounded-2xl bg-kku-50 border border-kku-200 p-4 flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-kku-600 text-white flex items-center justify-center shrink-0">
                  <MapPin className="w-5 h-5" />
                </div>
                <div>
                  <span className="inline-flex items-center gap-1 rounded-full bg-white border border-kku-200 px-2 py-0.5 text-[10px] font-bold text-kku-700 mb-1">
                    ✓ เลือกสถานที่จาก QR Code อัตโนมัติ
                  </span>
                  <p className="font-bold text-stone-900 text-base leading-snug">
                    ห้อง {selectedLocation.roomCode} — {selectedLocation.name}
                  </p>
                  <p className="text-xs text-stone-600 mt-0.5">
                    {selectedLocation.building} ชั้น {selectedLocation.floor}
                    {selectedLocation.defaultPriority === "high" && (
                      <span className="ml-1.5 font-semibold text-orange-700">
                        • ★ High Priority
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingRoom(true)}
                className="shrink-0 rounded-full bg-white border border-kku-200 px-3 py-1.5 text-xs font-semibold text-kku-700 hover:bg-kku-100 transition-colors"
              >
                เปลี่ยนห้อง
              </button>
            </div>
          ) : (
            <div className="space-y-2.5 rounded-2xl border border-surface-200 bg-surface-50/70 p-3">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="locationSearch"
                  type="search"
                  value={roomQuery}
                  onChange={(e) => setRoomQuery(e.target.value)}
                  placeholder="ค้นหาเลขห้องหรือชื่อห้อง เช่น 05, มณีเทวา..."
                  aria-label="ค้นหาห้องหรือสถานที่"
                  className="flex-1 rounded-xl border border-surface-200 bg-white px-3 py-2 text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-kku-500"
                />
              </div>

              {/* Zone Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setRoomZoneFilter("all")}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border transition-colors ${
                    roomZoneFilter === "all"
                      ? "bg-kku-600 text-white border-kku-600"
                      : "bg-white text-stone-600 border-surface-200 hover:bg-surface-100"
                  }`}
                >
                  ทั้งหมด ({locations.length})
                </button>
                {ZONE_ORDER.map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setRoomZoneFilter(z)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border transition-colors ${
                      roomZoneFilter === z
                        ? "bg-kku-600 text-white border-kku-600"
                        : "bg-white text-stone-600 border-surface-200 hover:bg-surface-100"
                    }`}
                  >
                    {ZONE_LABELS[z]}
                  </button>
                ))}
              </div>

              {/* Tappable Room Cards (no cramped native <select> popup on mobile) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-0.5">
                {filteredRoomList.map((loc) => {
                  const selected = locationId === loc.id;
                  return (
                    <button
                      key={loc.id}
                      type="button"
                      onClick={() => handleLocationChange(loc.id)}
                      className={`text-left rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition-colors ${
                        selected
                          ? "border-kku-600 bg-kku-50 ring-1 ring-kku-600"
                          : "border-surface-200 bg-white hover:border-kku-300"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="shrink-0 font-mono text-[11px] font-bold text-kku-700 bg-kku-50 border border-kku-200 px-1.5 py-0.5 rounded">
                          {loc.roomCode}
                        </span>
                        <span className="text-xs font-medium text-stone-900 truncate">
                          {loc.name}
                        </span>
                      </div>
                      {loc.defaultPriority === "high" && (
                        <span
                          className="shrink-0 text-[10px] font-bold text-orange-600"
                          title="ห้องสำคัญ (High Priority)"
                        >
                          ★
                        </span>
                      )}
                    </button>
                  );
                })}
                {filteredRoomList.length === 0 && (
                  <p className="col-span-full text-center text-xs text-stone-500 py-4">
                    ไม่พบห้องที่ตรงกับคำค้นหา
                  </p>
                )}
              </div>
            </div>
          )}
          {/* Linked Assets in Selected Room (1-tap quick select) */}
          {locationId && roomAssets.length > 0 && (
            <div className="rounded-2xl bg-surface-50 border border-surface-200 p-3.5 space-y-2.5 mt-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-stone-800">
                  <Cpu className="w-3.5 h-3.5 text-kku-600" />
                  ครุภัณฑ์ที่ผูกอยู่ในห้องนี้ ({roomAssets.length} เครื่อง)
                </span>
                <span className="text-[11px] text-stone-500">
                  แตะเลือกเครื่องที่เสีย (ไม่บังคับ)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-0.5">
                {roomAssets.map((ast) => {
                  const active = selectedAssetId === ast.id;
                  return (
                    <button
                      key={ast.id}
                      type="button"
                      onClick={() => {
                        if (active) {
                          setSelectedAssetId("");
                        } else {
                          setSelectedAssetId(ast.id);
                          setCategory(ast.category);
                          setManualAssetCode("");
                        }
                      }}
                      className={`text-left rounded-xl border px-3 py-2 transition-[border-color,background-color] ${
                        active
                          ? "border-kku-600 bg-kku-50 ring-1 ring-kku-600"
                          : "border-surface-200 bg-white hover:border-kku-300"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-xs font-bold text-stone-900 truncate">
                          {ast.name}
                        </span>
                        {active && (
                          <CheckCircle2 className="w-3.5 h-3.5 text-kku-600 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-stone-500 truncate mt-0.5">
                        {ast.brandModel || "-"}
                      </p>
                      <p className="text-[10px] font-mono text-kku-700 truncate">
                        {ast.assetCode}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* 2. Category + Auto-Routing */}
        <div className="space-y-2">
          <span className="block text-sm font-semibold text-stone-800">
            2. หมวดหมู่งานซ่อม <span className="text-red-600">*</span>
          </span>
          {!editingCategory ? (
            <div className="rounded-xl bg-kku-50/70 border border-kku-200 px-3.5 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Wrench className="w-4 h-4 text-kku-600 shrink-0" />
                <span className="text-sm font-bold text-stone-900 truncate">
                  {REPAIR_CATEGORIES.find((c) => c.id === category)?.label}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setEditingCategory(true)}
                className="shrink-0 rounded-full bg-white border border-kku-200 px-3 py-1 text-xs font-semibold text-kku-700 hover:bg-kku-100 transition-colors"
              >
                เปลี่ยนหมวด
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {REPAIR_CATEGORIES.map((cat) => {
                const selected = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategory(cat.id)}
                    className={`text-left rounded-xl border p-3 transition-[border-color,background-color] ${
                      selected
                        ? "border-kku-600 bg-kku-50/60 ring-1 ring-kku-600"
                        : "border-surface-200 hover:border-stone-300 bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-stone-900">
                        {cat.label}
                      </span>
                      {selected && (
                        <CheckCircle2 className="w-4 h-4 text-kku-600 shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-stone-500 mt-1 line-clamp-2">
                      {cat.examples}
                    </p>
                  </button>
                );
              })}
            </div>
          )}

          {/* Auto-Routing Preview */}
          {autoAssignee && (
            <div className="flex items-center gap-2.5 rounded-xl bg-surface-50 border border-surface-200 px-3.5 py-2.5 text-xs text-stone-700">
              <UserCheck className="w-4 h-4 text-kku-600 shrink-0" />
              <div>
                <span className="text-stone-500">
                  จ่ายงานอัตโนมัติ (Auto-Routing) ไปยัง:{" "}
                </span>
                <strong className="text-stone-900">
                  {autoAssignee.fullName}
                </strong>{" "}
                <span className="text-stone-500">
                  ({autoAssignee.position} • โทร. {autoAssignee.tel})
                </span>
              </div>
            </div>
          )}

          {/* Duplicate Ticket Warning */}
          {duplicateActiveTickets.length > 0 && (
            <div className="rounded-xl bg-amber-50 border border-amber-300 p-3.5 text-xs text-amber-950 space-y-1.5">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                ห้องนี้มีรายการแจ้งซ่อมหมวดเดียวกันที่ยังไม่ปิดงานอยู่แล้ว (
                {duplicateActiveTickets.length} รายการ)
              </p>
              <div className="space-y-1">
                {duplicateActiveTickets.slice(0, 2).map((dup) => (
                  <Link
                    key={dup.id}
                    href={`/tickets/${dup.id}`}
                    className="block rounded-lg bg-white/80 border border-amber-200 px-2.5 py-1.5 hover:bg-white"
                  >
                    <span className="font-mono font-bold text-kku-700">
                      {dup.ticketNo}
                    </span>{" "}
                    — {dup.title}{" "}
                    <span className="text-amber-800 font-semibold">
                      ({STATUS_META[dup.status].label}) → ดูรายละเอียด
                    </span>
                  </Link>
                ))}
              </div>
              <p className="text-[11px] text-amber-800">
                หากเป็นอาการเดียวกันไม่จำเป็นต้องแจ้งซ้ำ แต่หากเป็นคนละจุด/คนละเครื่องสามารถกดส่งต่อได้ครับ
              </p>
            </div>
          )}
        </div>

        {/* 3. Title & Description + Quick Symptom Chips */}
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="title"
              className="block text-sm font-semibold text-stone-800"
            >
              3. หัวข้อปัญหา <span className="text-red-600">*</span>
            </label>
            <div className="flex flex-wrap items-center gap-1.5 pb-1">
              <span className="inline-flex items-center gap-1 text-[11px] text-stone-500">
                <Sparkles className="w-3 h-3 text-kku-600" />
                เลือกอาการด่วน:
              </span>
              {QUICK_SYMPTOMS[category].map((symptom) => (
                <button
                  key={symptom}
                  type="button"
                  onClick={() => setTitle(symptom)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    title === symptom
                      ? "bg-kku-600 text-white border-kku-600"
                      : "bg-surface-50 text-stone-700 border-surface-200 hover:border-kku-400"
                  }`}
                >
                  {symptom}
                </button>
              ))}
            </div>
            <input
              id="title"
              type="text"
              required
              minLength={5}
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="กดเลือกอาการด่วนด้านบน หรือพิมพ์อาการชำรุดโดยย่อ..."
              className="w-full rounded-xl border border-surface-200 px-3.5 py-2.5 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-kku-500"
            />
            <p className="field-error-msg items-center gap-1 text-xs text-red-600">
              กรุณาระบุหัวข้อปัญหาอย่างน้อย 5 ตัวอักษร
            </p>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="description"
              className="block text-sm font-semibold text-stone-800"
            >
              4. รายละเอียดอาการ / ตำแหน่งที่พบ{" "}
              <span className="text-xs font-normal text-stone-500">
                (ไม่บังคับ)
              </span>
            </label>
            <textarea
              id="description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="ระบุตำแหน่งในห้อง หรือช่วงเวลาที่สะดวกให้ช่างเข้าซ่อม..."
              className="w-full rounded-xl border border-surface-200 px-3.5 py-2.5 text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-kku-500"
            />
          </div>
        </div>

        {/* Collapsible Optional Details */}
        <div className="rounded-xl border border-surface-200 bg-surface-50/70 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowOptional((v) => !v)}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-semibold text-stone-800 hover:bg-surface-100/70"
          >
            <span className="inline-flex items-center gap-1.5">
              <Cpu className="w-4 h-4 text-kku-600" />
              รายละเอียดเพิ่มเติม (เลขครุภัณฑ์นอกทะเบียน / ความเร่งด่วน
              {!isGuest ? " / เบอร์โทร" : ""})
              {manualAssetCode && (
                <span className="rounded-full bg-sky-100 text-sky-800 px-2 py-0.5 text-[10px]">
                  ระบุเลขครุภัณฑ์แล้ว
                </span>
              )}
            </span>
            <ChevronDown
              className={`w-4 h-4 text-stone-500 transition-transform ${
                showOptional ? "rotate-180" : ""
              }`}
            />
          </button>

          {showOptional && (
            <div className="px-4 pb-4 pt-2 border-t border-surface-200 space-y-4">
              {!selectedAssetId && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="manualAssetCode"
                    className="block text-xs font-semibold text-stone-800"
                  >
                    หมายเลขครุภัณฑ์นอกทะเบียน (กรณีไม่มีในการ์ดด้านบน) — ไม่บังคับ
                  </label>
                  <input
                    id="manualAssetCode"
                    type="text"
                    value={manualAssetCode}
                    onChange={(e) => setManualAssetCode(e.target.value)}
                    placeholder="พิมพ์หมายเลขครุภัณฑ์ มข. เช่น 7440-001-0012/65"
                    className="w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-xs font-mono text-stone-800"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="priority"
                    className="block text-xs font-semibold text-stone-800"
                  >
                    ระดับความเร่งด่วน
                  </label>
                  <select
                    id="priority"
                    value={priority}
                    onChange={(e) =>
                      setPriority(e.target.value as TicketPriority)
                    }
                    className="w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-xs text-stone-900"
                  >
                    {(["normal", "high", "urgent"] as const).map((p) => (
                      <option key={p} value={p}>
                        {PRIORITY_META[p].label}
                      </option>
                    ))}
                  </select>
                </div>

                {!isGuest && (
                  <div className="space-y-1">
                    <label
                      htmlFor="contactTel"
                      className="block text-xs font-semibold text-stone-800"
                    >
                      เบอร์โทรศัพท์ภายใน / ติดต่อกลับ
                    </label>
                    <input
                      id="contactTel"
                      type="tel"
                      value={contactTel}
                      onChange={(e) => setContactTel(e.target.value)}
                      placeholder="เช่น 42771 หรือ 50400"
                      className="w-full rounded-xl border border-surface-200 bg-white px-3 py-2 text-xs text-stone-900"
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Photos */}
        <div className="space-y-2">
          <span className="block text-sm font-semibold text-stone-800">
            5. แนบรูปถ่ายจุดชำรุด (สูงสุด 4 รูป — ไม่บังคับ)
          </span>
          <div className="flex flex-wrap gap-3">
            {photoFiles.map((p, idx) => (
              <div
                key={p.previewUrl}
                className="relative w-24 h-24 rounded-xl overflow-hidden border border-surface-200"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.previewUrl}
                  alt={`รูปก่อนซ่อม ${idx + 1}`}
                  width={96}
                  height={96}
                  className="w-full h-full object-cover"
                />
                <button
                  type="button"
                  onClick={() => removePhoto(idx)}
                  aria-label="ลบรูปภาพ"
                  className="absolute top-1 right-1 bg-black/65 text-white p-1 rounded-full hover:bg-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}

            {photoFiles.length < 4 && (
              <label className="w-24 h-24 rounded-xl border-2 border-dashed border-surface-200 hover:border-kku-400 bg-surface-50 flex flex-col items-center justify-center gap-1 cursor-pointer text-stone-500 hover:text-kku-600 transition-colors">
                <Camera className="w-5 h-5" />
                <span className="text-[11px] font-medium">เพิ่มรูป</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFilesSelected}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </div>

        {/* Submit */}
        <div className="pt-2 flex items-center justify-end gap-3 border-t border-surface-100">
          {user && (
            <Link
              href="/"
              className="rounded-xl border border-surface-200 px-4 py-2.5 text-sm font-medium text-stone-600 hover:bg-surface-100"
            >
              ยกเลิก
            </Link>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-kku-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-kku-700 disabled:opacity-60 shadow-sm transition-colors"
          >
            <Send className="w-4 h-4" />
            {submitting ? "กำลังส่งใบแจ้งซ่อม…" : "ส่งใบแจ้งซ่อม"}
          </button>
        </div>
      </form>
    </div>
  );

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50 text-sm text-stone-500">
        กำลังโหลดฟอร์มแจ้งซ่อม...
      </div>
    );
  }

  // ถ้า Login แล้วใช้ AppShell ตามปกติ
  if (user) {
    return <AppShell>{formBody}</AppShell>;
  }

  // ถ้ายังไม่ Login (สแกน QR เข้ามา) ใช้ Public Header แบบสะอาด ไม่บังคับ Login
  return (
    <div className="min-h-screen bg-surface-50 pb-10">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-surface-200">
        <div className="max-w-3xl mx-auto px-3 sm:px-4 min-h-[56px] py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-kku-600 text-white flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" />
            </div>
            <div className="leading-tight min-w-0">
              <p className="font-bold text-stone-900 text-sm truncate">
                OAS KKU Repair
              </p>
              <p className="text-[10px] text-stone-500 truncate">
                สำนักบริการวิชาการ มข. • ชั้น 5
              </p>
            </div>
          </div>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-full border border-surface-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-surface-100 whitespace-nowrap shrink-0"
          >
            <LogIn className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">เข้าสู่ระบบเจ้าหน้าที่</span>
            <span className="sm:hidden">เจ้าหน้าที่</span>
          </Link>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-4 py-6">{formBody}</main>
    </div>
  );
}

export default function ReportPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-stone-500">
          กำลังโหลดฟอร์มแจ้งซ่อม...
        </div>
      }
    >
      <ReportFormContent />
    </Suspense>
  );
}
