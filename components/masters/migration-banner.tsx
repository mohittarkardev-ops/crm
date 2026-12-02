import { AlertCircle } from "lucide-react";

export function MasterMigrationBanner({
  table,
  migrationFile = "supabase/migrations/0026_masters_and_master_data.sql",
}: {
  table: string;
  migrationFile?: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-card border border-warning/40 bg-warning-soft/50 p-4 text-xs text-ink">
      <AlertCircle size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-warning" />
      <div className="space-y-1">
        <p className="font-semibold text-ink">Database migration required for {table}</p>
        <p className="text-ink-muted">
          Run <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[11px]">{migrationFile}</code> in your Supabase SQL Editor to enable this Master table.
        </p>
      </div>
    </div>
  );
}
