"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCheck,
  Package,
  ShoppingCart,
  Star,
  Wrench,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import {
  canUserApproveStep,
  formatThaiDateTime,
  isStockManagerUser,
  isTechnicianUser,
} from "@/lib/constants";
import { fetchTickets } from "@/lib/repository";
import {
  fetchInventory,
  fetchProcurements,
} from "@/lib/phase2-repository";
import { fetchPmSchedules } from "@/lib/phase3-repository";

interface AppNotification {
  id: string;
  title: string;
  subtitle: string;
  href: string;
  kind: "ticket" | "procurement" | "stock" | "pm" | "rating";
  urgent?: boolean;
  timestamp: string;
}

export function NotificationBell() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const storageKey = user
    ? `oas_repair_read_notifs_${user.email.toLowerCase()}`
    : null;

  useEffect(() => {
    if (!storageKey || typeof window === "undefined") return;
    const saved = window.localStorage.getItem(storageKey);
    setReadIds(saved ? (JSON.parse(saved) as string[]) : []);
  }, [storageKey]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (!user) return;
    let active = true;

    const isTech = isTechnicianUser(user);
    const isStock = isStockManagerUser(user);

    Promise.all([
      fetchTickets(),
      fetchProcurements(),
      isStock ? fetchInventory() : Promise.resolve([]),
      isTech ? fetchPmSchedules() : Promise.resolve([]),
    ]).then(([tickets, prs, inv, pms]) => {
      if (!active) return;
      const list: AppNotification[] = [];
      const myEmail = user.email.toLowerCase();

      // 1. งานใหม่ที่จ่ายให้ช่าง (รอรับงาน) หรืออนุมัติจัดซื้อแล้วพร้อมซ่อม
      if (isTech) {
        for (const t of tickets) {
          const isMine =
            t.assignee?.email.toLowerCase() === myEmail ||
            user.roles.includes("admin");
          if (!isMine) continue;

          if (t.status === "assigned" || t.status === "pending") {
            list.push({
              id: `tech-new-${t.id}-${t.updatedAt}`,
              title: `งานซ่อมใหม่รอรับงาน: ${t.ticketNo}`,
              subtitle: `ห้อง ${t.location.roomCode} — ${t.title}`,
              href: `/tickets/${t.id}`,
              kind: "ticket",
              urgent: t.priority !== "normal",
              timestamp: t.createdAt,
            });
          } else if (t.status === "approved_procurement") {
            list.push({
              id: `tech-pr-ok-${t.id}-${t.updatedAt}`,
              title: `อนุมัติจัดซื้อแล้ว พร้อมเข้าซ่อม: ${t.ticketNo}`,
              subtitle: `ห้อง ${t.location.roomCode} — ${t.title}`,
              href: `/tickets/${t.id}`,
              kind: "ticket",
              timestamp: t.updatedAt,
            });
          }
        }
      }

      // 2. ใบขอจัดซื้อ/จัดจ้าง (PR) ที่รออนุมัติในขั้นตอนของบทบาทเรา
      for (const pr of prs) {
        if (canUserApproveStep(user, pr.status)) {
          list.push({
            id: `pr-wait-${pr.id}-${pr.status}`,
            title: `ใบขอจัดหารออนุมัติ: ${pr.prNo}`,
            subtitle: `${pr.roomLabel} • ฿${pr.totalAmount.toLocaleString()}`,
            href: "/procurements",
            kind: "procurement",
            urgent: true,
            timestamp: pr.updatedAt,
          });
        }
      }

      // 3. แจ้งเตือนสต็อกห้อง 015 ต่ำกว่าเกณฑ์ (สำหรับพัสดุ/คลัง/Admin)
      if (isStock) {
        for (const item of inv) {
          if (item.qtyOnHand <= item.minStock) {
            list.push({
              id: `low-stock-${item.id}-${item.qtyOnHand}`,
              title: `สต็อกห้อง 015 ใกล้หมด: ${item.name}`,
              subtitle: `คงเหลือ ${item.qtyOnHand} ${item.unit} (ขั้นต่ำ ${item.minStock})`,
              href: "/inventory",
              kind: "stock",
              urgent: item.qtyOnHand === 0,
              timestamp: item.updatedAt,
            });
          }
        }
      }

      // 4. แผน PM ที่เกินกำหนดหรือใกล้ครบกำหนด (<= 14 วัน)
      if (isTech) {
        const nowMs = Date.now();
        for (const pm of pms) {
          const diffDays = Math.ceil(
            (new Date(pm.nextDueDate).getTime() - nowMs) / 86400000
          );
          if (diffDays <= 14) {
            list.push({
              id: `pm-due-${pm.id}-${pm.nextDueDate}`,
              title:
                diffDays < 0
                  ? `แผน PM เกินกำหนด: ${pm.title}`
                  : `แผน PM ใกล้ครบกำหนด (${diffDays} วัน)`,
              subtitle: `${pm.roomLabel} • กำหนด ${pm.nextDueDate}`,
              href: "/pm",
              kind: "pm",
              urgent: diffDays < 0,
              timestamp: pm.updatedAt,
            });
          }
        }
      }

      // 5. สำหรับผู้แจ้งซ่อม: งานที่ตัวเองแจ้งเสร็จแล้วรอให้คะแนน หรือกำลังซ่อมอยู่
      for (const t of tickets) {
        if (t.requester.email.toLowerCase() !== myEmail) continue;
        if (t.status === "completed" && t.rating === null) {
          list.push({
            id: `rate-${t.id}`,
            title: `ซ่อมเสร็จแล้ว! รอคุณให้คะแนน: ${t.ticketNo}`,
            subtitle: t.title,
            href: `/tickets/${t.id}`,
            kind: "rating",
            timestamp: t.completedAt || t.updatedAt,
          });
        } else if (t.status === "in_progress") {
          list.push({
            id: `progress-${t.id}-${t.updatedAt}`,
            title: `ช่างกำลังดำเนินการซ่อม: ${t.ticketNo}`,
            subtitle: `${t.assignee?.fullName ?? "เจ้าหน้าที่"} กำลังซ่อม ${t.title}`,
            href: `/tickets/${t.id}`,
            kind: "ticket",
            timestamp: t.updatedAt,
          });
        }
      }

      // เรียงตามเวลาล่าสุด
      list.sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );
      setItems(list);
    });

    return () => {
      active = false;
    };
  }, [user, open]);

  const unreadCount = useMemo(
    () => items.filter((i) => !readIds.includes(i.id)).length,
    [items, readIds]
  );

  const persistRead = (next: string[]) => {
    setReadIds(next);
    if (storageKey && typeof window !== "undefined") {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    }
  };

  const markAsRead = (id: string) => {
    if (readIds.includes(id)) return;
    persistRead([...readIds, id]);
  };

  const markAllRead = () => {
    persistRead(Array.from(new Set([...readIds, ...items.map((i) => i.id)])));
  };

  const renderIcon = (kind: AppNotification["kind"]) => {
    if (kind === "procurement")
      return <ShoppingCart className="w-4 h-4 text-purple-600 shrink-0" />;
    if (kind === "stock")
      return <Package className="w-4 h-4 text-amber-600 shrink-0" />;
    if (kind === "pm")
      return <CalendarClock className="w-4 h-4 text-red-600 shrink-0" />;
    if (kind === "rating")
      return (
        <Star className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" />
      );
    return <Wrench className="w-4 h-4 text-kku-600 shrink-0" />;
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`การแจ้งเตือน (${unreadCount} รายการยังไม่อ่าน)`}
        aria-expanded={open}
        className="relative w-10 h-10 rounded-full bg-kku-50 hover:bg-kku-100 text-stone-700 hover:text-kku-800 flex items-center justify-center transition-colors"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-kku-600 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white border border-surface-200 shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-surface-100 flex items-center justify-between bg-surface-50/70">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-stone-900">
                การแจ้งเตือน
              </span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-red-100 text-red-700 px-2 py-0.5 text-[10px] font-bold">
                  ใหม่ {unreadCount}
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-kku-600 hover:text-kku-700"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                อ่านทั้งหมด
              </button>
            )}
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-surface-100">
            {items.length === 0 ? (
              <div className="p-8 text-center text-xs text-stone-500">
                ไม่มีการแจ้งเตือนที่ต้องดำเนินการในขณะนี้
              </div>
            ) : (
              items.map((n) => {
                const isUnread = !readIds.includes(n.id);
                return (
                  <Link
                    key={n.id}
                    href={n.href}
                    onClick={() => {
                      markAsRead(n.id);
                      setOpen(false);
                    }}
                    className={`flex items-start gap-3 px-4 py-3 hover:bg-surface-50 transition-colors ${
                      isUnread ? "bg-kku-50/35" : "bg-white"
                    }`}
                  >
                    <div className="mt-0.5">{renderIcon(n.kind)}</div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-xs leading-snug ${
                            isUnread
                              ? "font-bold text-stone-900"
                              : "font-medium text-stone-700"
                          }`}
                        >
                          {n.title}
                        </p>
                        {isUnread && (
                          <span className="w-2 h-2 rounded-full bg-kku-600 shrink-0 mt-1" />
                        )}
                      </div>
                      <p className="text-[11px] text-stone-500 mt-0.5 line-clamp-2">
                        {n.subtitle}
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[10px] text-stone-400">
                          {formatThaiDateTime(n.timestamp)}
                        </span>
                        {n.urgent && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-red-600">
                            <AlertTriangle className="w-3 h-3" />
                            สำคัญ
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
