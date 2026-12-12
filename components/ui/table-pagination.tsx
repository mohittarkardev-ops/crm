"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { CustomSelect } from "@/components/ui/custom-select";

export function TablePagination({
  total,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
}: {
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (next: number) => void;
  onPageSizeChange: (nextSize: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(total, safePage * pageSize);

  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-divider pt-3 text-xs text-ink-muted">
      <div className="flex items-center gap-2">
        <span>Rows per page</span>
        <div className="w-20">
          <CustomSelect
            value={String(pageSize)}
            onChange={(val) => {
              onPageSizeChange(Number(val));
              onPageChange(1);
            }}
            options={[25, 50, 100, 250].map((sz) => ({ value: String(sz), label: String(sz) }))}
            className="h-8 text-xs"
          />
        </div>
        <span className="tabular-nums">
          {start}–{end} of {total}
        </span>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="inline-flex h-8 items-center gap-1 rounded-control border border-divider bg-surface-strong px-2.5 font-medium text-ink disabled:opacity-40 hover:bg-surface-muted"
        >
          <ChevronLeft size={14} />
          Prev
        </button>
        <span className="px-2 tabular-nums font-medium text-ink">
          Page {safePage} of {totalPages}
        </span>
        <button
          type="button"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="inline-flex h-8 items-center gap-1 rounded-control border border-divider bg-surface-strong px-2.5 font-medium text-ink disabled:opacity-40 hover:bg-surface-muted"
        >
          Next
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}
