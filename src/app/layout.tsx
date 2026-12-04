import type { Metadata } from "next";
import { Noto_Sans_Thai, Sarabun } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";

const notoSansThai = Noto_Sans_Thai({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-noto-sans-thai",
  display: "swap",
});

const sarabun = Sarabun({
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-sarabun",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ระบบแจ้งซ่อมบำรุง | สำนักบริการวิชาการ มหาวิทยาลัยขอนแก่น (OAS KKU)",
  description:
    "ระบบแจ้งซ่อมบำรุงออนไลน์ จ่ายงานอัตโนมัติ และติดตามสถานะงานซ่อม อาคารพิมล กลกิจ ชั้น 5 สำนักบริการวิชาการ มข.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={`${notoSansThai.variable} ${sarabun.variable}`}>
      <body className="font-sans min-h-screen bg-surface-50 text-stone-900">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
