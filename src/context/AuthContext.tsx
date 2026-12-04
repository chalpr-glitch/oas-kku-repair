"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { onAuthStateChanged, signInWithPopup, signOut } from "firebase/auth";
import {
  createKkuGoogleProvider,
  getFirebaseClient,
  isFirebaseConfigured,
} from "@/lib/firebase";
import { fetchUserByEmail, fetchUsers } from "@/lib/repository";
import { SEED_USERS } from "@/lib/seed-data";
import type { OasUser } from "@/types/repair";

const DEMO_USER_STORAGE_KEY = "oas_repair_demo_current_email";

interface AuthContextValue {
  user: OasUser | null;
  allUsers: OasUser[];
  loading: boolean;
  authError: string | null;
  isDemoMode: boolean;
  signInWithGoogle: () => Promise<void>;
  signInAsDemoUser: (email: string) => void;
  logout: () => Promise<void>;
  refreshUser: (updated: OasUser) => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<OasUser | null>(null);
  const [allUsers, setAllUsers] = useState<OasUser[]>(SEED_USERS);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const isDemoMode = !isFirebaseConfigured;

  useEffect(() => {
    let active = true;

    if (isDemoMode) {
      fetchUsers().then((users) => {
        if (!active) return;
        setAllUsers(users);
        const savedEmail = window.localStorage.getItem(DEMO_USER_STORAGE_KEY);
        if (savedEmail) {
          const found = users.find(
            (u) => u.email.toLowerCase() === savedEmail.toLowerCase()
          );
          setUser(found ?? null);
        }
        setLoading(false);
      });
      return () => {
        active = false;
      };
    }

    const fb = getFirebaseClient();
    if (!fb) {
      setLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(fb.auth, async (fbUser) => {
      if (!active) return;
      if (!fbUser || !fbUser.email) {
        setUser(null);
        setLoading(false);
        return;
      }

      const email = fbUser.email.toLowerCase();
      if (!email.endsWith("@kku.ac.th")) {
        await signOut(fb.auth);
        setUser(null);
        setAuthError("กรุณาเข้าสู่ระบบด้วยอีเมลมหาวิทยาลัยขอนแก่น (@kku.ac.th) เท่านั้น");
        setLoading(false);
        return;
      }

      try {
        const profile = await fetchUserByEmail(email);
        if (!profile || !profile.isActive) {
          await signOut(fb.auth);
          setUser(null);
          setAuthError(
            `ไม่พบสิทธิ์การใช้งานของ ${email} ในรายชื่อบุคลากรสำนักบริการวิชาการ กรุณาติดต่อผู้ดูแลระบบ (chalpr@kku.ac.th)`
          );
        } else {
          setUser(profile);
          setAuthError(null);
          const users = await fetchUsers();
          if (active) setAllUsers(users);
        }
      } catch (err) {
        console.error(err);
        setAuthError("ไม่สามารถตรวจสอบสิทธิ์ผู้ใช้กับฐานข้อมูลได้ กรุณาลองใหม่อีกครั้ง");
      } finally {
        if (active) setLoading(false);
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, [isDemoMode]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    const fb = getFirebaseClient();
    if (!fb) {
      setAuthError("ยังไม่ได้ตั้งค่า Firebase ใน .env.local กรุณาใช้ Demo Mode ด้านล่าง");
      return;
    }
    try {
      const provider = createKkuGoogleProvider();
      await signInWithPopup(fb.auth, provider);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการเข้าสู่ระบบ";
      setAuthError(message);
    }
  }, []);

  const signInAsDemoUser = useCallback(
    (email: string) => {
      setAuthError(null);
      const found = allUsers.find(
        (u) => u.email.toLowerCase() === email.toLowerCase()
      );
      if (!found) {
        setAuthError("ไม่พบข้อมูลบุคลากรที่เลือก");
        return;
      }
      window.localStorage.setItem(DEMO_USER_STORAGE_KEY, found.email);
      setUser(found);
    },
    [allUsers]
  );

  const logout = useCallback(async () => {
    if (isDemoMode) {
      window.localStorage.removeItem(DEMO_USER_STORAGE_KEY);
      setUser(null);
      return;
    }
    const fb = getFirebaseClient();
    if (fb) await signOut(fb.auth);
    setUser(null);
  }, [isDemoMode]);

  const refreshUser = useCallback((updated: OasUser) => {
    setUser(updated);
    setAllUsers((prev) =>
      prev.map((u) =>
        u.email.toLowerCase() === updated.email.toLowerCase() ? updated : u
      )
    );
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      allUsers,
      loading,
      authError,
      isDemoMode,
      signInWithGoogle,
      signInAsDemoUser,
      logout,
      refreshUser,
    }),
    [
      user,
      allUsers,
      loading,
      authError,
      isDemoMode,
      signInWithGoogle,
      signInAsDemoUser,
      logout,
      refreshUser,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
