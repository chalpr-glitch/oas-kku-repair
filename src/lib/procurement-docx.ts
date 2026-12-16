import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { formatThaiFullDate, resolveOfficialFullName } from "@/lib/constants";
import { computeProcurementTotals } from "@/lib/phase2-repository";
import { SEED_USERS } from "@/lib/seed-data";
import type { ProcurementRequest } from "@/types/repair";

// Standard IEEE 802.3 CRC32 table
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

interface ZipEntry {
  nameBuf: Buffer;
  name: string;
  flags: number;
  method: number;
  modTime: number;
  modDate: number;
  crc32: number;
  compSize: number;
  uncompSize: number;
  extAttr: number;
  compData: Buffer;
  cdComment: Buffer;
}

function readZipEntries(zipBuf: Buffer): ZipEntry[] {
  // Locate End of Central Directory signature 0x06054b50
  let eocdPos = -1;
  const minPos = Math.max(0, zipBuf.length - 65558);
  for (let i = zipBuf.length - 22; i >= minPos; i--) {
    if (zipBuf.readUInt32LE(i) === 0x06054b50) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) {
    throw new Error("Invalid DOCX template: End of Central Directory not found");
  }

  const cdCount = zipBuf.readUInt16LE(eocdPos + 10);
  const cdOffset = zipBuf.readUInt32LE(eocdPos + 16);

  const entries: ZipEntry[] = [];
  let pos = cdOffset;
  for (let i = 0; i < cdCount; i++) {
    if (zipBuf.readUInt32LE(pos) !== 0x02014b50) {
      throw new Error("Invalid DOCX template: corrupted Central Directory");
    }
    const flags = zipBuf.readUInt16LE(pos + 8);
    const method = zipBuf.readUInt16LE(pos + 10);
    const modTime = zipBuf.readUInt16LE(pos + 12);
    const modDate = zipBuf.readUInt16LE(pos + 14);
    const entryCrc = zipBuf.readUInt32LE(pos + 16);
    const compSize = zipBuf.readUInt32LE(pos + 20);
    const uncompSize = zipBuf.readUInt32LE(pos + 24);
    const nameLen = zipBuf.readUInt16LE(pos + 28);
    const extraLen = zipBuf.readUInt16LE(pos + 30);
    const commentLen = zipBuf.readUInt16LE(pos + 32);
    const extAttr = zipBuf.readUInt32LE(pos + 38);
    const localOffset = zipBuf.readUInt32LE(pos + 42);

    const nameBuf = zipBuf.subarray(pos + 46, pos + 46 + nameLen);
    const name = nameBuf.toString("utf8");
    const cdComment = zipBuf.subarray(
      pos + 46 + nameLen + extraLen,
      pos + 46 + nameLen + extraLen + commentLen
    );

    if (zipBuf.readUInt32LE(localOffset) !== 0x04034b50) {
      throw new Error(`Invalid DOCX template: local header missing for ${name}`);
    }
    const lfNameLen = zipBuf.readUInt16LE(localOffset + 26);
    const lfExtraLen = zipBuf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lfNameLen + lfExtraLen;
    const compData = zipBuf.subarray(dataStart, dataStart + compSize);

    entries.push({
      nameBuf,
      name,
      flags,
      method,
      modTime,
      modDate,
      crc32: entryCrc,
      compSize,
      uncompSize,
      extAttr,
      compData,
      cdComment,
    });

    pos += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

function writeZipEntries(entries: ZipEntry[]): Buffer {
  const localParts: Buffer[] = [];
  const cdParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const cleanFlags = entry.flags & ~0x0008;
    const lfh = Buffer.alloc(30 + entry.nameBuf.length);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4); // version needed
    lfh.writeUInt16LE(cleanFlags, 6);
    lfh.writeUInt16LE(entry.method, 8);
    lfh.writeUInt16LE(entry.modTime, 10);
    lfh.writeUInt16LE(entry.modDate, 12);
    lfh.writeUInt32LE(entry.crc32, 14);
    lfh.writeUInt32LE(entry.compSize, 18);
    lfh.writeUInt32LE(entry.uncompSize, 22);
    lfh.writeUInt16LE(entry.nameBuf.length, 26);
    lfh.writeUInt16LE(0, 28);
    entry.nameBuf.copy(lfh, 30);

    localParts.push(lfh, entry.compData);

    const cdh = Buffer.alloc(46 + entry.nameBuf.length + entry.cdComment.length);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4); // version made by
    cdh.writeUInt16LE(20, 6); // version needed
    cdh.writeUInt16LE(cleanFlags, 8);
    cdh.writeUInt16LE(entry.method, 10);
    cdh.writeUInt16LE(entry.modTime, 12);
    cdh.writeUInt16LE(entry.modDate, 14);
    cdh.writeUInt32LE(entry.crc32, 16);
    cdh.writeUInt32LE(entry.compSize, 20);
    cdh.writeUInt32LE(entry.uncompSize, 24);
    cdh.writeUInt16LE(entry.nameBuf.length, 28);
    cdh.writeUInt16LE(0, 30);
    cdh.writeUInt16LE(entry.cdComment.length, 32);
    cdh.writeUInt16LE(0, 34); // disk number
    cdh.writeUInt16LE(0, 36); // internal attrs
    cdh.writeUInt32LE(entry.extAttr, 38);
    cdh.writeUInt32LE(offset, 42);
    entry.nameBuf.copy(cdh, 46);
    if (entry.cdComment.length > 0) {
      entry.cdComment.copy(cdh, 46 + entry.nameBuf.length);
    }
    cdParts.push(cdh);

    offset += lfh.length + entry.compData.length;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    .replace(/\r?\n/g, " ");
}

