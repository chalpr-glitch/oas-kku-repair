"use client";

import React from "react";
import Link from "next/link";
import {
  Calendar,
  ChevronRight,
  MapPin,
  Star,
  User,
  Wrench,
} from "lucide-react";
import {
  CATEGORY_MAP,
  formatThaiDateTime,
  PRIORITY_META,
  STATUS_META,
} from "@/lib/constants";
import type { RepairTicket } from "@/types/repair";

export function TicketCard({ ticket }: { ticket: RepairTicket }) {
  const category = CATEGORY_MAP[ticket.category];
  const status = STATUS_META[ticket.status];
  const priority = PRIORITY_META[ticket.priority];

  return (
    <Link
      href={`/tickets/${ticket.id}`}
      className="block bg-white rounded-2xl border border-stone-200/80 p-4 hover:border-stone-300 hover:shadow-xs transition-[border-color,box-shadow]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-xs font-bold text-kku-700 bg-kku-50 border border-kku-200 px-2 py-0.5 rounded">
            {ticket.ticketNo}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-0.5 rounded-full border ${status.badgeClass}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${status.dotClass}`} />
            {status.label}
          </span>
          {ticket.priority !== "normal" && (
            <span
              className={`text-xs font-medium px-2 py-0.5 rounded-full border ${priority.badgeClass}`}
            >
              {priority.label}
            </span>
          )}
        </div>
        <span className="text-xs text-stone-400 inline-flex items-center gap-1">
          <Calendar className="w-3.5 h-3.5" strokeWidth={1.75} />
          {formatThaiDateTime(ticket.createdAt)}
        </span>
      </div>

      <h3 className="font-semibold text-stone-900 text-base mb-1.5 line-clamp-1">
        {ticket.title}
      </h3>

      <p className="text-sm text-stone-600 line-clamp-2 mb-3">
        {ticket.description}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-surface-100 text-xs text-stone-600">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1 font-medium text-stone-800">
            <MapPin className="w-3.5 h-3.5 text-[#222428]" strokeWidth={1.75} />
            ห้อง {ticket.location.roomCode} {ticket.location.name}
          </span>
          <span
            className={`inline-flex items-center rounded px-2 py-0.5 border text-[11px] font-medium ${category.accentClass}`}
          >
            {category.shortLabel}
          </span>
          {(ticket.assetNumber || ticket.asset?.assetCode) && (
            <span className="inline-flex items-center rounded-full bg-[#EDF4FF] border border-[#DBEAFE] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#1E3A8A]">
              ครุภัณฑ์: {ticket.assetNumber || ticket.asset?.assetCode}
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-stone-500">
            <User className="w-3.5 h-3.5" />
            ผู้แจ้ง: {ticket.requester.fullName}
          </span>
          {ticket.assignee && (
            <span className="inline-flex items-center gap-1 text-stone-500">
              <Wrench className="w-3.5 h-3.5" />
              ช่าง: {ticket.assignee.fullName}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          {ticket.rating && (
            <span className="inline-flex items-center gap-0.5 text-amber-600 font-medium">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
              {ticket.rating.score}/5
            </span>
          )}
          <ChevronRight className="w-4 h-4 text-stone-400" />
        </div>
      </div>
    </Link>
  );
}
