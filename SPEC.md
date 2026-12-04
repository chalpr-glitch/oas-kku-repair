# SPEC: ระบบแจ้งซ่อมบำรุง สำนักบริการวิชาการ มหาวิทยาลัยขอนแก่น (OAS KKU Repair System)

เอกสารข้อกำหนดสถาปัตยกรรมและฟังก์ชันการทำงานสำหรับนำไปพัฒนาต่อใน IDE

---

## 1. ภาพรวมโครงการ (Project Overview)
- **หน่วยงาน:** สำนักบริการวิชาการ มหาวิทยาลัยขอนแก่น (อาคารพิมล กลกิจ ชั้น 5)
- **กลุ่มผู้ใช้งาน:** บุคลากรภายในสำนักฯ 27 คน (Login ด้วย Google `@kku.ac.th`)
- **เป้าหมาย:** แจ้งซ่อมผ่านเว็บ/มือถือ แยกงานให้เจ้าหน้าที่อัตโนมัติ ตัด Stock อะไหล่ห้อง `015` ขออนุมัติจัดซื้อ/จัดจ้างออนไลน์ พิมพ์ใบจัดหา (บันทึกข้อความ PDF) ตามระเบียบงานสารบรรณ และดู Dashboard สรุปผลแบบ Real-time

---

## 2. Tech Stack ที่แนะนำ
- **Frontend:** Next.js (App Router) หรือ React + Vite + TypeScript + Tailwind CSS (Mobile-First UI)
- **Backend & Database:** Firebase Authentication (Google Sign-In), Cloud Firestore, Firebase Storage, Firebase Hosting
- **Notification Service:** Cloud Functions for Firebase หรือ Cloudflare Workers (Free Tier) สำหรับส่งแจ้งเตือน **LINE Messaging API (Flex Message)** และ **Email**
- **PDF Export:** `pdfmake` หรือ HTML Print CSS รองรับฟอนต์ไทย (**TH Sarabun New**) สำหรับพิมพ์บันทึกข้อความจัดหา

---

## 3. หมวดหมู่งานและการจ่ายงานอัตโนมัติ (Categories & Auto-Routing)

| รหัสหมวดหมู่ (`category`) | ชื่อหมวดหมู่ | ตัวอย่างอาการ | ผู้รับผิดชอบหลัก (Auto-Assign) |
| :--- | :--- | :--- | :--- |
| `it_computer` | ระบบคอมพิวเตอร์และ IT | เครื่องเสีย, อุปกรณ์ IT, Wi-Fi, ติดตั้งโปรแกรม | **นายชาลี พรหมอินทร์** (`chalpr@kku.ac.th` - `tech_it`, `admin`) |
| `electrical` | ระบบไฟฟ้า / หลอดไฟ | หลอดไฟขาด, ปลั๊กเสีย, สวิตช์ไฟ | **นายทิวากร กาเจริญ** (`tiwaga@kku.ac.th` - `tech_building`) |
| `ac` | ระบบปรับอากาศ (แอร์) | แอร์ไม่เย็น, น้ำหยด, ล้างแอร์ | **นายทิวากร กาเจริญ** (`tiwaga@kku.ac.th` - `tech_building`) |
| `sanitary` | สุขภัณฑ์และห้องน้ำ | ก๊อกน้ำรั่ว, ชักโครกตัน, สายฉีดชำระ | **นายทิวากร กาเจริญ** (`tiwaga@kku.ac.th` - `tech_building`) |
| `other` | อื่นๆ (ประตู/หน้าต่าง/อาคาร) | ประตู, ลูกบิด, หน้าต่าง, โต๊ะ-เก้าอี้ | **นายทิวากร กาเจริญ** (`tiwaga@kku.ac.th` - `tech_building`) |

---

## 4. สายงานอนุมัติและจัดการ Stock (Roles & Workflow)

