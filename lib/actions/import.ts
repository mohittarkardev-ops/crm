"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { audit, authorize, dbMessage } from "@/lib/actions/shared";

/**
 * Server actions for Data Transfer: Master Data Bulk Import, Undo, & Bulk Vehicle Lookup.
 */

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_RETURNED_ERRORS = 50;

function normalizeReg(raw: unknown): string | null {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const cleaned = String(raw).toUpperCase().replace(/\s+/g, "").replace(/[^A-Z0-9-]/g, "");
  return cleaned.length >= 4 && cleaned.length <= 20 ? cleaned : null;
}

function parseNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === "") return null;
  const num = typeof raw === "number" ? raw : Number(String(raw).replace(/,/g, "").replace(/%/g, "").trim());
  return Number.isFinite(num) ? num : null;
}

function parseBool(raw: unknown): boolean {
  if (typeof raw === "boolean") return raw;
  const s = String(raw ?? "").trim().toLowerCase();
  return s === "true" || s === "yes" || s === "1" || s === "y" || s === "hot";
}

function cleanText(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  return s.length > 0 ? s : null;
}

/** Parses YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, or Excel serial numbers. */
function parseFlexibleDate(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number") {
    const excelEpoch = new Date(Date.UTC(1899, 11, 30));
    const d = new Date(excelEpoch.getTime() + raw * 86_400_000);
    return !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : null;
  }

  const str = String(raw).trim();
  if (!str) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

  const dmyMatch = /^(\d{1,2})[\/\.-](\d{1,2})[\/\.-](\d{4})$/.exec(str);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, "0");
    const month = dmyMatch[2].padStart(2, "0");
    const year = dmyMatch[3];
    return `${year}-${month}-${day}`;
  }

  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

/** Starts a new Master Data bulk import batch and returns the batchId. */
export async function startImportBatch(
  fileName: string,
  totalRows: number,
): Promise<{ ok: true; batchId: string } | { ok: false; error: string }> {
  const auth = await authorize("import.import");
  if (!auth.staff) return { ok: false, error: auth.error.error ?? "Permission denied." };
  const staff = auth.staff;
  const db = await createClient();

  const { data, error } = await db
    .from("import_batches")
    .insert({
      kind: "import",
      file_name: fileName || "master_data_import",
      total_rows: totalRows,
      status: "running",
      created_by: staff.id,
    })
    .select("id")
    .single();

  if (error || !data) {
    return { ok: false, error: `Could not initialize import batch: ${error?.message}` };
  }

  await audit(db, staff.id, "import.start", "import_batch", data.id);
  return { ok: true, batchId: data.id as string };
}

export type ChunkRow = Record<string, unknown>;

function buildMasterDataPayload(row: ChunkRow, regNo: string, isNew: boolean): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    registration_no: regNo,
    updated_at: new Date().toISOString(),
  };

  const textFields = [
    "owner_name",
    "contact_number",
    "alternate_mobile",
    "permanent_address",
    "city",
    "manufacturer_name",
    "model",
    "variant",
    "fuel_type",
    "chassis_no",
    "engine_no",
    "insurance_company_name",
    "policy_type",
    "insurance_type",
    "policy_number",
    "addon_plan",
    "allocated_to_user",
    "renewal_status",
    "remark",
  ] as const;

  for (const key of textFields) {
    if (row[key] !== undefined) {
      const val = cleanText(row[key]);
      if (val !== null) {
        payload[key] = key === "city" ? val.toUpperCase() : val;
      }
    }
  }

  const numberFields = [
    "yom",
    "cubic_capacity",
    "idv",
    "cng_idv",
    "ncb",
    "previous_ncb",
    "previous_claim_amount",
    "previous_year_premium",
    "discount",
    "addon_rate",
    "fix_premium",
  ] as const;

  for (const key of numberFields) {
    if (row[key] !== undefined) {
      const val = parseNumber(row[key]);
      if (val !== null) {
        payload[key] = key === "yom" || key === "cubic_capacity" ? Math.round(val) : val;
      }
    }
  }

  if (row.date_of_registration !== undefined) {
    const d = parseFlexibleDate(row.date_of_registration);
    if (d) payload.date_of_registration = d;
  }
  if (row.insurance_due_date !== undefined) {
    const d = parseFlexibleDate(row.insurance_due_date);
    if (d) payload.insurance_due_date = d;
  }
  if (row.is_hot !== undefined) {
    payload.is_hot = parseBool(row.is_hot);
  }

  if (isNew && !payload.renewal_status) {
    payload.renewal_status = "New";
  }

  return payload;
}

