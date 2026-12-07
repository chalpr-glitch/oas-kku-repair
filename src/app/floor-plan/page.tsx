"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Building2, Map, PlusCircle } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { InteractiveFloorPlan } from "@/components/InteractiveFloorPlan";
import { useAuth } from "@/context/AuthContext";
import { isAdminUser } from "@/lib/constants";
import { fetchLocations, fetchTickets } from "@/lib/repository";
import type { OasLocation, RepairTicket } from "@/types/repair";

function FloorPlanContent() {
  const searchParams = useSearchParams();
  const initialAssetId = searchParams.get("asset");
  const { user } = useAuth();
  const [locations, setLocations] = useState<OasLocation[]>([]);
  const [tickets, setTickets] = useState<RepairTicket[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetchLocations(), fetchTickets()])
      .then(([locs, tks]) => {
        setLocations(locs);
        setTickets(tks);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-stone-900 flex items-center gap-2">
              <Map className="w-6 h-6 text-kku-600" />
              ผังสถานะงานซ่อม ชั้น 5 (Interactive Floor Plan)
            </h1>
            <p className="text-sm text-stone-600 mt-0.5">
              อาคารพิมล กลกิจ ชั้น 5 — แสดงจุดสถานะงานซ่อมแบบ Real-time และคลิกเลือกห้องเพื่อแจ้งซ่อมได้ทันที
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            {isAdminUser(user) && (
              <Link
                href="/admin?tab=locations"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-surface-200 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-surface-100"
              >
                <Building2 className="w-4 h-4 text-kku-600" />
                จัดการห้อง / แก้ชื่อห้อง
              </Link>
            )}
            <Link
              href="/report"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-kku-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-kku-700 shadow-sm"
            >
              <PlusCircle className="w-4 h-4" />
              แจ้งซ่อมใหม่
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start animate-pulse">
            <div className="lg:col-span-2 bg-white rounded-2xl border border-surface-200 h-[460px]" />
            <div className="bg-white rounded-2xl border border-surface-200 h-[460px] p-4 space-y-3">
              <div className="h-5 w-24 bg-surface-200 rounded" />
              <div className="h-6 w-2/3 bg-surface-100 rounded" />
              <div className="h-10 w-full bg-surface-200 rounded-xl" />
              <div className="h-28 w-full bg-surface-100 rounded-xl" />
            </div>
          </div>
        ) : (
          <InteractiveFloorPlan
            locations={locations}
            tickets={tickets}
            initialAssetId={initialAssetId}
          />
        )}
      </div>
    </AppShell>
  );
}

export default function FloorPlanPage() {
  return (
    <Suspense
      fallback={
        <AppShell>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start animate-pulse">
            <div className="lg:col-span-2 bg-white rounded-2xl border border-surface-200 h-[460px]" />
            <div className="bg-white rounded-2xl border border-surface-200 h-[460px]" />
          </div>
        </AppShell>
      }
    >
      <FloorPlanContent />
    </Suspense>
  );
}
