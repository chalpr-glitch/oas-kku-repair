"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronRight,
  LogIn,
  Mail,
  PlusCircle,
  Search,
  Wrench,
} from "lucide-react";
import {
  CATEGORY_MAP,
  formatThaiDateTime,
  STATUS_META,
} from "@/lib/constants";
import { fetchTickets } from "@/lib/repository";
import type { RepairTicket } from "@/types/repair";

export default function PublicTrackLookupPage() {
  const router = useRouter();
  const [queryText, setQueryText] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<RepairTicket[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = queryText.trim();
    if (!q) return;

    setError(null);
    setResults(null);

    // ถ้าพิมพ์เป็นเลขใบงาน เช่น REP-69-0001 -> พาไปหน้า /track/REP-69-0001 ทันที
    if (/^rep-\d{2}-\d{4}$/i.test(q)) {
      router.push(`/track/${q.toUpperCase()}`);
      return;
    }

    // ถ้าพิมพ์เป็นอีเมล -> ค้นหารายการแจ้งซ่อมของอีเมลนั้น
    if (!q.includes("@")) {
      setError(
        "กรุณาระบุเลขใบงาน (เช่น REP-69-0001) หรืออีเมลที่ใช้แจ้งซ่อม"
      );
      return;
    }

    setSearching(true);
    try {
      const res = await fetch(
        `/api/public-report?email=${encodeURIComponent(q.toLowerCase())}`
      );
      const data = (await res.json()) as {
        ok: boolean;
        mode?: "firebase" | "demo";
        tickets?: RepairTicket[];
      };

      if (data.ok && data.mode === "firebase") {
        setResults(data.tickets ?? []);
      } else {
        // Fallback Demo Mode
        const all = await fetchTickets();
        setResults(
          all.filter(
            (t) => t.requester.email.toLowerCase() === q.toLowerCase()
          )
        );
      }
    } catch {
      setError("ไม่สามารถค้นหาข้อมูลได้ กรุณาลองใหม่อีกครั้ง");
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-50 pb-12">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-surface-200">
        <div className="max-w-3xl mx-auto px-3 sm:px-4 min-h-[56px] py-2 flex items-center justify-between gap-2">
          <Link href="/report" className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-kku-600 text-white flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" />
            </div>
            <div className="leading-tight min-w-0">
              <p className="font-bold text-stone-900 text-sm truncate">
                OAS KKU Repair
              </p>
              <p className="text-[10px] text-stone-500 truncate">
                ติดตามสถานะงานซ่อม
              </p>
            </div>
          </Link>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Link
              href="/report"
              className="inline-flex items-center gap-1 rounded-full bg-kku-600 text-white px-3 py-1.5 text-xs font-semibold hover:bg-kku-700 whitespace-nowrap shrink-0"
            >
              <PlusCircle className="w-3.5 h-3.5 shrink-0" />
              <span>แจ้งซ่อม</span>
              <span className="hidden sm:inline">ใหม่</span>
            </Link>
            <Link
              href="/login"
              aria-label="เข้าสู่ระบบเจ้าหน้าที่"
              className="inline-flex items-center gap-1 rounded-full border border-surface-200 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-surface-100 whitespace-nowrap shrink-0"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">เจ้าหน้าที่</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 py-8 space-y-6">
        <div className="text-center space-y-1.5">
          <h1 className="text-2xl font-bold text-stone-900">
            ตรวจสอบความคืบหน้าใบแจ้งซ่อม
          </h1>
          <p className="text-sm text-stone-600">
            กรอก <strong>เลขใบงาน (REP-69-XXXX)</strong> หรือ{" "}
            <strong>อีเมลที่ใช้แจ้งซ่อม</strong> เพื่อดูสถานะและให้คะแนนประเมินได้โดยไม่ต้องเข้าสู่ระบบ
          </p>
        </div>

        <form
          onSubmit={handleSearch}
          className="bg-white rounded-2xl border border-surface-200 p-5 shadow-sm space-y-3"
        >
          <div className="relative">
            <Search className="w-4 h-4 text-kku-600 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              required
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="เช่น REP-69-0001 หรือ name@kku.ac.th"
              aria-label="เลขใบงานหรืออีเมลที่ใช้แจ้งซ่อม"
              className="w-full rounded-full border border-surface-200 bg-surface-50 pl-10 pr-4 py-3 text-sm text-stone-900 focus:bg-white focus:outline-none focus:ring-2 focus:ring-kku-500"
            />
          </div>
          {error && <p className="text-xs text-red-600 px-2">{error}</p>}
          <button
            type="submit"
            disabled={searching}
            className="w-full rounded-full bg-kku-600 text-white py-2.5 text-sm font-semibold hover:bg-kku-700 disabled:opacity-60"
          >
            {searching ? "กำลังค้นหา…" : "ค้นหาใบแจ้งซ่อม"}
          </button>
        </form>

        {results !== null && (
          <div className="space-y-3">
            <p className="text-xs font-semibold text-stone-600 flex items-center gap-1.5">
              <Mail className="w-3.5 h-3.5 text-kku-600" />
              พบใบแจ้งซ่อม {results.length} รายการ
            </p>
            {results.length === 0 ? (
              <div className="bg-white rounded-2xl border border-surface-200 p-8 text-center text-sm text-stone-500">
                ไม่พบใบแจ้งซ่อมที่ตรงกับอีเมลนี้
              </div>
            ) : (
              results.map((t) => (
                <Link
                  key={t.id}
                  href={`/track/${t.ticketNo}`}
                  className="block bg-white rounded-2xl border border-surface-200 hover:border-kku-300 p-4 shadow-sm transition-colors"
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="font-mono text-xs font-bold text-kku-700 bg-kku-50 border border-kku-200 px-2 py-0.5 rounded">
                      {t.ticketNo}
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                        STATUS_META[t.status].badgeClass
                      }`}
                    >
                      {STATUS_META[t.status].label}
                    </span>
                  </div>
                  <p className="font-bold text-stone-900 text-sm">{t.title}</p>
                  <div className="flex items-center justify-between mt-2 text-xs text-stone-500">
                    <span>
                      ห้อง {t.location.roomCode} •{" "}
                      {CATEGORY_MAP[t.category].shortLabel} •{" "}
                      {formatThaiDateTime(t.createdAt)}
                    </span>
                    <ChevronRight className="w-4 h-4 text-kku-600" />
                  </div>
                </Link>
              ))
            )}
          </div>
        )}
      </main>
    </div>
  );
}