/** Processes one chunk of mapped Master Data records using batched DB lookups and writes. */
export async function importChunk(
  batchId: string,
  rows: ChunkRow[],
  options: { updateExisting: boolean; autoLinkClients?: boolean },
): Promise<{
  ok: boolean;
  inserted: number;
  updated: number;
  skipped: number;
  errors: string[];
  warnings?: string[];
}> {
  const auth = await authorize("import.import");
  if (!auth.staff) {
    return {
      ok: false,
      inserted: 0,
      updated: 0,
      skipped: 0,
      errors: [auth.error.error ?? "Permission denied."],
    };
  }
  if (!UUID_REGEX.test(batchId)) {
    return { ok: false, inserted: 0, updated: 0, skipped: 0, errors: ["Invalid batch ID."] };
  }
  if (rows.length === 0) {
    return { ok: true, inserted: 0, updated: 0, skipped: 0, errors: [] };
  }

  const db = await createClient();
  const errorList: string[] = [];
  const pushErr = (msg: string) => {
    if (errorList.length < MAX_RETURNED_ERRORS) errorList.push(msg);
  };

  let insertedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  // Dedupe within chunk by normalized registration_no
  const deduped = new Map<string, ChunkRow>();
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const regNo = normalizeReg(row.registration_no ?? row.vehicle_reg_no);
    if (!regNo) {
      skippedCount++;
      pushErr(`Row ${i + 1}: Missing or invalid registration number.`);
      continue;
    }
    deduped.set(regNo, row);
  }

  const regList = Array.from(deduped.keys());
  if (regList.length === 0) {
    return { ok: true, inserted: 0, updated: 0, skipped: skippedCount, errors: errorList };
  }

  // Fetch existing master_data rows by registration_no
  const existingMap = new Map<string, string>();
  for (let i = 0; i < regList.length; i += 200) {
    const slice = regList.slice(i, i + 200);
    const { data, error } = await db
      .from("master_data")
      .select("id, registration_no")
      .in("registration_no", slice);
    if (error) {
      return {
        ok: false,
        inserted: 0,
        updated: 0,
        skipped: rows.length,
        errors: [`Lookup failed: ${dbMessage(error)}`],
      };
    }
    for (const r of data ?? []) {
      existingMap.set(String(r.registration_no).toUpperCase(), r.id as string);
    }
  }

  const toInsert: Record<string, unknown>[] = [];
  const toUpdate: { id: string; payload: Record<string, unknown>; regNo: string }[] = [];

  for (const [regNo, row] of deduped.entries()) {
    const existingId = existingMap.get(regNo);
    if (existingId) {
      if (options.updateExisting) {
        toUpdate.push({
          id: existingId,
          regNo,
          payload: buildMasterDataPayload(row, regNo, false),
        });
      } else {
        skippedCount++;
      }
    } else {
      toInsert.push(buildMasterDataPayload(row, regNo, true));
    }
  }

  const createdIds: string[] = [];

  // Batch insert new master_data rows
  for (let i = 0; i < toInsert.length; i += 100) {
    const slice = toInsert.slice(i, i + 100);
    const ins = await db.from("master_data").insert(slice).select("id");
    if (ins.error) {
      for (const item of slice) {
        const single = await db.from("master_data").insert(item).select("id").single();
        if (single.error) {
          skippedCount++;
          pushErr(`${item.registration_no}: ${dbMessage(single.error)}`);
        } else if (single.data) {
          insertedCount++;
          createdIds.push(single.data.id as string);
        }
      }
    } else {
      const ids = (ins.data ?? []).map((r) => r.id as string);
      insertedCount += ids.length;
      createdIds.push(...ids);
    }
  }

  // Update existing master_data rows
  for (const item of toUpdate) {
    const upd = await db.from("master_data").update(item.payload).eq("id", item.id);
    if (upd.error) {
      skippedCount++;
      pushErr(`${item.regNo}: ${dbMessage(upd.error)}`);
    } else {
      updatedCount++;
    }
  }

  // Track batch counters & created IDs in import_batches
  const { data: batchRow } = await db
    .from("import_batches")
    .select("inserted_rows, updated_rows, skipped_rows, notes")
    .eq("id", batchId)
    .maybeSingle();

  const existingIds = extractBatchIds(batchRow?.notes as string | null);
  const mergedIds = Array.from(new Set([...existingIds, ...createdIds]));

  await db
    .from("import_batches")
    .update({
      inserted_rows: Number(batchRow?.inserted_rows ?? 0) + insertedCount,
      updated_rows: Number(batchRow?.updated_rows ?? 0) + updatedCount,
      skipped_rows: Number(batchRow?.skipped_rows ?? 0) + skippedCount,
      notes: mergedIds.length > 0 ? `[MASTER_IDS:${JSON.stringify(mergedIds)}]` : null,
    })
    .eq("id", batchId);

  return {
    ok: true,
    inserted: insertedCount,
    updated: updatedCount,
    skipped: skippedCount,
    errors: errorList,
  };
}

