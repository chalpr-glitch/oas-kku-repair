"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cpu,
  LogIn,
  Mail,
  Map,
  MapPin,
  Search,
  Send,
  Sparkles,
  Trash2,
  User,
  UserCheck,
  Wrench,
  X,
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

const CATEGORY_PASTEL_META: Record<
  RepairCategory,
  { card: string; badge: string; iconBg: string }
> = {
  it_computer: {
    card: "bg-[#FDF2F8] border-[#FCE7F3]",
    badge: "bg-white text-[#9D174D] border-[#FCE7F3]",
    iconBg: "bg-white text-[#9D174D]",
  },
  ac: {
    card: "bg-[#EFF6FF] border-[#DBEAFE]",
    badge: "bg-white text-[#1E40AF] border-[#DBEAFE]",
    iconBg: "bg-white text-[#1E40AF]",
  },
  electrical: {
    card: "bg-[#FEFCE8] border-[#FEF08A]",
    badge: "bg-white text-[#854D0E] border-[#FEF08A]",
    iconBg: "bg-white text-[#854D0E]",
  },
  sanitary: {
    card: "bg-[#EFF6FF] border-[#DBEAFE]",
    badge: "bg-white text-[#1D4ED8] border-[#DBEAFE]",
    iconBg: "bg-white text-[#1D4ED8]",
  },
  other: {
    card: "bg-[#FDF2F8] border-[#FCE7F3]",
    badge: "bg-white text-[#831843] border-[#FCE7F3]",
    iconBg: "bg-white text-[#831843]",
  },
};

const TIME_SLOT_OPTIONS = [
  { id: "morning", label: "ช่วงเช้า (09:00 - 12:00)" },
  { id: "afternoon", label: "ช่วงบ่าย (13:00 - 16:30)" },
  { id: "anytime", label: "สะดวกตลอดเวลาทำการ" },
];

const IT_EQUIPMENT_SUBTYPES = [
  "คอมพิวเตอร์ (PC)",
  "โน้ตบุ๊ก",
  "เครื่องพิมพ์",
  "Wi-Fi / LAN",
  "โปรเจคเตอร์ / โสตฯ",
];

const LAST_TARGET_USER_KEY = "oas_repair_last_target_user";

function toLocalIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const QUICK_SYMPTOMS: Record<RepairCategory, string[]> = {
  it_computer: [
    "ต่อ Wi-Fi/LAN ไม่ได้",
    "เครื่องค้าง/เปิดไม่ติด",
    "ปริ้นท์ไม่ออก",
    "โปรเจกเตอร์/เสียงมีปัญหา",
  ],
  ac: [
    "แอร์ไม่เย็น",
    "น้ำหยด",
    "มีเสียงดัง",
    "เปิดไม่ติด",
  ],
  electrical: [
    "หลอดไฟดับ",
    "หลอดไฟกระพริบ",
    "ปลั๊กไฟชำรุด",
    "สวิตช์เสีย",
  ],
  sanitary: [
    "ก๊อกน้ำรั่ว",
    "ท่อตัน",
    "ชักโครกมีปัญหา",
    "ประตู/ลูกบิดชำรุด",
  ],
  other: [
    "ประตู / ลูกบิดชำรุด",
    "โต๊ะ / เก้าอี้ชำรุด",
    "โปรเจกเตอร์ / ระบบเสียงห้องประชุมมีปัญหา",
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
  const { todayIso, tomorrowIso, dateOptions } = useMemo(() => {
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const tIso = toLocalIsoDate(today);
    const tmIso = toLocalIsoDate(tomorrow);
    const formatThaiShort = (d: Date) =>
      d.toLocaleDateString("th-TH", { day: "numeric", month: "short" });
    return {
      todayIso: tIso,
      tomorrowIso: tmIso,
      dateOptions: [
        { id: tIso, title: "วันนี้", fullText: `วันนี้ (${formatThaiShort(today)})` },
        { id: tmIso, title: "พรุ่งนี้", fullText: `พรุ่งนี้ (${formatThaiShort(tomorrow)})` },
      ],
    };
  }, []);

  const [contactTel, setContactTel] = useState("");
  const [preferredDate, setPreferredDate] = useState(todayIso);
  const [preferredTime, setPreferredTime] = useState("");
  const [dateModalOpen, setDateModalOpen] = useState(false);
  const [itScope, setItScope] = useState<"personal" | "shared">("personal");
  const [targetUserName, setTargetUserName] = useState("");
  const [staffSheetOpen, setStaffSheetOpen] = useState(false);
  const [staffQuery, setStaffQuery] = useState("");
  const [roomSheetOpen, setRoomSheetOpen] = useState(false);
  const [equipmentType, setEquipmentType] = useState("");
  const [itAssetNumber, setItAssetNumber] = useState("");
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
    if (!targetUserName) {
      const saved =
        typeof window !== "undefined"
          ? window.localStorage.getItem(LAST_TARGET_USER_KEY)
          : null;
      if (saved) {
        setTargetUserName(saved);
      } else if (user) {
        setTargetUserName(user.fullName);
      }
    }
  }, [user, contactTel, targetUserName]);

  useEffect(() => {
    if (!user && reporterName && !targetUserName) {
      setTargetUserName(reporterName);
    }
  }, [user, reporterName, targetUserName]);

  const filteredStaffList = useMemo(() => {
    const q = staffQuery.trim().toLowerCase();
    if (!q) return allUsers;
    return allUsers.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.position.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    );
  }, [allUsers, staffQuery]);

  const customDateLabel = useMemo(() => {
    if (!preferredDate || preferredDate === todayIso || preferredDate === tomorrowIso) {
      return null;
    }
    const parsed = new Date(`${preferredDate}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return preferredDate;
    return parsed.toLocaleDateString("th-TH", {
      day: "numeric",
      month: "short",
    });
  }, [preferredDate, todayIso, tomorrowIso]);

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
      } else if (user) {
        const userDefaultRoom =
          user.defaultRoomId || user.roomId || user.defaultRoom;
        if (userDefaultRoom) {
          const matchedUserRoom = locs.find(
            (l) => l.id === userDefaultRoom || l.roomCode === userDefaultRoom
          );
          if (matchedUserRoom) {
            setLocationId(matchedUserRoom.id);
            setPriority(matchedUserRoom.defaultPriority);
            setEditingRoom(false);
          }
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
    if (submitting) return;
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
      } else if (manualAssetCode.trim() || itAssetNumber.trim()) {
        const code = (itAssetNumber.trim() || manualAssetCode.trim());
        assetSnapshot = {
          id: `MANUAL-${Date.now()}`,
          assetCode: code,
          name: title.trim(),
          brandModel: "",
        };
      }

      const scheduleNoteParts: string[] = [];
      if (preferredDate) {
        const matchedDate = dateOptions.find((d) => d.id === preferredDate);
        scheduleNoteParts.push(matchedDate ? matchedDate.fullText : preferredDate);
      }
      if (preferredTime) {
        const matchedTime = TIME_SLOT_OPTIONS.find((t) => t.id === preferredTime);
        scheduleNoteParts.push(matchedTime ? matchedTime.label : preferredTime);
      }
      const itMetaParts: string[] = [];
      if (category === "it_computer") {
        itMetaParts.push(
          itScope === "personal" ? "เครื่องประจำตัว" : "อุปกรณ์ส่วนกลาง/ห้องประชุม"
        );
        if (equipmentType) itMetaParts.push(equipmentType);
        if (itScope === "personal" && targetUserName.trim()) {
          itMetaParts.push(`ผู้ใช้งาน: ${targetUserName.trim()}`);
        }
      }
      let finalDescription = description.trim();
      if (itMetaParts.length > 0) {
        finalDescription = `${finalDescription}${finalDescription ? "\n" : ""}[${itMetaParts.join(" • ")}]`;
      }
      if (scheduleNoteParts.length > 0) {
        finalDescription = `${finalDescription}${finalDescription ? "\n" : ""}[เวลาที่สะดวก: ${scheduleNoteParts.join(" • ")}]`;
      }

      const effectiveAssetNumber =
        itAssetNumber.trim() ||
        assetSnapshot?.assetCode ||
        manualAssetCode.trim() ||
        null;

      // กรณีผู้ใช้งานที่ Login แล้ว
      if (user) {
        const { ticket } = await createRepairTicket(
          {
            category,
            title,
            description: finalDescription,
            locationId,
            asset: assetSnapshot,
            ...(category === "it_computer"
              ? {
                  itScope,
                  targetUserName:
                    itScope === "personal"
                      ? targetUserName.trim() || user.fullName
                      : null,
                  equipmentType: equipmentType || null,
                  assetNumber: effectiveAssetNumber,
                }
              : {}),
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
          description: finalDescription.trim(),
          priority,
          asset: assetSnapshot,
          ...(category === "it_computer"
            ? {
                itScope,
                targetUserName:
                  itScope === "personal"
                    ? targetUserName.trim() || reporterName.trim()
                    : null,
                equipmentType: equipmentType || null,
                assetNumber: effectiveAssetNumber,
              }
            : {}),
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
            description: finalDescription,
            locationId,
            asset: assetSnapshot,
            ...(category === "it_computer"
              ? {
                  itScope,
                  targetUserName:
                    itScope === "personal"
                      ? targetUserName.trim() || reporterName.trim()
                      : null,
                  equipmentType: equipmentType || null,
                  assetNumber: effectiveAssetNumber,
                }
              : {}),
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

  const selectedCategoryMeta = REPAIR_CATEGORIES.find((c) => c.id === category);
  const categoryPastel = CATEGORY_PASTEL_META[category];

  const formBody = (
    <div className="max-w-2xl mx-auto space-y-4 sm:space-y-5 pb-32 sm:pb-10">
      {/* Header: Circular back button + centered title */}
      <div className="flex items-center justify-between gap-3">
        <Link
          href={user ? "/" : "/track"}
          className="w-10 h-10 rounded-full border border-stone-200 bg-white text-[#1E1E1E] hover:bg-stone-100 flex items-center justify-center shadow-xs transition-colors shrink-0"
          aria-label={user ? "กลับหน้าหลัก" : "ไปหน้าติดตามสถานะ"}
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div className="text-center min-w-0">
          <h1 className="text-lg sm:text-xl font-bold text-[#1E1E1E] truncate">
            แจ้งซ่อมบำรุงออนไลน์
          </h1>
          <p className="text-[11px] text-stone-500 truncate">
            {isGuest
              ? "สแกนแล้วแจ้งได้ทันที • ส่งสถานะกลับทางอีเมล"
              : "ออกเลขใบงานอัตโนมัติ (REP-69-XXXX)"}
          </p>
        </div>
        <div className="w-10 shrink-0" aria-hidden="true" />
      </div>

      {/* Top Pastel Summary Card: Selected Repair Category */}
      <div
        className={`rounded-3xl border p-4 sm:p-5 transition-colors shadow-xs ${categoryPastel.card}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-xs shrink-0 ${categoryPastel.iconBg}`}
            >
              <Wrench className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold mb-1 ${categoryPastel.badge}`}
              >
                ประเภทงานซ่อมที่เลือก
              </span>
              <p className="font-bold text-[#1E1E1E] text-base leading-snug truncate">
                {selectedCategoryMeta?.label}
              </p>
              <p className="text-xs text-stone-600 mt-0.5 line-clamp-1">
                {selectedCategoryMeta?.examples}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditingCategory((v) => !v)}
            className="shrink-0 rounded-full bg-white/90 hover:bg-white border border-stone-200 px-3.5 py-1.5 text-xs font-semibold text-[#1E1E1E] transition-colors shadow-2xs"
          >
            {editingCategory ? "ซ่อนตัวเลือก" : "เปลี่ยนหมวด"}
          </button>
        </div>

        {editingCategory && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-4 pt-3 border-t border-black/5">
            {REPAIR_CATEGORIES.map((cat) => {
              const selected = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setCategory(cat.id);
                    setEditingCategory(false);
                  }}
                  className={`text-left rounded-2xl border p-3 transition-colors ${
                    selected
                      ? "bg-[#1E1E1E] text-white border-[#1E1E1E] shadow-sm"
                      : "bg-white/90 text-stone-900 border-stone-200/80 hover:bg-white"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-xs sm:text-sm">
                      {cat.label}
                    </span>
                    {selected && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                  </div>
                  <p
                    className={`text-[11px] mt-1 line-clamp-1 ${
                      selected ? "text-stone-300" : "text-stone-500"
                    }`}
                  >
                    {cat.examples}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        {autoAssignee && (
          <div className="mt-3 pt-3 border-t border-black/5 flex items-center gap-2 text-xs text-stone-700">
            <UserCheck className="w-4 h-4 text-[#1E1E1E] shrink-0" />
            <div className="min-w-0">
              <span className="text-stone-600">ผู้รับผิดชอบอัตโนมัติ: </span>
              <strong className="text-[#1E1E1E]">{autoAssignee.fullName}</strong>{" "}
              <span className="text-stone-500 hidden sm:inline">
                ({autoAssignee.position} • โทร. {autoAssignee.tel})
              </span>
            </div>
          </div>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-3xl border border-stone-200/80 p-4 sm:p-6 space-y-4 sm:space-y-5 shadow-xs"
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

        {/* IT / Computer Dynamic Form Section */}
        {category === "it_computer" && (
          <div className="space-y-4">
            {/* Segmented Control: เครื่องประจำตัว vs อุปกรณ์ส่วนกลาง / ห้องประชุม */}
            <div className="space-y-2">
              <span className="block text-sm font-bold text-[#1E1F24]">
                ประเภทการใช้งานอุปกรณ์ไอที
              </span>
              <div
                role="tablist"
                aria-label="ประเภทการใช้งานอุปกรณ์ไอที"
                className="grid grid-cols-2 gap-1 rounded-full bg-[#F3F4F6] p-1 border border-stone-200/80"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={itScope === "personal"}
                  onClick={() => setItScope("personal")}
                  className={`rounded-full px-3 py-2 text-xs font-semibold transition-colors ${
                    itScope === "personal"
                      ? "bg-[#222428] text-white shadow-xs"
                      : "text-stone-600 hover:text-[#1E1F24]"
                  }`}
                >
                  เครื่องประจำตัว
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={itScope === "shared"}
                  onClick={() => setItScope("shared")}
                  className={`rounded-full px-3 py-2 text-xs font-semibold transition-colors ${
                    itScope === "shared"
                      ? "bg-[#222428] text-white shadow-xs"
                      : "text-stone-600 hover:text-[#1E1F24]"
                  }`}
                >
                  อุปกรณ์ส่วนกลาง / ห้องประชุม
                </button>
              </div>
            </div>

            {/* Sub-type Capsules */}
            <div className="space-y-2">
              <span className="block text-xs font-bold text-[#1E1F24]">
                ชนิดอุปกรณ์ย่อย{" "}
                <span className="font-normal text-stone-500">(ไม่บังคับ)</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {IT_EQUIPMENT_SUBTYPES.map((sub) => {
                  const active = equipmentType === sub;
                  return (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setEquipmentType(active ? "" : sub)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? "bg-[#222428] text-white border-[#222428] shadow-2xs"
                          : "bg-[#EDF4FF]/70 text-[#1E3A8A] border-[#DBEAFE] hover:bg-[#EDF4FF]"
                      }`}
                    >
                      {sub}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Personal Device Owner + Optional Asset Number */}
            {itScope === "personal" && (
              <div className="rounded-3xl bg-[#EDF4FF]/75 border border-[#DBEAFE] p-3.5 sm:p-4 space-y-2.5">
                <div className="space-y-1">
                  <span className="block text-xs font-bold text-[#1E3A8A]">
                    ผู้ใช้งาน / เจ้าของเครื่อง (แจ้งแทนเพื่อนร่วมงานได้)
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setStaffQuery("");
                      setStaffSheetOpen(true);
                    }}
                    className="w-full h-10 rounded-full border border-[#DBEAFE] bg-white px-4 text-xs text-stone-900 flex items-center justify-between gap-2 hover:border-[#93C5FD] transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 min-w-0">
                      <User className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0" />
                      <span className="truncate font-medium">
                        {targetUserName || "แตะเพื่อเลือกรายชื่อบุคลากร..."}
                      </span>
                    </span>
                    <span className="shrink-0 text-[11px] font-semibold text-[#1E3A8A]">
                      เปลี่ยน
                    </span>
                  </button>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="itAssetNumber"
                    className="block text-xs font-bold text-[#1E3A8A]"
                  >
                    เลขครุภัณฑ์ / รหัสเครื่อง{" "}
                    <span className="font-normal text-stone-500">
                      (ไม่บังคับ)
                    </span>
                  </label>
                  <input
                    id="itAssetNumber"
                    type="text"
                    value={itAssetNumber}
                    onChange={(e) => setItAssetNumber(e.target.value)}
                    placeholder="เช่น 7440-001-0012/65"
                    className="w-full h-10 rounded-full border border-[#DBEAFE] bg-white px-4 text-xs font-mono text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#222428]"
                  />
                  {assets.some((a) => a.category === "it_computer") && (
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      {assets
                        .filter(
                          (a) =>
                            a.category === "it_computer" &&
                            (!locationId || a.locationId === locationId)
                        )
                        .slice(0, 4)
                        .map((a) => {
                          const picked = itAssetNumber === a.assetCode;
                          return (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => {
                                if (picked) {
                                  setItAssetNumber("");
                                  setSelectedAssetId("");
                                } else {
                                  setItAssetNumber(a.assetCode);
                                  setSelectedAssetId(a.id);
                                }
                              }}
                              className={`rounded-full border px-2.5 py-1 text-[10px] font-mono font-semibold transition-colors ${
                                picked
                                  ? "bg-[#222428] text-white border-[#222428]"
                                  : "bg-white text-[#1E3A8A] border-[#DBEAFE] hover:bg-stone-50"
                              }`}
                            >
                              {a.assetCode} • {a.name}
                            </button>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 1. Location (Warm Cream-Yellow Compact Card + Searchable Bottom Sheet Trigger) */}
        <div className="space-y-1.5">
          <span className="block text-xs sm:text-sm font-bold text-[#1E1F24]">
            1. สถานที่ / ห้องที่พบปัญหา{" "}
            <span className="text-red-600">*</span>
          </span>

          {selectedLocation ? (
            <div className="rounded-3xl bg-[#FDF7DF] border border-[#FEF08A] p-3.5 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-2xl bg-[#222428] text-white flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-[#1E1F24] text-xs sm:text-sm leading-snug truncate">
                    ห้อง {selectedLocation.roomCode} — {selectedLocation.name}
                  </p>
                  <p className="text-[11px] text-stone-600 truncate">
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
                onClick={() => {
                  setRoomQuery("");
                  setRoomSheetOpen(true);
                }}
                className="shrink-0 rounded-full bg-white border border-[#FEF08A] px-3 py-1.5 text-xs font-semibold text-[#1E1F24] hover:bg-stone-50 transition-colors"
              >
                เปลี่ยนห้อง
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setRoomQuery("");
                setRoomSheetOpen(true);
              }}
              className="w-full h-11 rounded-full border border-[#FEF08A] bg-[#FDF7DF]/80 hover:bg-[#FDF7DF] px-4 text-xs text-[#854D0E] font-semibold flex items-center justify-between gap-2 transition-colors"
            >
              <span className="inline-flex items-center gap-2 truncate">
                <MapPin className="w-4 h-4 text-[#222428] shrink-0" />
                <span>แตะเพื่อค้นหาและเลือกห้อง / สถานที่...</span>
              </span>
              <ChevronDown className="w-4 h-4 shrink-0" />
            </button>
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

        {/* 2. Duplicate Ticket Warning (Category is summarized in top pastel card) */}
        {duplicateActiveTickets.length > 0 && (
          <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3.5 text-xs text-amber-950 space-y-1.5">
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
                  className="block rounded-xl bg-white/80 border border-amber-200 px-2.5 py-1.5 hover:bg-white"
                >
                  <span className="font-mono font-bold text-[#1E1E1E]">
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

        {/* 2. Quick Date Pills (Single Compact Row <= 40px) & Select Time */}
        <div className="space-y-2.5">
          <div className="space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#1E1F24]">
              <Calendar className="w-3.5 h-3.5 text-stone-600" />
              2. วันที่สะดวกให้ช่างเข้าซ่อม{" "}
              <span className="text-[11px] font-normal text-stone-500">
                (ไม่บังคับ)
              </span>
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {dateOptions.map((d) => {
                const active = preferredDate === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setPreferredDate(d.id)}
                    className={`h-9 rounded-full px-3 text-xs font-semibold transition-colors flex items-center justify-center ${
                      active
                        ? "bg-[#222428] text-white shadow-xs"
                        : "bg-[#F3F4F6] text-stone-700 hover:bg-stone-200"
                    }`}
                  >
                    {d.title}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setDateModalOpen(true)}
                className={`h-9 rounded-full px-2.5 text-xs font-semibold transition-colors inline-flex items-center justify-center gap-1 truncate ${
                  customDateLabel
                    ? "bg-[#222428] text-white shadow-xs"
                    : "bg-[#F3F4F6] text-stone-700 hover:bg-stone-200"
                }`}
              >
                <Calendar className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {customDateLabel || "เลือกวันอื่น"}
                </span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#1E1F24]">
              <Clock className="w-3.5 h-3.5 text-stone-600" />
              ช่วงเวลาที่สะดวก{" "}
              <span className="text-[11px] font-normal text-stone-500">
                (ไม่บังคับ)
              </span>
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {TIME_SLOT_OPTIONS.map((slot) => {
                const active = preferredTime === slot.id;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setPreferredTime(active ? "" : slot.id)}
                    className={`h-9 rounded-full px-3.5 text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[#222428] text-white shadow-xs"
                        : "bg-[#F3F4F6] text-stone-700 hover:bg-stone-200"
                    }`}
                  >
                    {slot.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* 3. Title & Description + Quick Symptom Chips */}
        <div className="space-y-3">
          <div className="space-y-1.5">
            <label
              htmlFor="title"
              className="block text-xs sm:text-sm font-bold text-[#1E1F24]"
            >
              3. หัวข้อปัญหา <span className="text-red-600">*</span>
            </label>
            <input
              id="title"
              type="text"
              required
              minLength={5}
              maxLength={140}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="พิมพ์อาการชำรุดโดยย่อ หรือแตะเลือกอาการยอดฮิตด้านล่าง..."
              className="w-full rounded-2xl border border-stone-200 bg-stone-50/50 px-4 py-2.5 text-sm text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#222428]"
            />
            <p className="field-error-msg items-center gap-1 text-xs text-red-600">
              กรุณาระบุหัวข้อปัญหาอย่างน้อย 5 ตัวอักษร
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-500">
                <Sparkles className="w-3 h-3 text-[#222428]" />
                อาการยอดฮิต:
              </span>
              {QUICK_SYMPTOMS[category].map((symptom) => {
                const active = title === symptom || description.includes(symptom);
                return (
                  <button
                    key={symptom}
                    type="button"
                    onClick={() => {
                      setTitle(symptom);
                      setDescription((prev) => {
                        const trimmed = prev.trim();
                        if (!trimmed) return symptom;
                        if (trimmed.includes(symptom)) return prev;
                        return `${trimmed} • ${symptom}`;
                      });
                    }}
                    className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors ${
                      active
                        ? "bg-[#222428] text-white border-[#222428]"
                        : "bg-[#F3F4F6] text-stone-700 border-stone-200 hover:bg-stone-200"
                    }`}
                  >
                    {symptom}
                  </button>
                );
              })}
            </div>
            <label
              htmlFor="description"
              className="block text-xs sm:text-sm font-bold text-[#1E1F24]"
            >
              4. รายละเอียดอาการ / ตำแหน่งที่พบ{" "}
              <span className="text-[11px] font-normal text-stone-500">
                (ไม่บังคับ)
              </span>
            </label>
            <textarea
              id="description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="ระบุตำแหน่งในห้อง หรือรายละเอียดเพิ่มเติม..."
              className="w-full rounded-2xl border border-stone-200 bg-stone-50/50 px-4 py-2.5 text-sm text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#222428]"
            />
          </div>
        </div>

        {/* Collapsible Optional Details: + เพิ่มรายละเอียดเพิ่มเติม */}
        <div className="rounded-3xl border border-stone-200 bg-[#F3F4F6]/60 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowOptional((v) => !v)}
            className="w-full px-4 py-3.5 flex items-center justify-between text-xs sm:text-sm font-semibold text-[#1E1F24] hover:bg-[#F3F4F6] transition-colors"
          >
            <span className="inline-flex items-center gap-2 flex-wrap">
              <span className="w-6 h-6 rounded-full bg-[#222428] text-white text-xs font-bold inline-flex items-center justify-center shrink-0">
                {showOptional ? "−" : "+"}
              </span>
              <span>เพิ่มรายละเอียดเพิ่มเติม</span>
              <span className="text-[11px] font-normal text-stone-500">
                (แนบรูปภาพ / เลขครุภัณฑ์ / แผนผังห้อง)
              </span>
              {photoFiles.length > 0 && (
                <span className="rounded-full bg-[#EDF4FF] text-[#1E3A8A] border border-[#DBEAFE] px-2 py-0.5 text-[10px] font-bold">
                  {photoFiles.length} รูป
                </span>
              )}
              {manualAssetCode && (
                <span className="rounded-full bg-[#FDF7DF] text-[#854D0E] border border-[#FEF08A] px-2 py-0.5 text-[10px] font-bold">
                  ระบุเลขครุภัณฑ์แล้ว
                </span>
              )}
            </span>
            <ChevronDown
              className={`w-4 h-4 text-stone-500 transition-transform shrink-0 ${
                showOptional ? "rotate-180" : ""
              }`}
            />
          </button>

          {showOptional && (
            <div className="px-4 pb-4 pt-3 border-t border-stone-200/80 space-y-4 bg-white/70">
              {/* Photos (Moved into Collapsible Optional Section) */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-[#1E1F24]">
                  แนบรูปถ่ายจุดชำรุด (สูงสุด 4 รูป — ไม่บังคับ)
                </span>
                <div className="flex flex-wrap gap-3">
                  {photoFiles.map((p, idx) => (
                    <div
                      key={p.previewUrl}
                      className="relative w-20 h-20 rounded-2xl overflow-hidden border border-stone-200"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={p.previewUrl}
                        alt={`รูปก่อนซ่อม ${idx + 1}`}
                        width={80}
                        height={80}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => removePhoto(idx)}
                        aria-label="ลบรูปภาพ"
                        className="absolute top-1 right-1 bg-black/65 text-white p-1 rounded-full hover:bg-red-600"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}

                  {photoFiles.length < 4 && (
                    <label className="w-20 h-20 rounded-2xl border-2 border-dashed border-stone-300 hover:border-[#222428] bg-stone-50 flex flex-col items-center justify-center gap-1 cursor-pointer text-stone-500 hover:text-[#1E1F24] transition-colors">
                      <Camera className="w-4 h-4" />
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
                    className="w-full rounded-2xl border border-stone-200 bg-white px-3.5 py-2 text-xs font-mono text-stone-800"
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
                    className="w-full rounded-2xl border border-stone-200 bg-white px-3.5 py-2 text-xs text-stone-900"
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
                      className="w-full rounded-2xl border border-stone-200 bg-white px-3.5 py-2 text-xs text-stone-900"
                    />
                  </div>
                )}
              </div>

              <div className="pt-1">
                <Link
                  href="/floor-plan"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#EDF4FF] border border-[#DBEAFE] px-3.5 py-1.5 text-xs font-semibold text-[#1E3A8A] hover:opacity-90 transition-opacity"
                >
                  <Map className="w-3.5 h-3.5" />
                  เปิดดูแผนผังห้อง 3D ชั้น 5
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* Submit */}
        <div className="pt-3 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 border-t border-stone-100">
          {user && (
            <Link
              href="/"
              className="rounded-full border border-stone-200 px-5 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-100 text-center transition-colors"
            >
              ยกเลิก
            </Link>
          )}
          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#222428] px-6 py-3.5 text-sm sm:text-base font-bold text-white hover:bg-[#1E1F24] disabled:opacity-60 disabled:cursor-not-allowed shadow-md transition-colors"
          >
            <Send className="w-4 h-4" />
            {submitting ? "กำลังส่งข้อมูล..." : "ยืนยันแจ้งซ่อม"}
          </button>
        </div>
      </form>

      {/* Searchable Bottom Sheet: Staff Picker */}
      {staffSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-end sm:items-center sm:justify-center"
          onClick={() => setStaffSheetOpen(false)}
        >
          <div
            className="w-full sm:max-w-md h-[65vh] sm:h-auto sm:max-h-[75vh] bg-white rounded-t-[28px] sm:rounded-[28px] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-2.5 pb-2 px-4 border-b border-stone-100 space-y-2.5">
              <div className="w-10 h-1 rounded-full bg-stone-300 mx-auto sm:hidden" />
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#1E1F24]">
                  เลือกรายชื่อผู้ใช้งาน / เจ้าของเครื่อง
                </h2>
                <button
                  type="button"
                  onClick={() => setStaffSheetOpen(false)}
                  aria-label="ปิดหน้าต่างเลือกรายชื่อ"
                  className="w-8 h-8 rounded-full bg-[#F3F4F6] text-stone-600 flex items-center justify-center hover:bg-stone-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  autoFocus
                  value={staffQuery}
                  onChange={(e) => setStaffQuery(e.target.value)}
                  placeholder="พิมพ์ชื่อ, ตำแหน่ง หรืออีเมล เพื่อค้นหา..."
                  className="w-full rounded-full border border-stone-200 bg-[#F3F4F6]/70 pl-10 pr-4 py-2 text-xs text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#222428]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {filteredStaffList.map((u) => {
                const active = targetUserName === u.fullName;
                return (
                  <button
                    key={u.email}
                    type="button"
                    onClick={() => {
                      setTargetUserName(u.fullName);
                      if (typeof window !== "undefined") {
                        window.localStorage.setItem(LAST_TARGET_USER_KEY, u.fullName);
                      }
                      const roomRef = u.defaultRoomId || u.roomId || u.defaultRoom;
                      if (roomRef) {
                        const matchedRoom = locations.find(
                          (l) => l.id === roomRef || l.roomCode === roomRef
                        );
                        if (matchedRoom) {
                          handleLocationChange(matchedRoom.id);
                        }
                      }
                      setStaffSheetOpen(false);
                    }}
                    className={`w-full text-left rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                      active
                        ? "bg-[#222428] text-white"
                        : "bg-[#F3F4F6]/50 hover:bg-[#EDF4FF] text-[#1E1F24]"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{u.fullName}</p>
                      <p
                        className={`text-[11px] truncate ${
                          active ? "text-stone-300" : "text-stone-500"
                        }`}
                      >
                        {u.position}
                      </p>
                    </div>
                    {active && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}

              {staffQuery.trim().length >= 2 && filteredStaffList.length === 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const custom = staffQuery.trim();
                    setTargetUserName(custom);
                    if (typeof window !== "undefined") {
                      window.localStorage.setItem(LAST_TARGET_USER_KEY, custom);
                    }
                    setStaffSheetOpen(false);
                  }}
                  className="w-full rounded-2xl bg-[#EDF4FF] border border-[#DBEAFE] px-4 py-3 text-xs font-semibold text-[#1E3A8A] text-left"
                >
                  ใช้ชื่อ &ldquo;{staffQuery.trim()}&rdquo; เป็นผู้ใช้งานเครื่อง
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Searchable Bottom Sheet: Room / Location Picker */}
      {roomSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-end sm:items-center sm:justify-center"
          onClick={() => setRoomSheetOpen(false)}
        >
          <div
            className="w-full sm:max-w-md h-[65vh] sm:h-auto sm:max-h-[75vh] bg-white rounded-t-[28px] sm:rounded-[28px] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="pt-2.5 pb-2.5 px-4 border-b border-stone-100 space-y-2.5">
              <div className="w-10 h-1 rounded-full bg-stone-300 mx-auto sm:hidden" />
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[#1E1F24]">
                  เลือกห้อง / สถานที่ที่พบปัญหา
                </h2>
                <button
                  type="button"
                  onClick={() => setRoomSheetOpen(false)}
                  aria-label="ปิดหน้าต่างเลือกห้อง"
                  className="w-8 h-8 rounded-full bg-[#F3F4F6] text-stone-600 flex items-center justify-center hover:bg-stone-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="relative">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  autoFocus
                  value={roomQuery}
                  onChange={(e) => setRoomQuery(e.target.value)}
                  placeholder="ค้นหาเลขห้องหรือชื่อห้อง เช่น 05, มณีเทวา..."
                  className="w-full rounded-full border border-stone-200 bg-[#F3F4F6]/70 pl-10 pr-4 py-2 text-xs text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#222428]"
                />
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setRoomZoneFilter("all")}
                  className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border transition-colors ${
                    roomZoneFilter === "all"
                      ? "bg-[#222428] text-white border-[#222428]"
                      : "bg-white text-stone-600 border-stone-200"
                  }`}
                >
                  ทั้งหมด ({locations.length})
                </button>
                {ZONE_ORDER.map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setRoomZoneFilter(z)}
                    className={`px-3 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap border transition-colors ${
                      roomZoneFilter === z
                        ? "bg-[#222428] text-white border-[#222428]"
                        : "bg-white text-stone-600 border-stone-200"
                    }`}
                  >
                    {ZONE_LABELS[z]}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {filteredRoomList.map((loc) => {
                const selected = locationId === loc.id;
                return (
                  <button
                    key={loc.id}
                    type="button"
                    onClick={() => {
                      handleLocationChange(loc.id);
                      setRoomSheetOpen(false);
                    }}
                    className={`w-full text-left rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                      selected
                        ? "bg-[#222428] text-white"
                        : "bg-[#F3F4F6]/50 hover:bg-[#FDF7DF] text-[#1E1F24]"
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`shrink-0 font-mono text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                          selected
                            ? "bg-white/15 text-white border-white/20"
                            : "bg-[#FDF7DF] text-[#854D0E] border-[#FEF08A]"
                        }`}
                      >
                        {loc.roomCode}
                      </span>
                      <span className="text-xs font-medium truncate">
                        {loc.name}
                      </span>
                    </div>
                    {loc.defaultPriority === "high" && (
                      <span
                        className={`shrink-0 text-[10px] font-bold ${
                          selected ? "text-amber-300" : "text-orange-600"
                        }`}
                      >
                        ★
                      </span>
                    )}
                  </button>
                );
              })}
              {filteredRoomList.length === 0 && (
                <p className="text-center text-xs text-stone-500 py-6">
                  ไม่พบห้องที่ตรงกับคำค้นหา
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Custom Date Picker Bottom Sheet / Modal */}
      {dateModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[1px] flex items-end sm:items-center sm:justify-center"
          onClick={() => setDateModalOpen(false)}
        >
          <div
            className="w-full sm:max-w-sm bg-white rounded-t-[28px] sm:rounded-[28px] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-stone-300 mx-auto sm:hidden" />
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-[#1E1F24]">
                เลือกวันที่สะดวกให้ช่างเข้าซ่อม
              </h2>
              <button
                type="button"
                onClick={() => setDateModalOpen(false)}
                aria-label="ปิดหน้าต่างเลือกวันที่"
                className="w-8 h-8 rounded-full bg-[#F3F4F6] text-stone-600 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="date"
              min={todayIso}
              value={preferredDate || todayIso}
              onChange={(e) => {
                if (e.target.value) {
                  setPreferredDate(e.target.value);
                  setDateModalOpen(false);
                }
              }}
              className="w-full rounded-2xl border border-stone-200 bg-[#F3F4F6]/60 px-4 py-3 text-sm text-[#1E1F24] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#222428]"
            />
            <button
              type="button"
              onClick={() => setDateModalOpen(false)}
              className="w-full rounded-full bg-[#222428] text-white py-2.5 text-xs font-semibold"
            >
              ตกลง
            </button>
          </div>
        </div>
      )}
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
    <div className="min-h-screen bg-[#FAFAFA] pb-14">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-stone-200">
        <div className="max-w-3xl mx-auto px-3 sm:px-4 min-h-[56px] py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-full bg-[#1E1E1E] text-white flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" />
            </div>
            <div className="leading-tight min-w-0">
              <p className="font-bold text-[#1E1E1E] text-sm truncate">
                OAS KKU Repair
              </p>
              <p className="text-[10px] text-stone-500 truncate">
                สำนักบริการวิชาการ มข. • ชั้น 5
              </p>
            </div>
          </div>
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 rounded-full border border-stone-200 px-3.5 py-1.5 text-xs font-semibold text-[#1E1E1E] hover:bg-stone-100 whitespace-nowrap shrink-0"
          >
            <LogIn className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">เข้าสู่ระบบเจ้าหน้าที่</span>
            <span className="sm:hidden">เจ้าหน้าที่</span>
          </Link>
        </div>
      </header>
      <main className="max-w-3xl mx-auto px-4 py-6">{formBody}</main>
      <footer className="max-w-3xl mx-auto px-4 pt-2 pb-6 text-center text-[11px] text-stone-500 font-body">
        ข้อมูลที่ใช้แจ้งซ่อมจะถูกจัดเก็บเพื่อการซ่อมบำรุงและแจ้งเตือนสถานะเท่านั้น •{" "}
        <a
          href="https://pdpa.kku.ac.th"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-[#1E1F24]"
        >
          นโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA มข.)
        </a>
      </footer>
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
