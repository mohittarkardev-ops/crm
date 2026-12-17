"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as XLSX from "xlsx";
import { Download, FileSpreadsheet, Trash2, UploadCloud } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { toast } from "@/components/ui/toaster";

/**
 * Shared row-selection hook for Master tables (Select All visible or all filtered rows).
 */
export function useMasterSelection<T extends { id: string }>(filteredRows: T[], visibleRows: T[]) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Drop stale IDs if rows are deleted or filtered out
  useEffect(() => {
    const valid = new Set(filteredRows.map((r) => r.id));
    setSelectedIds((prev) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of prev) {
        if (valid.has(id)) next.add(id);
        else changed = true;
      }
      return changed ? next : prev;
    });
  }, [filteredRows]);

  const allVisibleSelected =
    visibleRows.length > 0 && visibleRows.every((r) => selectedIds.has(r.id));

  const toggleOne = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleVisible = useCallback(() => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const everyVisible = visibleRows.length > 0 && visibleRows.every((r) => next.has(r.id));
      if (everyVisible) {
        for (const r of visibleRows) next.delete(r.id);
      } else {
        for (const r of visibleRows) next.add(r.id);
      }
      return next;
    });
  }, [visibleRows]);

  const selectAllFiltered = useCallback(() => {
    setSelectedIds(new Set(filteredRows.map((r) => r.id)));
  }, [filteredRows]);

  const clearSelection = useCallback(() => {
    setSelectedIds(new Set());
  }, []);

  return {
    selectedIds,
    allVisibleSelected,
    toggleOne,
    toggleVisible,
    selectAllFiltered,
    clearSelection,
  };
}

/**
 * Exports rows to an Excel (.xlsx) workbook using SheetJS.
 */
export function exportMasterSheet(
  rows: Record<string, unknown>[],
  filenamePrefix: string,
  sheetName: string,
) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, `${filenamePrefix}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/**
 * Global toolbar for Master tables: Bulk Delete Selected, Export Excel/CSV, and Import Excel/CSV.
 */
export function MasterBulkActions({
  canManage,
  selectedCount,
  filteredCount,
  onSelectAllFiltered,
  onClearSelection,
  onBulkDelete,
  onExport,
  onImportRows,
  sampleFilename,
  sampleRows,
  deleting,
}: {
  canManage: boolean;
  selectedCount: number;
  filteredCount: number;
  onSelectAllFiltered: () => void;
  onClearSelection: () => void;
  onBulkDelete: () => Promise<void> | void;
  onExport: () => void;
  onImportRows?: (rows: Record<string, unknown>[]) => Promise<void>;
  sampleFilename?: string;
  sampleRows?: Record<string, unknown>[];
  deleting?: boolean;
}) {
  const [importing, setImporting] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !onImportRows) return;
    setImporting(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: "array", cellDates: true });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
      await onImportRows(json);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not read spreadsheet file.", "error");
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {selectedCount > 0 && canManage && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-control border border-divider bg-surface-muted/60 px-2 py-1">
          <span className="text-[11px] font-semibold text-ink tabular-nums">
            {selectedCount} selected
          </span>
          {selectedCount < filteredCount && (
            <button
              type="button"
              onClick={onSelectAllFiltered}
              className="text-[11px] font-semibold text-ink underline hover:text-accent-strong"
            >
              Select all {filteredCount}
            </button>
          )}
          <button
            type="button"
            onClick={onClearSelection}
            className="text-[11px] text-ink-muted hover:text-ink"
          >
            Clear
          </button>
          <ConfirmButton
            title={`Delete ${selectedCount} selected record${selectedCount === 1 ? "" : "s"}?`}
            ariaLabel="Delete selected records"
            confirmLabel={deleting ? "Deleting…" : "Delete"}
            className="inline-flex h-7 items-center gap-1 rounded-control bg-negative-soft px-2.5 text-[11px] font-semibold text-negative hover:bg-negative hover:text-white transition-colors"
            onConfirm={onBulkDelete}
          >
            <Trash2 size={12} />
            Delete ({selectedCount})
          </ConfirmButton>
        </div>
      )}

      <Button type="button" variant="secondary" className="h-9 px-3 text-xs" onClick={onExport}>
        <Download size={14} />
        {selectedCount > 0 ? `Export (${selectedCount})` : "Export"}
      </Button>

      {canManage && onImportRows && (
        <>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={(e) => void handleFileChange(e)}
          />
          <Button
            type="button"
            variant="secondary"
            className="h-9 px-3 text-xs"
            loading={importing}
            onClick={() => fileRef.current?.click()}
          >
            <UploadCloud size={14} />
            Import
          </Button>
          {sampleRows && sampleRows.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              className="h-9 px-3 text-xs"
              onClick={() => {
                exportMasterSheet(sampleRows, sampleFilename || "sample-import", "Sample");
                toast("Sample import template downloaded.");
              }}
              title="Download sample Excel template"
            >
              <FileSpreadsheet size={14} />
              Sample
            </Button>
          )}
        </>
      )}
    </div>
  );
}
