import rawUsers from "../../seed-users.json";
import rawLocations from "../../seed-locations.json";
import type {
  OasLocation,
  OasUser,
  RepairTicket,
  TicketLog,
} from "@/types/repair";

export const SEED_USERS: OasUser[] = rawUsers as OasUser[];
export const SEED_LOCATIONS: OasLocation[] = rawLocations as OasLocation[];

export function createInitialDemoTickets(): {
  tickets: RepairTicket[];
  logs: Record<string, TicketLog[]>;
  lastSeq: number;
} {
  const now = Date.now();
  const h = (hoursAgo: number) =>
    new Date(now - hoursAgo * 60 * 60 * 1000).toISOString();

  const t1: RepairTicket = {
    id: "REP-69-0001",
    ticketNo: "REP-69-0001",
    category: "ac",
    title: "เครื่องปรับอากาศฝั่งด้านหลังห้องไม่เย็นและมีน้ำหยด",
    description:
      "เปิดแอร์ไว้ 30 นาทีอุณหภูมิยังสูง และมีน้ำหยดลงพื้นใกล้โต๊ะวิทยากร พรุ่งนี้มีอบรมช่วงเช้า 08.30 น.",
    location: {
      id: "019",
      roomCode: "019",
      name: "ห้องดุสิตา",
      building: "อาคารพิมล กลกิจ",
      floor: 5,
      zone: "meeting_room",
    },
    asset: {
      id: "AST-AC-019-1",
      assetCode: "4120-001-0019/64",
      name: "เครื่องปรับอากาศแบบแขวน 36,000 BTU (ตัวที่ 1 ด้านหลังห้อง)",
      brandModel: "Carrier XPower Inverter 36,000 BTU",
    },
    priority: "high",
    status: "assigned",
    requester: {
      email: "lalada@kku.ac.th",
      fullName: "นางสาวลลดา สินธุพันธ์",
      position: "นักวิชาการศึกษาชำนาญการ",
      departmentMain: "ศูนย์จัดการศึกษาตลอดชีวิต",
      departmentSub: "3.ภารกิจหลักสูตรพัฒนาวิชาชีพ",
      tel: "42771",
      sarabanPrefix: "อว 660206.2.1/",
    },
    assignee: {
      email: "tiwaga@kku.ac.th",
      fullName: "นายทิวากร กาเจริญ",
      tel: "50400",
      lineUserId: null,
    },
    photosBefore: [],
    photosAfter: [],
    usedParts: [],
    procurementId: null,
    rating: null,
    assignedAt: h(2),
    createdAt: h(2),
    updatedAt: h(2),
    completedAt: null,
  };

  const t2: RepairTicket = {
    id: "REP-69-0002",
    ticketNo: "REP-69-0002",
    category: "it_computer",
    title: "เครื่องพิมพ์เครือข่ายในห้องไม่ตอบสนองและเชื่อมต่อ Wi-Fi ไม่ได้",
    description:
      "สั่งพิมพ์เอกสารราชการจากเครื่องโต๊ะที่ 2 ไม่ได้ ขึ้นสถานะ Offline และสัญญาณ Wi-Fi หลุดบ่อย",
    location: {
      id: "013",
      roomCode: "013",
      name: "ห้องศูนย์บริการวิชาการสังคม",
      building: "อาคารพิมล กลกิจ",
      floor: 5,
      zone: "office",
    },
    asset: {
      id: "AST-PR-013-1",
      assetCode: "7440-005-0013/66",
      name: "เครื่องพิมพ์เลเซอร์เครือข่ายขาว-ดำ (ศูนย์บริการวิชาการสังคม)",
      brandModel: "HP LaserJet Pro MFP M428fdn",
    },
    priority: "normal",
    status: "in_progress",
    requester: {
      email: "sawwra@kku.ac.th",
      fullName: "นางสาวเสาวลักษณ์ ราชำ",
      position: "นักวิชาการศึกษา",
      departmentMain: "ศูนย์บริการวิชาการสังคม",
      departmentSub: "5.ภารกิจบริการวิชาการเพื่อความยั่งยืน",
      tel: "44536",
      sarabanPrefix: "อว 660206.2.2/",
    },
    assignee: {
      email: "chalpr@kku.ac.th",
      fullName: "นายชาลี พรหมอินทร์",
      tel: "50400",
      lineUserId: null,
    },
    photosBefore: [],
    photosAfter: [],
    usedParts: [],
    procurementId: null,
    rating: null,
    assignedAt: h(6),
    createdAt: h(6),
    updatedAt: h(4),
    completedAt: null,
  };

  const t3: RepairTicket = {
    id: "REP-69-0003",
    ticketNo: "REP-69-0003",
    category: "electrical",
    title: "หลอดไฟ LED เพดานดับ 2 ดวง บริเวณหน้าโต๊ะรับรอง",
    description: "หลอดไฟกระพริบแล้วดับสนิท ทำให้แสงสว่างไม่เพียงพอช่วงบ่าย",
    location: {
      id: "012",
      roomCode: "012",
      name: "ห้องรับรองผู้อำนวยการสำนักบริการวิชาการ",
      building: "อาคารพิมล กลกิจ",
      floor: 5,
      zone: "executive",
    },
    priority: "high",
    status: "completed",
    requester: {
      email: "wannse@kku.ac.th",
      fullName: "นางสาววรรณภา สีดาพล",
      position: "นักจัดการงานทั่วไป",
      departmentMain: "กองบริหารงานสำนัก",
      departmentSub: "1. ภารกิจสารสนเทศและบริหารงานทั่วไป",
      tel: "44414",
      sarabanPrefix: "อว 660206.1/",
    },
    assignee: {
      email: "tiwaga@kku.ac.th",
      fullName: "นายทิวากร กาเจริญ",
      tel: "50400",
      lineUserId: null,
    },
    photosBefore: [],
    photosAfter: [],
    usedParts: [],
    procurementId: null,
    rating: {
      score: 5,
      comment: "ดำเนินการรวดเร็วมากครับ ขอบคุณครับ",
      ratedAt: h(18),
    },
    assignedAt: h(26),
    createdAt: h(26),
    updatedAt: h(18),
    completedAt: h(22),
  };

  return {
    tickets: [t1, t2, t3],
    logs: {
      "REP-69-0001": [
        {
          id: "log-1",
          action: "created",
          fromStatus: null,
          toStatus: "assigned",
          actionBy: "lalada@kku.ac.th",
          actorName: "นางสาวลลดา สินธุพันธ์",
          note: "สร้างใบแจ้งซ่อมและระบบจ่ายงานอัตโนมัติให้ นายทิวากร กาเจริญ (ช่างอาคารสถานที่)",
          createdAt: h(2),
        },
      ],
      "REP-69-0002": [
        {
          id: "log-2a",
          action: "created",
          fromStatus: null,
          toStatus: "assigned",
          actionBy: "sawwra@kku.ac.th",
          actorName: "นางสาวเสาวลักษณ์ ราชำ",
          note: "สร้างใบแจ้งซ่อมและระบบจ่ายงานอัตโนมัติให้ นายชาลี พรหมอินทร์ (ช่าง IT)",
          createdAt: h(6),
        },
        {
          id: "log-2b",
          action: "status_changed",
          fromStatus: "assigned",
          toStatus: "in_progress",
          actionBy: "chalpr@kku.ac.th",
          actorName: "นายชาลี พรหมอินทร์",
          note: "รับงานและกำลังตรวจสอบ IP เครื่องพิมพ์และ Access Point ชั้น 5",
          createdAt: h(4),
        },
      ],
      "REP-69-0003": [
        {
          id: "log-3a",
          action: "created",
          fromStatus: null,
          toStatus: "assigned",
          actionBy: "wannse@kku.ac.th",
          actorName: "นางสาววรรณภา สีดาพล",
          note: "สร้างใบแจ้งซ่อมและระบบจ่ายงานอัตโนมัติให้ นายทิวากร กาเจริญ",
          createdAt: h(26),
        },
        {
          id: "log-3b",
          action: "status_changed",
          fromStatus: "assigned",
          toStatus: "in_progress",
          actionBy: "tiwaga@kku.ac.th",
          actorName: "นายทิวากร กาเจริญ",
          note: "เข้าตรวจสอบหน้างานและเบิกหลอดไฟ LED",
          createdAt: h(24),
        },
        {
          id: "log-3c",
          action: "status_changed",
          fromStatus: "in_progress",
          toStatus: "completed",
          actionBy: "tiwaga@kku.ac.th",
          actorName: "นายทิวากร กาเจริญ",
          note: "เปลี่ยนหลอดไฟ LED T8 18W จำนวน 2 หลอดเรียบร้อย",
          createdAt: h(22),
        },
        {
          id: "log-3d",
          action: "rated",
          fromStatus: "completed",
          toStatus: "completed",
          actionBy: "wannse@kku.ac.th",
          actorName: "นางสาววรรณภา สีดาพล",
          note: "ให้คะแนนความพึงพอใจ 5/5 ดาว",
          createdAt: h(18),
        },
      ],
    },
    lastSeq: 3,
  };
}
