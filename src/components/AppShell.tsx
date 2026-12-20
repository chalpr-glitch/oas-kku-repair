"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Building2,
  CalendarClock,
  ChevronDown,
  Clock,
  Cpu,
  Home,
  LayoutGrid,
  LogOut,
  Map,
  MapPin,
  Package,
  PlusCircle,
  QrCode,
  RotateCcw,
  Shield,
  ShoppingCart,
  UserCircle,
  Wrench,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { AlertDialog } from "@/components/AstryxPrimitives";
import { NotificationBell } from "@/components/NotificationBell";
import {
  getRoleLabels,
  isAdminUser,
  isApprover1User,
  isFinanceUser,
  isProcurementUser,
  isStockManagerUser,
  isTechnicianUser,
} from "@/lib/constants";
import { resetDemoData } from "@/lib/repository";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, allUsers, loading, isDemoMode, signInAsDemoUser, logout } =
    useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [opsOpen, setOpsOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const mobileDropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  useEffect(() => {
    setOpsOpen(false);
  }, [pathname]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const insideDesktop = dropdownRef.current?.contains(target) ?? false;
      const insideMobile = mobileDropdownRef.current?.contains(target) ?? false;
      if (!insideDesktop && !insideMobile) {
        setOpsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  if (loading || !user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-50">
        <div className="flex flex-col items-center gap-3">
          <div className="h-9 w-9 rounded-full border-4 border-kku-200 border-t-kku-600 animate-spin" />
          <p className="text-sm text-stone-600">กำลังโหลดข้อมูลระบบ...</p>
        </div>
      </div>
    );
  }

  const isTech = isTechnicianUser(user);
  const isStock = isStockManagerUser(user);
  const isAdmin = isAdminUser(user);
  const isApprover =
    isApprover1User(user) || isProcurementUser(user) || isFinanceUser(user);
  const isStaffOps = isTech || isStock || isApprover || isAdmin;
  const roleLabels = getRoleLabels(user);

  const primaryNav = [
    { href: "/", label: "หน้าหลัก", icon: Home },
    { href: "/report", label: "แจ้งซ่อม", icon: PlusCircle },
    { href: "/track", label: "ติดตามสถานะ", icon: Clock },
    { href: "/profile", label: "โปรไฟล์", icon: UserCircle },
  ];

  const opsMenuItems = [
    {
      href: "/dashboard",
      label: "Executive Dashboard",
      desc: "สรุป KPI, MTTR, กราฟ & Export CSV",
      icon: BarChart3,
    },
    {
      href: "/floor-plan",
      label: "ผังอาคาร 3D ชั้น 5",
      desc: "ดูตำแหน่งห้องและจุดแจ้งซ่อมบนแผนผัง",
      icon: Map,
    },
    ...(isTech
      ? [
          {
            href: "/tech",
            label: "คิวงานช่าง",
            desc: "รับงาน อัปเดตสถานะ และปิดงานซ่อม",
            icon: Wrench,
          },
        ]
      : []),
    ...(isApprover || isTech || isAdmin
      ? [
          {
            href: "/procurements",
            label: "จัดซื้อ / อนุมัติ 3 ระดับ",
            desc: "ติดตามใบ PR และพิมพ์บันทึกข้อความ PDF",
            icon: ShoppingCart,
          },
        ]
      : []),
    ...(isTech || isStock || isAdmin
      ? [
          {
            href: "/inventory",
            label: "คลัง Stock ห้อง 015",
            desc: "ยอดอะไหล่คงเหลือและประวัติเบิก-รับเข้า",
            icon: Package,
          },
          {
            href: "/assets",
            label: "ทะเบียนครุภัณฑ์",
            desc: "ประวัติซ่อมรายเครื่อง (แอร์/คอมฯ/ปริ้นเตอร์)",
            icon: Cpu,
          },
        ]
      : []),
    ...(isTech || isAdmin
      ? [
          {
            href: "/pm",
            label: "แผนบำรุงรักษา (PM)",
            desc: "รอบล้างแอร์ ตรวจ UPS และระบบอาคาร",
            icon: CalendarClock,
          },
          {
            href: "/qr-codes",
            label: "พิมพ์ป้าย QR หน้าห้อง",
            desc: "สร้าง QR Code ประจำทุกห้อง/จุดบนชั้น 5",
            icon: QrCode,
          },
        ]
      : []),
    ...(isAdmin
      ? [
          {
            href: "/admin?tab=locations",
            label: "จัดการห้อง / สถานที่",
            desc: "เพิ่ม-แก้ไขชื่อห้อง โซน ชั้น & ซิงค์ครุภัณฑ์",
            icon: Building2,
          },
          {
            href: "/admin?tab=users",
            label: "จัดการระบบ (Admin)",
            desc: "จัดการบุคลากร สิทธิ์ใช้งาน & LINE/Email",
            icon: Shield,
          },
        ]
      : []),
  ];

  const isOpsRouteActive = opsMenuItems.some((item) => {
    const baseHref = item.href.split("?")[0];
    return pathname.startsWith(baseHref);
  });

  const handleResetDemo = () => {
    setConfirmResetOpen(true);
  };

  const confirmResetDemo = () => {
    resetDemoData();
    window.location.reload();
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] pb-28 md:pb-10">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:rounded-xl focus:bg-kku-700 focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-lg"
      >
        ข้ามไปยังเนื้อหาหลัก
      </a>
      {/* Demo Mode Banner */}
      {isDemoMode && (
        <div className="bg-kku-900 text-kku-50 text-xs print:hidden">
          <div className="max-w-5xl mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-kku-500/30 border border-kku-400/40 px-2 py-0.5 text-[10px] font-semibold text-white">
                DEMO MODE
              </span>
              <span className="hidden sm:inline text-kku-100/90">
                สลับบัญชีทดสอบเพื่อดูสิทธิ์แต่ละบทบาท
              </span>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="demo-switcher" className="sr-only">
                สลับผู้ใช้ทดสอบ
              </label>
              <select
                id="demo-switcher"
                value={user.email}
                onChange={(e) => signInAsDemoUser(e.target.value)}
                className="rounded-full border border-kku-700 bg-kku-800 px-3 py-1 text-xs text-white focus:outline-none focus:ring-2 focus:ring-kku-400"
              >
                {allUsers.map((u) => (
                  <option key={u.email} value={u.email}>
                    {u.fullName} ({getRoleLabels(u).join(", ")})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleResetDemo}
                className="inline-flex items-center gap-1 rounded-full bg-kku-800 hover:bg-kku-700 border border-kku-700 px-2.5 py-1 text-xs font-medium text-kku-100"
                title="รีเซ็ตข้อมูลทดสอบ"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                รีเซ็ต
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clean Modern Location-Style Top Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-surface-200/80 print:hidden">
        <div className="max-w-5xl mx-auto px-3 sm:px-4 h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-5 min-w-0 flex-1">
            {/* Greeting Brand Header (No building address) */}
            <Link
              href="/"
              className="flex items-center gap-2 sm:gap-2.5 min-w-0 group"
            >
              <div className="w-9 h-9 rounded-full bg-[#EDF4FF] text-[#1E3A8A] flex items-center justify-center group-hover:bg-[#DBEAFE] transition-colors shrink-0">
                <Wrench className="w-4 h-4" strokeWidth={1.75} />
              </div>
              <div className="leading-tight min-w-0">
                <p className="font-bold text-[#1E1F24] text-xs sm:text-sm truncate">
                  สวัสดีครับ, {user.firstName || user.fullName}
                </p>
                <p className="font-body text-[10px] sm:text-[11px] text-stone-500 truncate">
                  {pathname === "/"
                    ? "เลือกประเภทงานที่ต้องการแจ้งซ่อม"
                    : "OAS KKU Repair"}
                </p>
              </div>
            </Link>

            {/* Desktop Navigation */}
            <nav className="hidden md:flex items-center gap-1">
              {primaryNav.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? "bg-kku-50 text-kku-700"
                        : "text-stone-600 hover:bg-surface-100 hover:text-stone-900"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </Link>
                );
              })}

              {isStaffOps && (
                <div className="relative" ref={dropdownRef}>
                  <button
                    type="button"
                    onClick={() => setOpsOpen((v) => !v)}
                    aria-expanded={opsOpen}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                      isOpsRouteActive || opsOpen
                        ? "bg-kku-50 text-kku-700"
                        : "text-stone-600 hover:bg-surface-100 hover:text-stone-900"
                    }`}
                  >
                    งานจัดการ
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        opsOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {opsOpen && (
                    <div className="absolute left-0 mt-2 w-72 rounded-2xl bg-white border border-surface-200 shadow-xl p-2 z-50 space-y-0.5">
                      {opsMenuItems.map((item) => {
                        const Icon = item.icon;
                        const active = pathname.startsWith(item.href);
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            className={`flex items-start gap-3 rounded-xl px-3 py-2.5 transition-colors ${
                              active
                                ? "bg-kku-50 text-kku-800"
                                : "hover:bg-surface-50 text-stone-800"
                            }`}
                          >
                            <Icon
                              className={`w-4 h-4 shrink-0 mt-0.5 ${
                                active ? "text-kku-600" : "text-stone-500"
                              }`}
                            />
                            <div>
                              <p className="text-xs font-semibold leading-tight">
                                {item.label}
                              </p>
                              <p className="text-[11px] text-stone-500 mt-0.5">
                                {item.desc}
                              </p>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </nav>
          </div>

          {/* Right Circular Action Buttons */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Mobile Ops Menu Button */}
            {isStaffOps && (
              <div className="relative md:hidden" ref={mobileDropdownRef}>
                <button
                  type="button"
                  onClick={() => setOpsOpen((v) => !v)}
                  aria-label="เมนูงานจัดการ"
                  className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-colors ${
                    isOpsRouteActive || opsOpen
                      ? "bg-[#222428] text-white"
                      : "bg-[#EDF4FF] text-[#1E3A8A]"
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                {opsOpen && (
                  <div className="fixed inset-x-3 top-16 mt-1 rounded-3xl bg-white border border-stone-200 shadow-2xl p-2.5 z-50 space-y-0.5 max-h-[70vh] overflow-y-auto">
                    {opsMenuItems.map((item) => {
                      const Icon = item.icon;
                      const baseHref = item.href.split("?")[0];
                      const active = pathname === baseHref;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setOpsOpen(false)}
                          className={`flex items-start gap-3 rounded-xl px-3 py-2.5 transition-colors ${
                            active
                              ? "bg-kku-50 text-kku-800"
                              : "hover:bg-surface-50 text-stone-800"
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 shrink-0 mt-0.5 ${
                              active ? "text-kku-600" : "text-stone-500"
                            }`}
                          />
                          <div>
                            <p className="text-xs font-semibold leading-tight">
                              {item.label}
                            </p>
                            <p className="text-[11px] text-stone-500 mt-0.5">
                              {item.desc}
                            </p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
            <NotificationBell />
            <Link
              href="/profile"
              className="hidden sm:flex items-center gap-2 rounded-full bg-stone-100 hover:bg-stone-200/80 pl-3 pr-2 py-1.5 transition-colors"
              title="โปรไฟล์ / บัญชีผู้ใช้"
            >
              <div className="text-right leading-tight">
                <p className="text-xs font-semibold text-stone-900">
                  {user.firstName || user.fullName}
                </p>
                <p className="text-[10px] text-stone-600 font-medium">
                  {roleLabels[0]}
                </p>
              </div>
              <div className="w-7 h-7 rounded-full bg-[#222428] text-white flex items-center justify-center">
                <UserCircle className="w-4 h-4" />
              </div>
            </Link>
            <Link
              href="/profile"
              className="sm:hidden w-9 h-9 rounded-full bg-[#222428] text-white flex items-center justify-center shadow-sm"
              aria-label="โปรไฟล์"
            >
              <UserCircle className="w-5 h-5" />
            </Link>

            <button
              type="button"
              onClick={logout}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-surface-100 hover:bg-rose-50 text-stone-600 hover:text-rose-700 flex items-center justify-center transition-colors"
              title="ออกจากระบบ"
              aria-label="ออกจากระบบ"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="flex-1 max-w-5xl w-full mx-auto px-4 py-5">
        {children}
      </main>

      {/* Floating Dark Charcoal (#222428 / #1E1F24) Mobile Bottom Navigation Bar */}
      <nav
        aria-label="เมนูนำทางหลัก"
        className="md:hidden fixed bottom-4 inset-x-4 z-30 max-w-md mx-auto rounded-full bg-[#1E1F24] text-stone-300 shadow-2xl border border-white/10 px-2 py-1.5 print:hidden"
      >
        <div className="grid grid-cols-4 gap-1">
          <Link
            href="/"
            className={`flex flex-col items-center justify-center py-1.5 rounded-full text-[11px] font-semibold transition-colors ${
              pathname === "/"
                ? "bg-white text-[#1E1F24] shadow-sm"
                : "text-stone-300 hover:text-white"
            }`}
          >
            <Home className="w-4 h-4 mb-0.5" />
            หน้าหลัก
          </Link>
          <Link
            href="/report"
            className={`flex flex-col items-center justify-center py-1.5 rounded-full text-[11px] font-semibold transition-colors ${
              pathname.startsWith("/report")
                ? "bg-white text-[#1E1F24] shadow-sm"
                : "text-stone-300 hover:text-white"
            }`}
          >
            <PlusCircle className="w-4 h-4 mb-0.5" />
            แจ้งซ่อม
          </Link>
          <Link
            href="/track"
            className={`flex flex-col items-center justify-center py-1.5 rounded-full text-[11px] font-semibold transition-colors ${
              pathname.startsWith("/track") || pathname.startsWith("/tickets")
                ? "bg-white text-[#1E1F24] shadow-sm"
                : "text-stone-300 hover:text-white"
            }`}
          >
            <Clock className="w-4 h-4 mb-0.5" />
            ติดตาม
          </Link>
          <Link
            href="/profile"
            className={`flex flex-col items-center justify-center py-1.5 rounded-full text-[11px] font-semibold transition-colors ${
              pathname.startsWith("/profile")
                ? "bg-white text-[#1E1F24] shadow-sm"
                : "text-stone-300 hover:text-white"
            }`}
          >
            <UserCircle className="w-4 h-4 mb-0.5" />
            บัญชี
          </Link>
        </div>
      </nav>

      <AlertDialog
        isOpen={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={confirmResetDemo}
        title="รีเซ็ตข้อมูลทดสอบทั้งหมด?"
        description="ข้อมูลใบงาน สต็อก และรายการทดสอบในเบราว์เซอร์นี้จะกลับเป็นค่าเริ่มต้น"
        confirmLabel="รีเซ็ตข้อมูล"
        tone="danger"
      />
    </div>
  );
}