function wRun(
  text: string,
  opts?: { bold?: boolean; sizeHalfPt?: number }
): string {
  const sz = opts?.sizeHalfPt ?? 22;
  const boldXml = opts?.bold ? "<w:b/><w:bCs/>" : "";
  return `<w:r><w:rPr><w:rFonts w:ascii="TH Sarabun New" w:hAnsi="TH Sarabun New" w:cs="TH Sarabun New"/>${boldXml}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/><w:cs/></w:rPr><w:t xml:space="preserve">${escapeXml(
    text
  )}</w:t></w:r>`;
}

function wTab(sizeHalfPt = 22): string {
  return `<w:r><w:rPr><w:rFonts w:ascii="TH Sarabun New" w:hAnsi="TH Sarabun New" w:cs="TH Sarabun New"/><w:sz w:val="${sizeHalfPt}"/><w:szCs w:val="${sizeHalfPt}"/><w:cs/></w:rPr><w:tab/></w:r>`;
}

function wParagraph(
  runsXml: string,
  opts?: { jc?: "center" | "right" | "left"; leftIndent?: number; defaultSz?: number }
): string {
  const sz = opts?.defaultSz ?? 22;
  const jcXml = opts?.jc ? `<w:jc w:val="${opts.jc}"/>` : "";
  const indXml =
    opts?.leftIndent !== undefined ? `<w:ind w:left="${opts.leftIndent}"/>` : "";
  return `<w:p><w:pPr>${indXml}${jcXml}<w:rPr><w:rFonts w:ascii="TH Sarabun New" w:hAnsi="TH Sarabun New" w:cs="TH Sarabun New"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/><w:cs/></w:rPr></w:pPr>${runsXml}</w:p>`;
}

const COL_WIDTHS = [704, 3971, 708, 851, 1141, 1040, 1066] as const;

function wTableCell(
  widthDxa: number,
  text: string,
  jc: "center" | "left" | "right",
  opts?: { bold?: boolean; sizeHalfPt?: number }
): string {
  const sz = opts?.sizeHalfPt ?? 22;
  const pContent = text
    ? wRun(text, { bold: opts?.bold, sizeHalfPt: sz })
    : "";
  const jcAttr = jc !== "left" ? `<w:jc w:val="${jc}"/>` : "";
  return `<w:tc><w:tcPr><w:tcW w:w="${widthDxa}" w:type="dxa"/></w:tcPr><w:p><w:pPr>${jcAttr}<w:rPr><w:rFonts w:ascii="TH Sarabun New" w:hAnsi="TH Sarabun New" w:cs="TH Sarabun New"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/><w:cs/></w:rPr></w:pPr>${pContent}</w:p></w:tc>`;
}

