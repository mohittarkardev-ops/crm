import { redirect } from "next/navigation";

/**
 * Data Grid has been retired and superseded by Master Data (`/masters/data`).
 * Redirects any legacy links or bookmarks cleanly.
 */
export default function DataGridPage() {
  redirect("/masters/data");
}
