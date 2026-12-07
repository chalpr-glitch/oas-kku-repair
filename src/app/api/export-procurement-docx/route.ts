import { NextResponse } from "next/server";
import { generateProcurementDocxBuffer } from "@/lib/procurement-docx";
import type { ProcurementRequest } from "@/types/repair";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      procurement?: ProcurementRequest;
    };
    const pr = body?.procurement;
    if (!pr || !Array.isArray(pr.items) || pr.items.length === 0) {
      return NextResponse.json(
        { error: "ข้อมูลใบขอจัดหาไม่ครบถ้วน (ต้องมีรายการอย่างน้อย 1 รายการ)" },
        { status: 400 }
      );
    }

    const docxBuffer = generateProcurementDocxBuffer(pr);
    const safePrNo = (pr.prNo && pr.prNo !== "DRAFT" ? pr.prNo : "draft")
      .replace(/[^A-Za-z0-9_-]/g, "_");
    const utf8Filename = encodeURIComponent(`ใบขอให้จัดหาพัสดุ_${safePrNo}.docx`);

    return new NextResponse(new Uint8Array(docxBuffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="procurement-${safePrNo}.docx"; filename*=UTF-8''${utf8Filename}`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("export-procurement-docx failed:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "ไม่สามารถสร้างไฟล์ Word (.docx) ได้",
      },
      { status: 500 }
    );
  }
}
