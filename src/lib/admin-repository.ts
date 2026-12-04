import { doc, setDoc, updateDoc } from "firebase/firestore";
import { getFirebaseClient } from "@/lib/firebase";
import { fetchLocations, fetchUsers } from "@/lib/repository";
import type { OasLocation, OasUser, UserRole } from "@/types/repair";

const DEMO_USERS_KEY = "oas_repair_demo_users_v1";
const DEMO_LOCATIONS_KEY = "oas_repair_demo_locations_v1";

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
  patch: Partial<Pick<OasLocation, "name" | "defaultPriority" | "isActive">>
): Promise<OasLocation> {
  const updated: OasLocation = { ...target, ...patch };
  const fb = getFirebaseClient();
  if (!fb) {
    const all = await fetchLocations();
    const next = all.map((l) => (l.id === target.id ? updated : l));
    if (typeof window !== "undefined") {
      window.localStorage.setItem(DEMO_LOCATIONS_KEY, JSON.stringify(next));
    }
    return updated;
  }

  await updateDoc(doc(fb.db, "locations", target.id), patch);
  return updated;
}
