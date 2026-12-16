"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  RequisitionPrintSheet,
  type RequisitionRowItem,
} from "@/components/RequisitionPrintSheet";
import { resolveOfficialFullName } from "@/lib/constants";
import { fetchInventory } from "@/lib/phase2-repository";
import { fetchTicketById, fetchUsers } from "@/lib/repository";
import { SEED_USERS } from "@/lib/seed-data";
import type { InventoryItem, OasUser, RepairTicket } from "@/types/repair";

export default function TicketPrintRequisitionPage() {
  const params = useParams<{ id: string }>();
  const [ticket, setTicket] = useState<RepairTicket | null>(null);
  const [users, setUsers] = useState<OasUser[]>(SEED_USERS);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!params?.id) return;
    let active = true;
    Promise.all([
      fetchTicketById(params.id),
      fetchUsers(),
      fetchInventory(),
    ])
      .then(([t, u, inv]) => {
        if (!active) return;
        setTicket(t);
        if (u.length > 0) setUsers(u);
        setInventory(inv);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params?.id]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-stone-500">
        กำลังเตรียมใบเบิกพัสดุ...
      </div>
    );
  }

  if (!ticket) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-stone-700 font-medium">ไม่พบข้อมูลใบแจ้งซ่อมนี้</p>
        <Link
          href="/"
          className="text-sm text-kku-600 font-semibold hover:underline"
        >
          ← กลับหน้าหลัก
        </Link>
      </div>
    );
  }

  const invMap = new Map(inventory.map((i) => [i.id, i]));
  const hasUsedParts = ticket.usedParts && ticket.usedParts.length > 0;

  const items: RequisitionRowItem[] = hasUsedParts
    ? ticket.usedParts.map((p) => {
        const inv = invMap.get(p.itemId);
        return {
          sku: inv?.sku || p.itemId,
          name: p.name,
          qty: p.qty,
          unit: p.unit,
          unitPrice: p.unitPrice,
          note: ticket.ticketNo,
        };
      })
    : [
        {
          sku: "-",
          name: `อะไหล่ซ่อมบำรุง: ${ticket.title}`,
          qty: 1,
          unit: "ชุด",
          unitPrice: 0,
          note: `ตัวอย่าง (${ticket.ticketNo})`,
        },
      ];

  const requesterName = resolveOfficialFullName(users, {
    email: ticket.assignee?.email || ticket.requester.email,
    lineUserId: ticket.assignee?.lineUserId || ticket.requester.lineUserId,
    fallbackName: ticket.assignee?.fullName || ticket.requester.fullName,
  });

  return (
    <RequisitionPrintSheet
      backHref={`/tickets/${ticket.id}`}
      backLabel={`กลับใบงาน ${ticket.ticketNo}`}
      refNo={ticket.ticketNo}
      dateIso={ticket.createdAt}
      departmentLabel={
        ticket.requester.departmentSub && ticket.requester.departmentSub !== "-"
          ? ticket.requester.departmentSub
          : ticket.requester.departmentMain || "กองบริหารงานสำนักบริการวิชาการ"
      }
      initialRequesterName={requesterName}
      purposeText={`ซ่อมบำรุง ห้อง ${ticket.location.roomCode} ${ticket.location.name} (${ticket.title} อ้างอิง ${ticket.ticketNo})`}
      items={items}
      isSample={!hasUsedParts}
    />
  );
}