### 4.1 สิทธิ์ผู้ใช้งาน (อ้างอิงไฟล์ `seed-users.json`)
- **ผู้แจ้งซ่อม (`user`):** บุคลากรทั้ง 27 คน
- **ช่าง IT & ผู้ดูแลระบบ (`tech_it`, `admin`):** `chalpr@kku.ac.th` (นายชาลี พรหมอินทร์)
- **ช่างอาคารสถานที่ (`tech_building`):** `tiwaga@kku.ac.th` (นายทิวากร กาเจริญ)
- **ผู้อนุมัติลำดับที่ 1 (`approver_1`):** `praysu@kku.ac.th` (นายประหยัด สืบเมืองซ้าย — รักษาการ ผอ.กองบริหารงานสำนัก / หัวหน้าพัสดุ)
- **เจ้าหน้าที่พัสดุ / คุม Stock (`procurement`, `stock_manager`):** `cprako@kku.ac.th` (นางประคอง เชียงนางาม), `somyla@kku.ac.th` (นางสาวสมยงค์ แหล่ยัง)
- **เจ้าหน้าที่การเงิน (`finance`):** `karnchanabo@kku.ac.th` (นางสาวกาญจนา บุศรีคำ), `wassjo@kku.ac.th` (นางสาววาสนา จงจิตกลาง)

### 4.2 ขั้นตอนการทำงาน (Ticket Lifecycle)
1. **แจ้งซ่อม (`pending` -> `assigned`):**
   - ผู้ใช้งานเลือกห้อง (จาก 22 ห้อง + 4 พื้นที่ส่วนกลางใน `seed-locations.json`), เลือกหมวดหมู่, ระบุอาการ, แนบรูปถ่าย
   - ระบบสร้างเลขใบงานอัตโนมัติ (`REP-69-XXXX`) โดยใช้ `counters/2569.ticketSeq`
   - ระบบกำหนด `assignee` อัตโนมัติตามหมวดหมู่ และแจ้งเตือนผ่าน LINE + Email
   - *หมายเหตุ:* ห้องประชุม (`06, 016, 018, 019, 020, 021, 022`) และห้องผู้บริหาร (`011, 012`) ตั้งค่า `defaultPriority = "high"`
2. **รับงานและตรวจสอบหน้างาน (`in_progress`):**
   - **กรณี A (ซ่อมได้เอง / ใช้อะไหล่ Stock ห้อง 015):**
     - ช่างเลือกอะไหล่จาก `inventory` -> ใช้ `runTransaction()` ตัดยอด `qtyOnHand`, บันทึก `stock_transactions` และแนบใน `tickets.usedParts`
     - หาก `qtyOnHand <= minStock` ให้ส่งแจ้งเตือนสต็อกต่ำไปยัง `procurement` / `stock_manager`
     - อัปโหลดรูปหลังซ่อม (`photosAfter`) -> ปิดงาน (`completed`)
   - **กรณี B (ต้องจัดซื้ออุปกรณ์ / จ้างช่างภายนอก):**
     - ช่างสร้างเอกสารใน `procurements` (`PR-69-XXXX`) เปลี่ยนสถานะใบงานเป็น `waiting_procurement`
     - ส่งอนุมัติตามลำดับ:
       1. `pending_approver_1` -> `praysu@kku.ac.th` กดอนุมัติ
       2. `pending_procurement` -> `cprako@kku.ac.th` / `somyla@kku.ac.th` ตรวจสอบและพิมพ์ใบจัดหา
       3. `pending_finance` -> `karnchanabo@kku.ac.th` / `wassjo@kku.ac.th` ตรวจสอบงบประมาณ
       4. `approved` -> เปลี่ยนสถานะใบงานเป็น `approved_procurement` -> ดำเนินการซ่อม -> ปิดงาน (`completed`)
3. **ประเมินผล:** ผู้แจ้งได้รับการแจ้งเตือนปิดงานและสามารถให้คะแนน (1–5 ดาว) ในใบงานได้

---

## 5. โครงสร้างฐานข้อมูล Firestore (Collections)
1. `users/{email}` — นำเข้าจาก `seed-users.json` (ใช้ email ตัวพิมพ์เล็กเป็น Document ID)
2. `locations/{roomId}` — นำเข้าจาก `seed-locations.json` (22 ห้องชั้น 5 + 4 พื้นที่ส่วนกลาง พร้อมพิกัด `mapCoords`)
3. `tickets/{ticketId}` + sub-collection `logs/{logId}` — เก็บใบแจ้งซ่อม, รูปก่อน-หลัง, อะไหล่ที่ใช้, และประวัติ Timeline
4. `inventory/{itemId}` — คลังอะไหล่ห้อง `015 ห้องเก็บพัสดุ` (`sku`, `name`, `category`, `unit`, `qtyOnHand`, `minStock`, `unitPrice`)
5. `stock_transactions/{txId}` — ประวัติรับเข้า (`IN`), เบิกออก (`OUT`), ปรับยอด (`ADJUST`)
6. `procurements/{prId}` — ใบขอจัดหา/บันทึกข้อความ ดึงเลขหนังสือสารบรรณ (`sarabanPrefix`: `อว 660206.1/`, `อว 660206.2.1/`, `อว 660206.2.2/`) จากข้อมูลผู้ขออัตโนมัติ
7. `counters/{yearKey}` — เก็บเลขรัน `ticketSeq` และ `prSeq` (เช่น `counters/2569`)

