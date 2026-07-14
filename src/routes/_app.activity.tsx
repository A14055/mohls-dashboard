import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Activity as ActivityIcon } from "lucide-react";
import { api } from "@/core/api";
import { SectionCard } from "@/shared/components/SectionCard";
import { Skeleton } from "@/shared/components/Skeleton";
import { formatRelative } from "@/core/utils";

export const Route = createFileRoute("/_app/activity")({ component: ActivityPage });

function ActivityPage() {
  const { data, isLoading } = useQuery({ queryKey: ["activity"], queryFn: api.activity });

  return (
    <div className="space-y-5">
      <SectionCard
        title="سجل النشاط"
        description="كل العمليات التي قام بها فريق الإدارة"
        padded={false}
      >
        {isLoading ? (
          <div className="space-y-3 p-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-14" />
            ))}
          </div>
        ) : (data ?? []).length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">لا توجد نشاطات مسجلة بعد.</p>
        ) : (
          <ol className="relative">
            {(data ?? []).map((a, i) => (
              <li
                key={a.id}
                className="relative flex gap-4 px-6 py-4 hover:bg-muted/30 transition-colors"
              >
                {i !== (data ?? []).length - 1 && (
                  <span className="absolute end-[31px] top-12 bottom-0 w-px bg-border" />
                )}
                <div className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-brand text-primary-foreground shadow-glow">
                  <ActivityIcon className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm text-foreground">
                      <span className="font-bold">{a.admin}</span>
                      {" · "}
                      <span className="font-medium text-primary">{a.action}</span>{" "}
                      <span className="text-muted-foreground">— {a.entityName}</span>
                    </p>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatRelative(a.time)}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-3 text-xs text-muted-foreground">
                    <span>{a.entity}</span>
                    <span>·</span>
                    <span className="num">{a.ip}</span>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </SectionCard>
    </div>
  );
}