function wTableRow(
  cells: Array<{
    text: string;
    jc: "center" | "left" | "right";
    bold?: boolean;
    sizeHalfPt?: number;
  }>
): string {
  const inner = cells
    .map((c, idx) =>
      wTableCell(COL_WIDTHS[idx], c.text, c.jc, {
        bold: c.bold,
        sizeHalfPt: c.sizeHalfPt,
      })
    )
    .join("");
  return `<w:tr><w:trPr><w:jc w:val="center"/></w:trPr>${inner}</w:tr>`;
}

function formatMoney(val: number | null | undefined): string {
  if (val === null || val === undefined) return "";
  return val.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function buildReplacementTable(
  originalTableXml: string,
  pr: ProcurementRequest
): string {
  const firstTrIdx = originalTableXml.indexOf("<w:tr");
  if (firstTrIdx < 0) {
    throw new Error("DOCX table structure invalid: missing <w:tr>");
  }
  const tblPrefix = originalTableXml.slice(0, firstTrIdx);
  const trMatches = originalTableXml.match(/<w:tr\b[\s\S]*?<\/w:tr>/g);
  if (!trMatches || trMatches.length === 0) {
    throw new Error("DOCX table structure invalid: missing header row");
  }
  const headerRow = trMatches[0];

  const vatMode = pr.vatMode ?? "none";
  const isBlankQuote = vatMode === "blank";
  const computed = computeProcurementTotals(pr.items, vatMode);
  const subtotalAmount =
    pr.subtotalAmount !== undefined ? pr.subtotalAmount : computed.subtotalAmount;
  const vatAmount =
    pr.vatAmount !== undefined ? pr.vatAmount : computed.vatAmount;
  const totalAmount = isBlankQuote ? null : pr.totalAmount ?? computed.totalAmount;

  const dataRows: string[] = [];
  let mainSeq = 0;

  for (const item of pr.items) {
    if (!item.isSubItem) mainSeq += 1;
    const isHeaderOnly =
      item.qty <= 0 && item.unitPrice <= 0 && item.totalPrice <= 0;
    const itemText = item.spec ? `${item.name} (${item.spec})` : item.name;

    dataRows.push(
      wTableRow([
        { text: item.isSubItem ? "" : String(mainSeq), jc: "center" },
        {
          text: item.isSubItem ? `  ${itemText}` : itemText,
          jc: "left",
          sizeHalfPt: item.isSubItem ? 20 : 22,
        },
        { text: item.qty > 0 ? String(item.qty) : "", jc: "center" },
        {
          text: item.qty > 0 || item.unit ? item.unit : "",
          jc: "center",
        },
        {
          text:
            isBlankQuote || isHeaderOnly || item.unitPrice <= 0
              ? ""
              : formatMoney(item.unitPrice),
          jc: "right",
        },
        {
          text:
            isBlankQuote || isHeaderOnly || item.totalPrice <= 0
              ? ""
              : formatMoney(item.totalPrice),
          jc: "right",
        },
        { text: item.note || "", jc: "center", sizeHalfPt: 20 },
      ])
    );
  }

  const minDataRows = Math.max(8, pr.items.length);
  for (let i = pr.items.length; i < minDataRows; i++) {
    dataRows.push(
      wTableRow([
        { text: "", jc: "center" },
        { text: "", jc: "left" },
        { text: "", jc: "center" },
        { text: "", jc: "center" },
        { text: "", jc: "right" },
        { text: "", jc: "right" },
        { text: "", jc: "center" },
      ])
    );
  }

  // 3 Summary Rows
  dataRows.push(
    wTableRow([
      { text: "", jc: "center" },
      { text: "ราคาก่อนรวมภาษีมูลค่าเพิ่ม", jc: "left" },
      { text: "", jc: "center" },
      { text: "", jc: "center" },
      { text: "", jc: "right" },
      { text: isBlankQuote ? "" : formatMoney(subtotalAmount), jc: "right" },
      { text: "", jc: "center" },
    ])
  );
  dataRows.push(
    wTableRow([
      { text: "", jc: "center" },
      { text: "ภาษีมูลค่าเพิ่ม", jc: "left" },
      { text: "", jc: "center" },
      { text: "", jc: "center" },
      { text: "", jc: "right" },
      {
        text: isBlankQuote
          ? ""
          : vatMode === "none"
          ? "-"
          : formatMoney(vatAmount),
        jc: vatMode === "none" ? "center" : "right",
      },
      { text: "", jc: "center" },
    ])
  );
  dataRows.push(
    wTableRow([
      { text: "", jc: "center" },
      { text: "รวมเป็นเงินทั้งสิ้น", jc: "left", bold: true },
      { text: "", jc: "center" },
      { text: "", jc: "center" },
      { text: "", jc: "right" },
      {
        text: isBlankQuote ? "" : formatMoney(totalAmount),
        jc: "right",
        bold: true,
      },
      { text: "", jc: "center" },
    ])
  );

  return `${tblPrefix}${headerRow}${dataRows.join("")}</w:tbl>`;
}

export function transformDocumentXml(
  rawXml: string,
  pr: ProcurementRequest
): string {
  const bodyMatch = rawXml.match(/<w:body>([\s\S]*)<\/w:body>/);
  if (!bodyMatch) {
    throw new Error("DOCX template missing <w:body>");
  }
  const bodyInner = bodyMatch[1];
  const tokens = bodyInner.match(
    /<w:p(?:\b[^>]*)?>[\s\S]*?<\/w:p>|<w:p\b[^>]*\/>|<w:tbl>[\s\S]*?<\/w:tbl>|<w:sectPr[\s\S]*?<\/w:sectPr>/g
  );
  if (!tokens || tokens.length !== 38 || tokens.join("") !== bodyInner) {
    throw new Error(
      `DOCX template layout mismatch (expected 38 tokens, got ${
        tokens?.length ?? 0
      })`
    );
  }

  const deptLabel =
    pr.departmentSub && pr.departmentSub.trim() && pr.departmentSub !== "-"
      ? pr.departmentSub.trim()
      : "กองบริหารงานสำนักฯ";
  const tel = pr.requesterTel || "50400";
  const sarabanText = `${pr.sarabanPrefix || "อว 660206.1/"}${pr.docSeq || ""}`;
  const docDateText = pr.docDateText || formatThaiFullDate(pr.createdAt);
  const materialType =
    pr.materialTypeLabel ||
    (pr.type === "hire_contractor" ? "ค่าจ้างเหมา" : "วัสดุ/อะไหล่ซ่อมบำรุง");
  const usageText = pr.usageFor || pr.reason || pr.subject;
  const neededDate = pr.neededDateText || "....................";
  const coSignerName = pr.coSignerName || "นายประหยัด สืบเมืองซ้าย";
  const coSignerPosition =
    pr.coSignerPosition || "รักษาการผู้อำนวยการกองบริหารงานฯ";

  const officialCreatedByName = resolveOfficialFullName(SEED_USERS, {
    email: pr.createdBy,
    fallbackName: pr.createdByName,
  });
  const committee = pr.committeeMembers ?? [];
  const committee1 = committee[0] || officialCreatedByName || "";
  const committee2 = committee[1] || "";
  const committee3 = committee[2] || "";

  // [2] ส่วนงาน ... สำนักบริการวิชาการ โทร. ...
  tokens[2] = wParagraph(
    `${wRun("ส่วนงาน ", { bold: true })}${wRun(
      `${deptLabel} สำนักบริการวิชาการ โทร. ${tel}  `
    )}`
  );

  // [3] ที่ ... วันที่ ...
  tokens[3] = wParagraph(
    `${wRun("ที่ ", { bold: true })}${wRun(sarabanText)}${wTab()}${wTab()}${wTab()}${wTab()}${wRun(
      "วันที่",
      { bold: true }
    )}${wRun(`  ${docDateText}`)}`
  );

  // [6] Indented Section (1) body
  tokens[6] = wParagraph(
    `${wTab()}${wRun(
      `ด้วยข้าพเจ้ามีความจำเป็นต้องใช้วัสดุ/จ้างเหมา ${materialType} สำหรับ ${usageText} โดยต้องการใช้วัสดุ/จ้างเหมา วันที่ ${neededDate} ดังรายละเอียดต่อไปนี้`,
      { sizeHalfPt: 24 }
    )}`
  );

  // [7] 7-Column Table
  tokens[7] = buildReplacementTable(tokens[7], pr);

  // [10] Dual signer signature lines
  tokens[10] = wParagraph(
    `${wTab(24)}${wRun(
      "ลงชื่อ.......................................................เจ้าของเรื่อง"
    )}${wTab()}${wTab()}${wRun("                  ")}${wRun(
      `ลงชื่อ............................................ ${coSignerPosition}`
    )}`,
    { leftIndent: -360 }
  );

  // [11] Dual signer printed names
  tokens[11] = wParagraph(
    `${wRun("          ")}${wRun(`(${officialCreatedByName})`)}${wTab()}${wTab()}${wTab()}${wRun(
      "           "
    )}${wTab()}${wTab()}${wRun("            ")}${wRun(`(${coSignerName})`)}`
  );

  // [17] Section (2) reject line + Committee #1
  tokens[17] = wParagraph(
    `${wRun(
      "    (   ) พิจารณาไม่เห็นชอบเพราะ..............................."
    )}${wTab()}${wTab()}${wTab()}${wRun(
      `     1. ${committee1} ประธานกรรมการ`
    )}`
  );

  // [18] Section (2) signer line + Committee #2
  tokens[18] = wParagraph(
    `${wTab()}${wRun(
      "ลงชื่อ.........................................................."
    )}${wTab()}${wTab()}${wTab()}${
      committee2
        ? wRun(`     2. ${committee2} กรรมการ`)
        : `${wRun("     2. ")}${wTab()}${wTab()}${wTab()}${wRun("กรรมการ")}`
    }`
  );

  // [19] Section (2) title + Committee #3
  tokens[19] = wParagraph(
    `${wTab()}${wRun(
      "      ผู้อำนวยการกองบริหารงานสำนักฯ"
    )}${wTab()}${wTab()}${wTab()}${
      committee3
        ? wRun(`     3. ${committee3} กรรมการ`)
        : `${wRun("     3.")}${wTab()}${wTab()}${wTab()}${wRun("กรรมการ")}`
    }`
  );

  return rawXml.replace(
    /<w:body>[\s\S]*<\/w:body>/,
    `<w:body>${tokens.join("")}</w:body>`
  );
}

export function generateProcurementDocxBuffer(
  pr: ProcurementRequest
): Buffer {
  const templatePath = path.join(
    process.cwd(),
    "public",
    "templates",
    "procurement-request-template.docx"
  );
  const templateBuf = fs.readFileSync(templatePath);
  const entries = readZipEntries(templateBuf);

  let replacedDoc = false;
  for (const entry of entries) {
    if (entry.name === "word/document.xml") {
      const rawBuf =
        entry.method === 0
          ? entry.compData
          : zlib.inflateRawSync(entry.compData);
      const nextXml = transformDocumentXml(rawBuf.toString("utf8"), pr);
      const nextUncomp = Buffer.from(nextXml, "utf8");
      const nextComp = zlib.deflateRawSync(nextUncomp);

      entry.method = 8;
      entry.flags = 0;
      entry.crc32 = crc32(nextUncomp);
      entry.uncompSize = nextUncomp.length;
      entry.compSize = nextComp.length;
      entry.compData = nextComp;
      replacedDoc = true;
      break;
    }
  }

  if (!replacedDoc) {
    throw new Error("DOCX template missing word/document.xml");
  }

  return writeZipEntries(entries);
}