---

## 6. ระบบพิมพ์ใบจัดหา (Procurement PDF)
- รูปแบบ **บันทึกข้อความ** ตามระเบียบงานสารบรรณ มหาวิทยาลัยขอนแก่น
- ดึงข้อมูลอัตโนมัติ:
  - ส่วนราชการ: สำนักบริการวิชาการ มหาวิทยาลัยขอนแก่น (และหน่วยงานย่อย)
  - ที่: `{sarabanPrefix}` (เช่น `อว 660206.1/`)
  - เรื่อง: ขออนุมัติจัดซื้อ/จัดจ้างซ่อมบำรุง... (อ้างอิงเลขที่ใบแจ้งซ่อม `REP-69-XXXX` และชื่อห้อง)
  - ตารางรายการวัสดุ/ค่าแรง พร้อมจำนวน หน่วยนับ ราคาประมาณการ และยอดรวม
  - ภาพถ่ายจุดชำรุดประกอบการพิจารณา
  - ช่องลงนาม / สถานะและวันเวลาการอนุมัติจากระบบ

---

## 7. Executive Dashboard & Features เสริม
- **KPI Cards:** งานทั้งหมด, งานรอดำเนินการ, งานรออนุมัติจัดซื้อ, เสร็จสิ้นแล้ว, ระยะเวลาปิดงานเฉลี่ย (MTTR)
- **Charts:** กราฟจำนวนงานแยกตามหมวดหมู่, Top 5 ห้องที่แจ้งซ่อมบ่อยที่สุด, สรุปงบประมาณจัดหารายเดือน
- **Interactive Floor Plan (Phase 3):** แสดงจุดสถานะงานซ่อมบนผังอาคารชั้น 5 โดยใช้ค่า `mapCoords` จาก `locations`
- **QR Code Generator:** สร้าง QR Code ประจำแต่ละห้อง (`/report?room=019`) เพื่อนำไปพิมพ์ติดหน้าห้อง
- **Export:** ดาวน์โหลดรายงานใบงานและประวัติการเบิกสต็อกเป็น `.csv` / `.xlsx`

---

## 8. แผนการพัฒนาแบบแบ่งเฟส (Implementation Phases)
- **Phase 1 (MVP):** Setup Firebase + Auth (`@kku.ac.th`) + นำเข้า Seed Data + ฟอร์มแจ้งซ่อม + Auto-Routing + หน้ารับงานช่าง + อัปเดตสถานะ + Webhook แจ้งเตือน LINE/Email
- **Phase 2 (Stock & Procurement):** ระบบคลัง Stock ห้อง 015 (ตัดยอดด้วย Transaction + Low Stock Alert) + Workflow อนุมัติ 3 ระดับ + หน้าพิมพ์บันทึกข้อความ PDF
- **Phase 3 (Dashboard & UX):** หน้า Dashboard สรุปสถิติ + Export Excel/CSV + QR Code ประจำห้อง + Interactive Floor Plan

---

## 9. ไฟล์ที่แนบมาในแพ็กเกจนี้
- `SPEC.md` — เอกสารข้อกำหนดระบบฉบับนี้
- `firestore.rules` — กฎควบคุมสิทธิ์เข้าถึงฐานข้อมูล Firestore
- `seed-users.json` — ข้อมูลบุคลากร 27 คน (ปรับปรุงชื่อและกำหนดบทบาทเรียบร้อยแล้ว)
- `seed-locations.json` — ข้อมูลห้องชั้น 5 จำนวน 22 ห้อง + 4 พื้นที่ส่วนกลาง
