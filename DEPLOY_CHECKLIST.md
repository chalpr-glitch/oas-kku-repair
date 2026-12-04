# คู่มือขึ้นระบบจริง (Production Deployment Checklist)
**OAS KKU Repair System — Vercel + Dedicated Firebase Project**

---

## ขั้นที่ 1: สร้าง Firebase Project ใหม่ (แยกจากระบบอื่น 100%)
1. ไปที่ [Firebase Console](https://console.firebase.google.com/) → กด **Add project** ตั้งชื่อเช่น `oas-kku-repair`
2. เปิดใช้ 3 บริการ:
   - **Authentication** → Sign-in method → เปิด **Google**
   - **Cloud Firestore** → Create database → เลือก Region **`asia-southeast1` (Singapore)**
   - **Firebase Storage** → Get started
3. สร้าง Web App: ไปที่ **Project Settings → Your apps → Web (`</>`)** แล้วเก็บค่า `firebaseConfig` ทั้ง 6 ค่าไว้
4. สร้าง Service Account: ไปที่ **Project Settings → Service accounts → Generate new private key**
   - บันทึกไฟล์ไว้ที่โฟลเดอร์โปรเจกต์ชื่อ `service-account.json` *(ไฟล์นี้ถูกกันไว้ใน `.gitignore` แล้ว จะไม่ถูก push ขึ้น GitHub)*

---

## ขั้นที่ 2: นำเข้าข้อมูลตั้งต้น (Seed) และ Deploy Rules
เปิด Terminal ในโฟลเดอร์โปรเจกต์นี้แล้วรัน:

```bash
# 1. นำเข้าบุคลากร 27 คน, 26 ห้อง, สต็อก 8 รายการ, ครุภัณฑ์ 6 เครื่อง และ counters/2569
npm run seed

# 2. Login Firebase CLI และเลือกโปรเจกต์ที่เพิ่งสร้าง
npx firebase-tools login
npx firebase-tools use --add

# 3. Deploy กฎความปลอดภัยและ Index
npx firebase-tools deploy --only firestore,storage
```

---

## ขั้นที่ 3: สร้าง Git Repo และ Push ขึ้น GitHub
```bash
git init
git add .
git commit -m "feat: OAS KKU Repair System (Phase 1-3, 3D Floor Plan, Assets, Public QR)"
git branch -M main
git remote add origin https://github.com/<your-username>/oas-kku-repair.git
git push -u origin main
```

---

## ขั้นที่ 4: Deploy ขึ้น Vercel และตั้งค่า Environment Variables
1. ไปที่ [Vercel](https://vercel.com/new) → Import repository `oas-kku-repair`
2. ใส่ **Environment Variables** ดังนี้:
   - `NEXT_PUBLIC_FIREBASE_API_KEY`
   - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
   - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
   - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
   - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
   - `NEXT_PUBLIC_FIREBASE_APP_ID`
   - `NEXT_PUBLIC_APP_URL` = `https://<your-project>.vercel.app`
   - `FIREBASE_SERVICE_ACCOUNT_JSON` = เนื้อหาจากไฟล์ `service-account.json` (หรือแปลงเป็น Base64 ด้วยคำสั่ง `base64 -i service-account.json | tr -d '\n'`) เพื่อให้การสแกน QR แจ้งซ่อมแบบไม่ Login ทำงานได้บน Vercel
   - *(เพิ่มทีหลังเมื่อพร้อม)* `LINE_CHANNEL_ACCESS_TOKEN`, `LINE_DEFAULT_GROUP_ID`, `RESEND_API_KEY`
3. กด **Deploy**

---

## ขั้นที่ 5: อนุญาตโดเมนบน Firebase Auth (สำคัญ!)
1. คัดลอกโดเมนที่ได้จาก Vercel (เช่น `oas-kku-repair.vercel.app`)
2. ไปที่ **Firebase Console → Authentication → Settings → Authorized domains** → กด **Add domain** แล้ววางโดเมน Vercel ลงไป
3. ทดสอบเปิดเว็บจริง:
   - เข้า `/login` ด้วยบัญชี `@kku.ac.th`
   - ทดสอบเปิด `/report?room=019` ในโหมด Incognito (ไม่ Login) แล้วลองส่งใบแจ้งซ่อม
   - เข้า `/qr-codes` ตรวจดู URL ว่าเป็นโดเมนจริงแล้วสั่งพิมพ์ป้าย QR ติดหน้าห้องได้เลย!
