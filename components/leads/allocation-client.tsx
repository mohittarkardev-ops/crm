"use client";

import { useEffect, useMemo, useState } from "react";
import { Search, UserCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { CustomSelect } from "@/components/ui/custom-select";
import { CONTROL } from "@/components/ui/field";
import { TablePagination } from "@/components/ui/table-pagination";
import { toast } from "@/components/ui/toaster";
import { bulkAllocateLeads } from "@/lib/actions/rate-matrices";
import { cn } from "@/lib/cn";
import type { MasterDropdownBundle } from "@/lib/data/masters";
import type { ExtendedMasterDataRow } from "@/lib/data/rate-matrices";
import { formatDate } from "@/lib/format";

export function AllocationClient({
  initialRows,
  staffList,
  dropdowns,
}: {
  initialRows: ExtendedMasterDataRow[];
  staffList: { id: string; name: string }[];
  dropdowns: MasterDropdownBundle;
}) {
  const [rows, setRows] = useState<ExtendedMasterDataRow[]>(initialRows);
  useEffect(() => {
    setRows(initialRows);
  }, [initialRows]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [targetStaffId, setTargetStaffId] = useState(staffList[0]?.id ?? "");
  const [onlyUnassigned, setOnlyUnassigned] = useState(true);
  const [cityFilter, setCityFilter] = useState("");
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  useEffect(() => {
    setPage(1);
  }, [onlyUnassigned, cityFilter, query]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (onlyUnassigned && r.allocated_to_user) return false;
      if (cityFilter && (r.city ?? "").toUpperCase() !== cityFilter) return false;
      if (!q) return true;
      return (
        r.registration_no.toLowerCase().includes(q) ||
        (r.allocated_to_user ?? "").toLowerCase().includes(q) ||
        (r.manufacturer_name ?? "").toLowerCase().includes(q) ||
        (r.model ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, onlyUnassigned, cityFilter, query]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const visibleSlice = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  function toggleAll() {
    if (selectedIds.size === visibleSlice.length && visibleSlice.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleSlice.map((r) => r.id)));
    }
  }

  function toggleOne(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleAllocate() {
    if (selectedIds.size === 0) {
      toast("Select at least one lead to allocate.", "error");
      return;
    }
    const staff = staffList.find((s) => s.id === targetStaffId);
    if (!staff) {
      toast("Select a staff member.", "error");
      return;
    }
    setBusy(true);
    const ids = Array.from(selectedIds);
    const res = await bulkAllocateLeads(ids, staff.id, staff.name);
    setBusy(false);
    if (!res.ok) {
      toast(res.error ?? "Allocation failed.", "error");
      return;
    }
    setRows((prev) =>
      prev.map((r) => (selectedIds.has(r.id) ? { ...r, allocated_to_user: staff.name } : r)),
    );
    setSelectedIds(new Set());
    toast(res.message ?? "Allocated.");
  }

  return (
    <Card>
      <CardHeader
        title={
          <div>
            <span>Lead Allocation Desk</span>
            <p className="mt-0.5 text-xs font-normal text-ink-muted">
              Bulk-assign unassigned leads by City/RTO, Manufacturer, or Due Date to telecallers.
            </p>
          </div>
        }
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-48">
              <CustomSelect
                value={targetStaffId}
                onChange={setTargetStaffId}
                searchable
                options={staffList.map((s) => ({ value: s.id, label: s.name }))}
                placeholder="Select staff"
                className="h-9 text-xs"
              />
            </div>
            <Button
              type="button"
              variant="primary"
              className="h-9 px-3.5 text-xs"
              loading={busy}
              disabled={selectedIds.size === 0}
              onClick={() => void handleAllocate()}
            >
              <UserCheck size={14} />
              Allocate ({selectedIds.size})
            </Button>
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-60">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search reg no, make, model…"
              className={cn(CONTROL, "h-9 pl-8 text-xs")}
            />
          </div>
          <div className="w-44">
            <CustomSelect
              value={cityFilter}
              onChange={setCityFilter}
              options={[
                { value: "", label: "All cities" },
                ...dropdowns.cities.map((c) => ({ value: c.name, label: `${c.name} (${c.rtoCode})` })),
              ]}
              className="h-9 text-xs"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-ink">
            <input
              type="checkbox"
              checked={onlyUnassigned}
              onChange={(e) => setOnlyUnassigned(e.target.checked)}
            />
            Unassigned only
          </label>
        </div>
        <span className="text-xs text-ink-muted tabular-nums">{filtered.length} leads</span>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-divider text-ink-muted whitespace-nowrap">
              <th className="py-2.5 pr-3 w-8">
                <input
                  type="checkbox"
                  checked={visibleSlice.length > 0 && selectedIds.size === visibleSlice.length}
                  onChange={toggleAll}
                />
              </th>
              <th className="py-2.5 pr-4 font-medium">Reg. No</th>
              <th className="py-2.5 pr-4 font-medium">Allocated To</th>
              <th className="py-2.5 pr-4 font-medium">City</th>
              <th className="py-2.5 pr-4 font-medium">Due Date</th>
              <th className="py-2.5 pr-4 font-medium">Vehicle</th>
              <th className="py-2.5 pr-4 font-medium">Insurer</th>
              <th className="py-2.5 pr-4 font-medium text-right">Age</th>
              <th className="py-2.5 pr-4 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-divider/60">
            {visibleSlice.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-ink-muted">
                  No leads to allocate.
                </td>
              </tr>
            ) : (
              visibleSlice.map((r) => (
                <tr key={r.id} className="hover:bg-surface-muted/40 transition-colors whitespace-nowrap">
                  <td className="py-2.5 pr-3">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(r.id)}
                      onChange={() => toggleOne(r.id)}
                    />
                  </td>
                  <td className="py-2.5 pr-4 font-mono font-bold text-ink">{r.registration_no}</td>
                  <td className="py-2.5 pr-4 text-ink">
                    {r.allocated_to_user ? (
                      <Chip tone="positive">{r.allocated_to_user}</Chip>
                    ) : (
                      <span className="text-ink-faint">Unassigned</span>
                    )}
                  </td>
                  <td className="py-2.5 pr-4 text-ink-muted">{r.city || "—"}</td>
                  <td className="py-2.5 pr-4 tabular-nums text-ink">
                    {r.insurance_due_date ? formatDate(r.insurance_due_date) : "—"}
                  </td>
                  <td className="py-2.5 pr-4 text-ink-muted">
                    {[r.manufacturer_name, r.model, r.variant].filter(Boolean).join(" · ") || "—"}
                  </td>
                  <td className="py-2.5 pr-4 text-ink-muted max-w-[160px] truncate">
                    {r.insurance_company_name || "—"}
                  </td>
                  <td className="py-2.5 pr-4 text-right tabular-nums text-ink-muted">
                    {r.vehicle_age ?? "—"}
                  </td>
                  <td className="py-2.5 pr-4">
                    <Chip tone="neutral">{r.renewal_status || "New"}</Chip>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <TablePagination
        total={filtered.length}
        page={safePage}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
    </Card>
  );
}
