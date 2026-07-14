import { useState, useMemo } from "react";
import { ChevronLeft, ChevronRight, ArrowUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { TableSkeleton } from "./Skeleton";
import { EmptyState } from "./EmptyState";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: string;
  width?: string;
  align?: "start" | "end" | "center";
  sortable?: boolean;
  render: (row: T) => React.ReactNode;
  accessor?: (row: T) => string | number;
}

export interface DataTableBulkSelection<T> {
  selectedKeys: ReadonlySet<string>;
  isRowSelectable: (row: T) => boolean;
  onToggleKey: (key: string, selected: boolean) => void;
}

interface Props<T> {
  data: T[] | undefined;
  columns: Column<T>[];
  loading?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  pageSize?: number;
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  bulkSelection?: DataTableBulkSelection<T>;
  /** Wider vertical rhythm for dashboard-style tables (e.g. Leads). */
  density?: "default" | "comfortable";
}

export function DataTable<T>({
  data,
  columns,
  loading,
  emptyTitle = "لا توجد بيانات",
  emptyDescription,
  pageSize = 10,
  rowKey,
  onRowClick,
  bulkSelection,
  density = "default",
}: Props<T>) {
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ key: string; dir: "asc" | "desc" } | null>(null);

  const sorted = useMemo(() => {
    if (!data || !sort) return data;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.accessor) return data;
    return [...data].sort((a, b) => {
      const av = col.accessor!(a),
        bv = col.accessor!(b);
      if (av < bv) return sort.dir === "asc" ? -1 : 1;
      if (av > bv) return sort.dir === "asc" ? 1 : -1;
      return 0;
    });
  }, [data, sort, columns]);

  const total = sorted?.length ?? 0;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const current = page > pages ? 1 : page;
  const slice = sorted?.slice((current - 1) * pageSize, current * pageSize);

  const selectableOnPage = useMemo(() => {
    if (!bulkSelection || !slice) return [];
    return slice.filter((row) => bulkSelection.isRowSelectable(row));
  }, [bulkSelection, slice]);

  const pageSelectableKeys = useMemo(
    () => selectableOnPage.map((row) => rowKey(row)),
    [selectableOnPage, rowKey],
  );

  const selectedOnPageCount = useMemo(() => {
    if (!bulkSelection) return 0;
    return pageSelectableKeys.filter((k) => bulkSelection.selectedKeys.has(k)).length;
  }, [bulkSelection, pageSelectableKeys]);

  const allPageSelected =
    pageSelectableKeys.length > 0 && selectedOnPageCount === pageSelectableKeys.length;
  const somePageSelected = selectedOnPageCount > 0 && !allPageSelected;

  const cellPad = density === "comfortable" ? "px-6 py-5" : "px-6 py-4";
  const headPad = density === "comfortable" ? "px-6 py-4" : "px-6 py-3.5";

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-elev">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-muted/40 text-muted-foreground">
              {bulkSelection ? (
                <th className={cn("w-12 text-center", headPad)} aria-label="تحديد الصفحة">
                  {pageSelectableKeys.length > 0 ? (
                    <div className="flex justify-center" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={
                          allPageSelected ? true : somePageSelected ? "indeterminate" : false
                        }
                        onCheckedChange={(v) => {
                          const select = v === true;
                          for (const k of pageSelectableKeys) {
                            bulkSelection.onToggleKey(k, select);
                          }
                        }}
                        className="border-muted-foreground/50"
                      />
                    </div>
                  ) : null}
                </th>
              ) : null}
              {columns.map((c) => (
                <th
                  key={c.key}
                  style={{ width: c.width }}
                  className={cn(
                    headPad,
                    "text-xs font-semibold uppercase tracking-wider",
                    c.align === "end"
                      ? "text-end"
                      : c.align === "center"
                        ? "text-center"
                        : "text-start",
                  )}
                >
                  {c.sortable ? (
                    <button
                      onClick={() =>
                        setSort((s) =>
                          s?.key === c.key
                            ? { key: c.key, dir: s.dir === "asc" ? "desc" : "asc" }
                            : { key: c.key, dir: "asc" },
                        )
                      }
                      className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                    >
                      {c.header}
                      <ArrowUpDown className="h-3 w-3" />
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          {!loading && slice && slice.length > 0 && (
            <tbody className="divide-y divide-border/80">
              {slice.map((row) => (
                <tr
                  key={rowKey(row)}
                  onClick={() => onRowClick?.(row)}
                  className={cn(
                    "transition-colors",
                    onRowClick && "cursor-pointer hover:bg-muted/50",
                  )}
                >
                  {bulkSelection ? (
                    <td
                      className={cn("w-12 text-center", cellPad)}
                      onClick={(e) => e.stopPropagation()}
                    >
                      {bulkSelection.isRowSelectable(row) ? (
                        <div className="flex justify-center">
                          <Checkbox
                            checked={bulkSelection.selectedKeys.has(rowKey(row))}
                            onCheckedChange={(v) => {
                              bulkSelection.onToggleKey(rowKey(row), v === true);
                            }}
                            className="border-muted-foreground/50"
                          />
                        </div>
                      ) : null}
                    </td>
                  ) : null}
                  {columns.map((c) => (
                    <td
                      key={c.key}
                      className={cn(
                        cellPad,
                        "text-foreground",
                        c.align === "end"
                          ? "text-end"
                          : c.align === "center"
                            ? "text-center"
                            : "text-start",
                      )}
                    >
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          )}
        </table>
        {loading && <TableSkeleton rows={8} cols={columns.length + (bulkSelection ? 1 : 0)} />}
        {!loading && (!slice || slice.length === 0) && (
          <EmptyState title={emptyTitle} description={emptyDescription} />
        )}
      </div>

      {!loading && total > pageSize && (
        <div className="flex items-center justify-between border-t border-border bg-muted/20 px-6 py-3">
          <div className="text-xs text-muted-foreground num">
            عرض {(current - 1) * pageSize + 1}–{Math.min(current * pageSize, total)} من {total}
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              disabled={current === 1}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <span className="px-3 text-xs font-medium text-foreground num">
              {current} / {pages}
            </span>
            <Button
              variant="ghost"
              size="icon"
              disabled={current === pages}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
