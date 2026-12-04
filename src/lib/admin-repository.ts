import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { getFirebaseClient } from "@/lib/firebase";
import { fetchLocations, fetchUsers } from "@/lib/repository";
import { fetchAssets } from "@/lib/assets-repository";
import type {
  LocationZone,
  OasLocation,
  OasUser,
  UserRole,
} from "@/types/repair";

const DEMO_USERS_KEY = "oas_repair_demo_users_v1";
const DEMO_LOCATIONS_KEY = "oas_repair_demo_locations_v1";
const DEMO_ASSETS_KEY = "oas_repair_demo_assets_v1";

export async function adminUpdateUser(
  target: OasUser,
  patch: Partial<Pick<OasUser, "roles" | "isActive" | "tel" | "position" | "fullName">>
): Promise<OasUser> {
  const updated: OasUser = { ...target, ...patch };
  const fb = getFirebaseClient();
  if (!fb) {
    const all = await fetchUsers();
    const next = all.map((u) =>
      u.email.toLowerCase() === target.email.toLowerCase() ? updated : u
    );
    if (typeof window !== "undefined") {
      window.localStorage.setItem(DEMO_USERS_KEY, JSON.stringify(next));
    }
    return updated;
  }

  await updateDoc(doc(fb.db, "users", target.email.toLowerCase()), patch);
  return updated;
}

export async function adminCreateUser(input: {
  email: string;
  fullName: string;
  position: string;
  departmentMain: string;
  tel: string;
  roles: UserRole[];
}): Promise<OasUser> {
  const email = input.email.trim().toLowerCase();
  const newUser: OasUser = {
    id: email,
    oasId: `OAS-${Date.now().toString().slice(-3)}`,
    prefix: "",
    firstName: input.fullName.trim().split(" ")[0] || input.fullName.trim(),
    lastName: input.fullName.trim().split(" ").slice(1).join(" "),
    fullName: input.fullName.trim(),
    position: input.position.trim() || "บุคลากร",
    departmentMain: input.departmentMain.trim() || "กองบริหารงานสำนัก",
    departmentSub: "-",
    status: "บุคลากร",
    email,
    supervisorEmail: "praysu@kku.ac.th",
    tel: input.tel.trim() || "50400",
    sarabanPrefix: "อว 660206.1/",
    staffType: "พนักงานมหาวิทยาลัย",
    legacyUserType: "ผู้ใช้งาน",
    legacyRole: "ผู้ใช้งาน",
    roles: input.roles.length > 0 ? input.roles : ["user"],
    assignedCategories: [],
    lineUserId: null,
    isActive: true,
  };

  const fb = getFirebaseClient();
  if (!fb) {
    const all = await fetchUsers();
    if (typeof window !== "undefined") {
      window.localStorage.setItem(
        DEMO_USERS_KEY,
        JSON.stringify([newUser, ...all])
      );
    }
    return newUser;
  }

  await setDoc(doc(fb.db, "users", email), newUser);
  return newUser;
}

export async function adminUpdateLocation(
  target: OasLocation,
  patch: Partial<
    Pick<
      OasLocation,
      | "roomCode"
      | "name"
      | "zone"
      | "building"
      | "floor"
      | "defaultPriority"
      | "isActive"
    >
  >
): Promise<{ location: OasLocation; syncedAssets: number }> {
  const updated: OasLocation = { ...target, ...patch };
  const labelChanged =
    (typeof patch.name === "string" && patch.name.trim() !== target.name) ||
    (typeof patch.roomCode === "string" &&
      patch.roomCode.trim() !== target.roomCode);
  const nextRoomLabel = `ห้อง ${updated.roomCode} — ${updated.name}`;
  let syncedAssets = 0;

  const fb = getFirebaseClient();
  if (!fb) {
    const all = await fetchLocations({ includeInactive: true });
    const next = all.map((l) => (l.id === target.id ? updated : l));
    if (typeof window !== "undefined") {
      window.localStorage.setItem(DEMO_LOCATIONS_KEY, JSON.stringify(next));
    }
    if (labelChanged) {
      const allAssets = await fetchAssets();
      const nextAssets = allAssets.map((a) => {
        if (a.locationId === target.id) {
          syncedAssets += 1;
          return {
            ...a,
            roomLabel: nextRoomLabel,
            updatedAt: new Date().toISOString(),
          };
        }
        return a;
      });
      if (typeof window !== "undefined" && syncedAssets > 0) {
        window.localStorage.setItem(DEMO_ASSETS_KEY, JSON.stringify(nextAssets));
      }
    }
    return { location: updated, syncedAssets };
  }

  await updateDoc(doc(fb.db, "locations", target.id), patch);

  if (labelChanged) {
    const snap = await getDocs(
      query(collection(fb.db, "assets"), where("locationId", "==", target.id))
    );
    const now = new Date().toISOString();
    await Promise.all(
      snap.docs.map((d) =>
        updateDoc(d.ref, {
          roomLabel: nextRoomLabel,
          updatedAt: now,
        })
      )
    );
    syncedAssets = snap.size;
  }

  return { location: updated, syncedAssets };
}

export async function adminCreateLocation(input: {
  roomCode: string;
  name: string;
  zone: LocationZone;
  building: string;
  floor: number;
  defaultPriority: "normal" | "high";
}): Promise<OasLocation> {
  const roomCode = input.roomCode.trim();
  const id = roomCode.replace(/\s+/g, "_");
  const newLocation: OasLocation = {
    id,
    roomCode,
    name: input.name.trim(),
    building: input.building.trim() || "อาคารพิมล กลกิจ",
    floor: Number.isFinite(input.floor) ? input.floor : 5,
    zone: input.zone,
    defaultPriority: input.defaultPriority,
    mapCoords: { x: 50, y: 50 },
    isActive: true,
  };

  const fb = getFirebaseClient();
  if (!fb) {
    const all = await fetchLocations({ includeInactive: true });
    const exists = all.some((l) => l.id === id);
    const next = exists
      ? all.map((l) => (l.id === id ? newLocation : l))
      : [...all, newLocation];
    if (typeof window !== "undefined") {
      window.localStorage.setItem(DEMO_LOCATIONS_KEY, JSON.stringify(next));
    }
    return newLocation;
  }

  await setDoc(doc(fb.db, "locations", id), newLocation);
  return newLocation;
}

export async function adminDeleteLocation(locationId: string): Promise<void> {
  const fb = getFirebaseClient();
  if (!fb) {
    const all = await fetchLocations({ includeInactive: true });
    const next = all.filter((l) => l.id !== locationId);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(DEMO_LOCATIONS_KEY, JSON.stringify(next));
    }
    return;
  }

  await deleteDoc(doc(fb.db, "locations", locationId));
}
