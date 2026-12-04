import fs from "node:fs";
import path from "node:path";
import admin from "firebase-admin";

interface SeedUser {
  id: string;
  email: string;
  fullName: string;
  roles: string[];
  [key: string]: unknown;
}

interface SeedLocation {
  id: string;
  roomCode: string;
  name: string;
  defaultPriority: string;
  [key: string]: unknown;
}

async function main() {
  const isDryRun = process.argv.includes("--dry-run");
  const rootDir = process.cwd();

  const usersPath = path.join(rootDir, "seed-users.json");
  const locationsPath = path.join(rootDir, "seed-locations.json");
  const inventoryPath = path.join(rootDir, "seed-inventory.json");
  const assetsPath = path.join(rootDir, "seed-assets.json");

  const users: SeedUser[] = JSON.parse(fs.readFileSync(usersPath, "utf8"));
  const locations: SeedLocation[] = JSON.parse(
    fs.readFileSync(locationsPath, "utf8")
  );
  const inventory: Array<{ id: string; [key: string]: unknown }> = fs.existsSync(
    inventoryPath
  )
    ? JSON.parse(fs.readFileSync(inventoryPath, "utf8"))
    : [];
  const assets: Array<{ id: string; [key: string]: unknown }> = fs.existsSync(
    assetsPath
  )
    ? JSON.parse(fs.readFileSync(assetsPath, "utf8"))
    : [];

  const thaiYearKey = String(new Date().getFullYear() + 543);

  console.log("=== OAS KKU Repair System — Firestore Seed ===");
  console.log(`Users to import:     ${users.length}`);
  console.log(`Locations to import: ${locations.length}`);
  console.log(`Inventory items:     ${inventory.length}`);
  console.log(`Asset registry:      ${assets.length}`);
  console.log(`Counter doc:         counters/${thaiYearKey}`);

  if (isDryRun) {
    console.log("\n[DRY RUN] ตรวจสอบความถูกต้องของข้อมูลสำเร็จ ไม่ได้เขียนลง Firestore");
    console.log(
      "ตัวอย่างผู้ใช้ที่มีสิทธิ์พิเศษ:",
      users
        .filter((u) => u.roles.length > 1)
        .map((u) => `${u.email} (${u.roles.join(", ")})`)
    );
    console.log(
      "ตัวอย่างห้อง priority = high:",
      locations
        .filter((l) => l.defaultPriority === "high")
        .map((l) => `${l.roomCode} ${l.name}`)
    );
    return;
  }

  const serviceAccountPath =
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
    path.join(rootDir, "service-account.json");

  if (!fs.existsSync(serviceAccountPath)) {
    console.error(
      `\n[ERROR] ไม่พบไฟล์ Service Account ที่: ${serviceAccountPath}`
    );
    console.error(
      "กรุณาดาวน์โหลด Service Account JSON จาก Firebase Console -> Project Settings -> Service Accounts แล้ววางไว้ที่ service-account.json (หรือกำหนด FIREBASE_SERVICE_ACCOUNT_PATH)"
    );
    process.exit(1);
  }

  const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, "utf8"));
  if (admin.apps.length === 0) {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount),
    });
  }

  const db = admin.firestore();
  const batch = db.batch();

  // 1. Seed users/{email}
  for (const user of users) {
    const docId = (user.id || user.email).trim().toLowerCase();
    const ref = db.collection("users").doc(docId);
    batch.set(ref, { ...user, id: docId, email: docId }, { merge: true });
  }

  // 2. Seed locations/{roomId}
  for (const loc of locations) {
    const ref = db.collection("locations").doc(loc.id);
    batch.set(ref, loc, { merge: true });
  }

  // 2.5 Seed inventory/{itemId} (คลังห้อง 015)
  for (const item of inventory) {
    const ref = db.collection("inventory").doc(item.id);
    batch.set(ref, item, { merge: true });
  }

  // 2.6 Seed assets/{assetId} (ทะเบียนครุภัณฑ์)
  for (const asset of assets) {
    const ref = db.collection("assets").doc(asset.id);
    batch.set(ref, asset, { merge: true });
  }

  await batch.commit();

  // 3. Initialize counters/{thaiYearKey} (ไม่ทับค่าเดิมหากมีอยู่แล้ว)
  const counterRef = db.collection("counters").doc(thaiYearKey);
  const counterSnap = await counterRef.get();
  if (!counterSnap.exists) {
    await counterRef.set({
      ticketSeq: 0,
      prSeq: 0,
      createdAt: new Date().toISOString(),
    });
    console.log(`Created counters/${thaiYearKey} with ticketSeq=0, prSeq=0`);
  } else {
    console.log(`Skipped counters/${thaiYearKey} (already exists)`);
  }

  console.log("\n✅ นำเข้าข้อมูล Seed สำเร็จเรียบร้อยแล้ว!");
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
