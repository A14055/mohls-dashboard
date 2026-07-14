import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  ShieldCheck,
  X,
  FileText,
  MessageSquareWarning,
  Building2,
  MapPin,
  Phone,
  CheckCircle2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { api } from "@/core/api";
import { canApproveOffices } from "@/core/auth/permissions";
import { useAdminAuth } from "@/core/context/AdminAuthContext";
import {
  approveOffice,
  fetchOfficeDocuments,
  rejectOffice,
  requestOfficeChanges,
} from "@/core/services/offices.service";
import type { Office } from "@/core/types";
import { EmptyState } from "@/shared/components/EmptyState";
import { StatusPill } from "@/shared/components/StatusPill";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { formatDate } from "@/core/utils";
import { getSupabase } from "@/lib/supabase";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/approvals")({ component: ApprovalsPage });

function ApprovalsPage() {
  const qc = useQueryClient();
  const { profileId, role } = useAdminAuth();
  const canAct = role != null && canApproveOffices(role);

  const { data, isLoading } = useQuery({ queryKey: ["pending"], queryFn: api.pendingOffices });
  const [selected, setSelected] = useState<Office | null>(null);
  const [note, setNote] = useState("");
  const [publishOnApprove, setPublishOnApprove] = useState(true);

  const docsQuery = useQuery({
    queryKey: ["office-docs", selected?.id],
    queryFn: () => fetchOfficeDocuments(getSupabase(), selected!.id),
    enabled: Boolean(selected?.id),
  });

  const invalidateAll = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["pending"] }),
      qc.invalidateQueries({ queryKey: ["offices"] }),
      qc.invalidateQueries({ queryKey: ["kpi"] }),
      qc.invalidateQueries({ queryKey: ["activity"] }),
    ]);
  };

  const approveM = useMutation({
    mutationFn: async () => {
      if (!selected || !profileId) return;
      await approveOffice(getSupabase(), {
        officeId: selected.id,
        officeName: selected.name,
        actorId: profileId,
        visibilityPublished: publishOnApprove,
      });
    },
    onSuccess: async () => {
      toast.success("تم اعتماد المكتب");
      setSelected(null);
      setNote("");
      await invalidateAll();
    },
    onError: (e: Error) => toast.error(e.message ?? "تعذّر الاعتماد"),
  });

  const rejectM = useMutation({
    mutationFn: async () => {
      if (!selected || !profileId) return;
      const reason = note.trim() || "مرفوض من الإدارة — راجع البريد أو ملاحظات المكتب.";
      await rejectOffice(getSupabase(), {
        officeId: selected.id,
        officeName: selected.name,
        actorId: profileId,
        reason,
        ownerMessage: reason,
      });
    },
    onSuccess: async () => {
      toast.warning("تم رفض المكتب");
      setSelected(null);
      setNote("");
      await invalidateAll();
    },
    onError: (e: Error) => toast.error(e.message ?? "تعذّر الرفض"),
  });

  const changesM = useMutation({
    mutationFn: async () => {
      if (!selected || !profileId) return;
      const msg = note.trim() || "يُرجى مراجعة البيانات وفق سياسة المنصة.";
      await requestOfficeChanges(getSupabase(), {
        officeId: selected.id,
        officeName: selected.name,
        actorId: profileId,
        message: msg,
      });
    },
    onSuccess: async () => {
      toast.success("تم إرسال طلب التعديلات");
      setSelected(null);
      setNote("");
      await invalidateAll();
    },
    onError: (e: Error) => toast.error(e.message ?? "تعذّر طلب التعديل"),
  });

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-bold text-foreground">طابور الاعتماد</h2>
        <p className="text-xs text-muted-foreground">{data?.length ?? 0} طلب بحاجة لمراجعتك</p>
      </div>

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-44 animate-pulse rounded-2xl bg-card border border-border" />
          ))}
        </div>
      ) : !data?.length ? (
        <div className="rounded-2xl border border-border bg-card">
          <EmptyState
            icon={CheckCircle2}
            title="لا توجد طلبات معلقة"
            description="كل المكاتب تمت مراجعتها."
          />
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data.map((o) => (
            <button
              key={o.id}
              type="button"
              onClick={() => {
                setSelected(o);
                setNote("");
                setPublishOnApprove(true);
              }}
              className="group flex flex-col gap-3 rounded-2xl border border-border bg-card p-5 text-start shadow-elev transition-all hover:shadow-elev-lg hover:border-primary/30"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-brand text-base font-bold text-primary-foreground shadow-glow">
                    {o.name.slice(0, 1)}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-foreground">{o.name}</div>
                    <div className="text-xs text-muted-foreground">{o.serviceType}</div>
                  </div>
                </div>
                <StatusPill status={o.status} />
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" /> {o.city}
                </div>
                <div className="flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5" />{" "}
                  <span className="num">{o.whatsapp.slice(0, 8)}…</span>
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-border pt-3">
                <span className="text-xs text-muted-foreground">{formatDate(o.createdAt)}</span>
                <span className="text-xs font-semibold text-primary group-hover:underline">
                  المراجعة ←
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      <Sheet
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) {
            setSelected(null);
            setNote("");
          }
        }}
      >
        <SheetContent side="left" className="w-full sm:max-w-xl overflow-y-auto">
          {selected && (
            <>
              <SheetHeader className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-brand text-lg font-bold text-primary-foreground shadow-glow">
                    {selected.name.slice(0, 1)}
                  </div>
                  <div>
                    <SheetTitle className="text-start">{selected.name}</SheetTitle>
                    <div className="mt-1 flex items-center gap-2">
                      <StatusPill status={selected.status} />
                      <span className="text-xs text-muted-foreground">
                        {formatDate(selected.createdAt)}
                      </span>
                    </div>
                  </div>
                </div>
              </SheetHeader>

              <div className="mt-6 space-y-6">
                <section>
                  <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    معلومات المكتب
                  </h4>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                    <Field label="المدينة" value={selected.city} icon={MapPin} />
                    <Field label="نوع الخدمة" value={selected.serviceType} icon={Building2} />
                    <Field label="واتساب" value={selected.whatsapp} icon={Phone} mono />
                    <Field label="الهاتف" value={selected.phone ?? "—"} icon={Phone} mono />
                    <Field
                      label="خيار التمويل"
                      value={selected.financing ? "متوفر" : "غير متوفر"}
                      icon={CheckCircle2}
                    />
                  </dl>
                  <p className="mt-4 rounded-xl bg-muted/50 p-3 text-sm leading-relaxed text-muted-foreground">
                    {selected.description}
                  </p>
                  {selected.reviewNotes ? (
                    <p className="mt-3 rounded-xl border border-border bg-background p-3 text-xs leading-relaxed text-muted-foreground">
                      <span className="font-semibold text-foreground">ملاحظات سابقة: </span>
                      {selected.reviewNotes}
                    </p>
                  ) : null}
                </section>

                <section>
                  <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    خيارات النشر
                  </h4>
                  <label className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3 text-sm">
                    <span className="text-foreground">نشر المكتب في السوق فور الاعتماد</span>
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-border"
                      checked={publishOnApprove}
                      onChange={(e) => setPublishOnApprove(e.target.checked)}
                    />
                  </label>
                  <p className="mt-2 text-[11px] text-muted-foreground leading-relaxed">
                    يمكن إدارة النشر من صفحة المكاتب دون إلغاء الاعتماد.
                  </p>
                </section>

                <section>
                  <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    المستندات
                  </h4>
                  {docsQuery.isLoading ? (
                    <p className="text-xs text-muted-foreground">جاري تحميل الملفات…</p>
                  ) : !docsQuery.data?.length ? (
                    <p className="text-xs text-muted-foreground">
                      لا توجد مستندات مسجلة بعد في قاعدة البيانات.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {docsQuery.data.map((d) => (
                        <li
                          key={d.id}
                          className="flex items-center gap-3 rounded-xl border border-border bg-card p-3"
                        >
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-info/10 text-info">
                            <FileText className="h-4 w-4" />
                          </div>
                          <div className="flex-1 text-sm font-medium text-foreground">{d.name}</div>
                          <Button
                            variant="ghost"
                            size="sm"
                            type="button"
                            disabled={d.url === "#"}
                            onClick={() => window.open(d.url, "_blank")}
                          >
                            معاينة
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                <section>
                  <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    ملاحظات المراجعة
                  </h4>
                  <Textarea
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="رسالة للمكتب (الرفض / طلب تعديلات)…"
                    rows={4}
                  />
                </section>
              </div>

              <div className="sticky bottom-0 -mx-6 mt-6 flex gap-2 border-t border-border bg-card px-6 py-4">
                <Button
                  variant="outline"
                  className="flex-1"
                  type="button"
                  disabled={!canAct || changesM.isPending}
                  onClick={() => changesM.mutate()}
                >
                  <MessageSquareWarning className="me-2 h-4 w-4" /> طلب تعديل
                </Button>
                <Button
                  variant="outline"
                  className="flex-1 border-destructive/30 text-destructive hover:bg-destructive/5"
                  type="button"
                  disabled={!canAct || rejectM.isPending}
                  onClick={() => rejectM.mutate()}
                >
                  <X className="me-2 h-4 w-4" /> رفض
                </Button>
                <Button
                  className="flex-1 bg-gradient-brand text-primary-foreground hover:opacity-95"
                  type="button"
                  disabled={!canAct || approveM.isPending}
                  onClick={() => approveM.mutate()}
                >
                  <ShieldCheck className="me-2 h-4 w-4" /> اعتماد
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Field({
  label,
  value,
  icon: Icon,
  mono,
}: {
  label: string;
  value: string;
  icon: LucideIcon;
  mono?: boolean;
}) {
  return (
    <div>
      <dt className="text-[11px] font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-1 flex items-center gap-1.5 text-sm font-medium text-foreground">
        <Icon className="h-3.5 w-3.5 text-muted-foreground" />
        <span className={mono ? "num" : ""}>{value}</span>
      </dd>
    </div>
  );
}
