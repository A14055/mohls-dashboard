import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Building2, MessageSquare, Search, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { runGlobalSearch, type GlobalSearchHit } from "@/core/services/global-search.service";
import { getSupabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const KIND_ICON = {
  office: Building2,
  user: Users,
  lead: MessageSquare,
} as const;

export function TopbarSearch() {
  const nav = useNavigate();
  const [term, setTerm] = useState("");
  const [debounced, setDebounced] = useState("");
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(term.trim()), 280);
    return () => window.clearTimeout(t);
  }, [term]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const searchQ = useQuery({
    queryKey: ["global-search", debounced],
    queryFn: () => runGlobalSearch(getSupabase(), debounced),
    enabled: debounced.length >= 2,
    staleTime: 15_000,
  });

  const hits = searchQ.data ?? [];
  const showPanel = open && debounced.length >= 2;

  function pick(hit: GlobalSearchHit) {
    setOpen(false);
    setTerm("");
    setDebounced("");
    void nav({ to: hit.to });
  }

  return (
    <div ref={wrapRef} className="relative w-72">
      <Search className="absolute end-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground pointer-events-none" />
      <Input
        placeholder="بحث: مكاتب، مستخدمون، leads…"
        className="h-10 ps-3 pe-9 bg-background"
        value={term}
        onChange={(e) => {
          setTerm(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        aria-label="بحث سريع"
        aria-expanded={showPanel}
        autoComplete="off"
      />
      {showPanel ? (
        <div
          className="absolute top-full z-50 mt-2 w-full overflow-hidden rounded-xl border border-border bg-card shadow-lg"
          role="listbox"
        >
          {searchQ.isLoading ? (
            <p className="px-4 py-3 text-xs text-muted-foreground">جاري البحث…</p>
          ) : hits.length === 0 ? (
            <p className="px-4 py-3 text-xs text-muted-foreground">لا توجد نتائج.</p>
          ) : (
            <ul className="max-h-72 overflow-y-auto py-1">
              {hits.map((hit) => {
                const Icon = KIND_ICON[hit.kind];
                return (
                  <li key={`${hit.kind}-${hit.id}`}>
                    <button
                      type="button"
                      className={cn(
                        "flex w-full items-start gap-3 px-4 py-2.5 text-start text-sm",
                        "hover:bg-muted/60 transition-colors",
                      )}
                      onClick={() => pick(hit)}
                    >
                      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium text-foreground truncate">{hit.title}</span>
                        <span className="block text-xs text-muted-foreground truncate">{hit.subtitle}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