function extractBatchIds(notes: string | null | undefined): string[] {
  if (!notes) return [];
  const match = /\[MASTER_IDS:(\[[^\]]*\])\]/.exec(notes);
  if (!match) return [];
  try {
    const parsed = JSON.parse(match[1]);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** Completes the batch status while preserving created Master Data IDs for undo. */
export async function finishImportBatch(
  batchId: string,
  status: "done" | "failed",
  notes?: string,
): Promise<{ ok: boolean; message?: string }> {
  const auth = await authorize("import.import");
  if (!auth.staff) return { ok: false, message: auth.error.error };
  if (!UUID_REGEX.test(batchId)) return { ok: false, message: "Invalid batch ID." };
  const staff = auth.staff;
  const db = await createClient();

  const { data: batchRow } = await db
    .from("import_batches")
    .select("notes")
    .eq("id", batchId)
    .maybeSingle();
  const ids = extractBatchIds(batchRow?.notes as string | null);
  const idSuffix = ids.length > 0 ? ` [MASTER_IDS:${JSON.stringify(ids)}]` : "";
  const combinedNotes = `${notes || ""}${idSuffix}`.trim() || null;

  await db
    .from("import_batches")
    .update({
      status,
      notes: combinedNotes,
      finished_at: new Date().toISOString(),
    })
    .eq("id", batchId);

  await audit(db, staff.id, "import.finish", "import_batch", batchId);

  revalidatePath("/", "layout");
  return { ok: true, message: `Batch ${batchId} marked as ${status}.` };
}

/** Rolls back a Master Data import batch cleanly. */
export async function undoImportBatch(
  batchId: string,
): Promise<{ ok: boolean; message: string }> {
  const auth = await authorize("import.import");
  if (!auth.staff) return { ok: false, message: auth.error.error ?? "Permission denied." };
  const staff = auth.staff;
  const db = await createClient();

  if (!UUID_REGEX.test(batchId)) return { ok: false, message: "Invalid batch ID." };

  const { data: batch } = await db
    .from("import_batches")
    .select("status, notes")
    .eq("id", batchId)
    .maybeSingle();
  if (!batch) return { ok: false, message: "Import batch not found." };
  if (batch.status === "undone") return { ok: false, message: "This batch was already undone." };

  const masterIds = extractBatchIds(batch.notes as string | null);
  for (let i = 0; i < masterIds.length; i += 200) {
    const slice = masterIds.slice(i, i + 200);
    const del = await db.from("master_data").delete().in("id", slice);
    if (del.error) {
      return { ok: false, message: `Failed to remove Master Data rows: ${dbMessage(del.error)}` };
    }
  }

  await db
    .from("import_batches")
    .update({ status: "undone", notes: "Undone by admin." })
    .eq("id", batchId);

  await audit(db, staff.id, "import.undo", "import_batch", batchId);

  revalidatePath("/", "layout");
  return {
    ok: true,
    message:
      masterIds.length > 0
        ? `Import batch undone. Removed ${masterIds.length} Master Data record(s).`
        : "Import batch marked as undone.",
  };
}

/**
 * Bulk lookup Master Data records by registration numbers or policy numbers.
 * Also returns which normalized identifiers did not match any record.
 */
export async function bulkLookupPolicies(
  rawIdentifiers: string[],
  requestedColumns: string[],
): Promise<
  | { ok: true; rows: Record<string, unknown>[]; searchedCount: number; unmatched: string[] }
  | { ok: false; error: string }
> {
  const auth = await authorize("import.lookup");
  if (!auth.staff) return { ok: false, error: auth.error.error ?? "Permission denied." };
  const db = await createClient();

  const cleanList = Array.from(
    new Set(
      rawIdentifiers
        .map((id) => id.toUpperCase().replace(/\s+/g, "").replace(/[^A-Z0-9-]/g, ""))
        .filter((id) => id.length >= 3),
    ),
  );

  if (cleanList.length === 0) {
    return { ok: false, error: "No valid registration or policy numbers found." };
  }

  const matchedRows: Record<string, unknown>[] = [];
  const chunkSize = 200;

  for (let i = 0; i < cleanList.length; i += chunkSize) {
    const chunk = cleanList.slice(i, i + chunkSize);
    const quoted = chunk.map((v) => `"${v}"`).join(",");
    const { data, error } = await db
      .from("master_data")
      .select(
        `id, registration_no, owner_name, contact_number, city, manufacturer_name, model, variant,
         fuel_type, insurance_company_name, policy_type, policy_number, insurance_due_date,
         idv, ncb, discount, addon_plan, fix_premium, allocated_to_user, renewal_status,
         permanent_address, chassis_no, engine_no, cubic_capacity, yom, remark`,
      )
      .or(`registration_no.in.(${quoted}),policy_number.in.(${quoted})`);

    if (error) {
      return { ok: false, error: `Lookup query failed: ${error.message}` };
    }
    if (data) {
      matchedRows.push(...(data as Record<string, unknown>[]));
    }
  }

  const matchedTokens = new Set<string>();
  for (const r of matchedRows) {
    if (r.registration_no) {
      matchedTokens.add(String(r.registration_no).toUpperCase().replace(/\s+/g, "").replace(/[^A-Z0-9-]/g, ""));
    }
    if (r.policy_number) {
      matchedTokens.add(String(r.policy_number).toUpperCase().replace(/\s+/g, "").replace(/[^A-Z0-9-]/g, ""));
    }
  }
  const unmatched = cleanList.filter((id) => !matchedTokens.has(id));

  const formattedRows = matchedRows.map((r) => {
    const out: Record<string, unknown> = {};
    for (const col of requestedColumns) {
      out[col] = r[col] ?? "";
    }
    return out;
  });

  return { ok: true, rows: formattedRows, searchedCount: cleanList.length, unmatched };
}
