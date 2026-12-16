"use client";

import React, { useEffect, useState } from "react";
import {
  RequisitionPrintSheet,
  type RequisitionRowItem,
} from "@/components/RequisitionPrintSheet";
import { useAuth } from "@/context/AuthContext";
import { resolveOfficialFullName } from "@/lib/constants";
import { fetchInventory, fetchStockTransactions } from "@/lib/phase2-repository";
import { fetchUsers } from "@/lib/repository";
import { SEED_USERS } from "@/lib/seed-data";
import type { OasUser } from "@/types/repair";

const SAMPLE_ITEMS: RequisitionRowItem[] = [
  {
    sku: "AC-CAP-35UF",
    name: "คาปาซิเตอร์แอร์ 35 uF / 440V",
    qty: 1,
    unit: "ตัว",
    unitPrice: 280,
    note: "ตัวอย่างงานซ่อมแอร์ ห้อง 020",
  },
  {
    sku: "EL-LED-T8",
    name: "หลอดไฟ LED T8 18W (แสงขาว)",
    qty: 4,
    unit: "หลอด",
    unitPrice: 120,
    note: "ตัวอย่างเปลี่ยนหลอดไฟ ห้อง 06",
  },
];

export default function InventoryPrintRequisitionPage() {
  const { user } = useAuth();
  const [users, setUsers] = useState<OasUser[]>(SEED_USERS);
  const [rows, setRows] = useState<RequisitionRowItem[]>(SAMPLE_ITEMS);
  const [isSample, setIsSample] = useState(true);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([fetchInventory(), fetchStockTransactions(), fetchUsers()])
      .then(([inv, txs, userList]) => {
        if (!active) return;
        if (userList.length > 0) setUsers(userList);

        const outTxs = txs.filter((tx) => tx.type === "OUT").slice(0, 8);
        if (outTxs.length > 0) {
          const invMap = new Map(inv.map((i) => [i.id, i]));
          setRows(
            outTxs.map((tx) => {
              const item = invMap.get(tx.itemId);
              return {
                sku: tx.itemSku || item?.sku || tx.itemId,
                name: tx.itemName,
                qty: Math.abs(tx.qty),
                unit: item?.unit || "ชิ้น",
                unitPrice: item?.unitPrice || 0,
                note: tx.ticketId ? `ใบงาน ${tx.ticketId}` : tx.note,
              };
            })
          );
          setIsSample(false);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-stone-500">
        กำลังเตรียมแบบฟอร์มใบเบิกพัสดุ...
      </div>
    );
  }

  const requesterName = resolveOfficialFullName(users, {
    email: user?.email,
    lineUserId: user?.lineUserId,
    fallbackName: user?.fullName || "นายทิวากร กาเจริญ",
  });

  return (
    <RequisitionPrintSheet
      backHref="/inventory"
      backLabel="กลับคลัง Stock ห้อง 015"
      refNo={isSample ? "REQ-SAMPLE" : "REQ-69-0001"}
      dateIso={new Date().toISOString()}
      departmentLabel={
        user?.departmentSub && user.departmentSub !== "-"
          ? user.departmentSub
          : "กองบริหารงานสำนักบริการวิชาการ"
      }
      initialRequesterName={requesterName}
      requesterPosition={user?.position || "เจ้าหน้าที่ซ่อมบำรุง"}
      purposeText="งานซ่อมบำรุงครุภัณฑ์และอาคารสถานที่ สำนักบริการวิชาการ มข."
      items={rows}
      isSample={isSample}
    />
  );
}
