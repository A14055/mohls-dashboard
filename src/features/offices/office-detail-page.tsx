import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Calendar,
  ClipboardList,
  Eye,
  EyeOff,
  FileText,
  Hash,
  ImageIcon,
  Layers,
  MessageSquare,
  Pause,
  Phone,
  ShieldCheck,
  Smartphone,
  Terminal,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { canApproveOffices, canMutateOffices } from "@/core/auth/permissions";
import { useAdminAuth } from "@/core/context/AdminAuthContext";
import { documentKeyLabelAr } from "@/core/office-document-labels";
import { computePublicListingEligibility } from "@/core/office-public-eligibility";
import {
  approveOffice,
  fetchLeadsForOffice,
  fetchOfficeActivityLogs,
  fetchOfficeAdminDetail,
  fetchOfficeDocuments,
  patchOfficeFields,
  rejectOffice,
  requestOfficeChanges,
  suspendOffice,
  toggleOfficeVisibility,
  updateOfficePriority,
} from "@/core/services/offices.service";
import type { OfficeAdminDetail, OfficeDocumentItem, OfficeLeadRow } from "@/core/types";
import type { ActivityLogRow } from "@/core/types/database";
import { formatDate } from "@/core/utils";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { StatusPill } from "@/shared/components/StatusPill";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { getSupabase } from "@/lib/supabase";
import { OfficeDisplayPropertiesPanel } from "@/features/offices/office-display-properties-panel";

export function OfficeDetailPage({ officeId }: { officeId: string }) {
  const qc = useQueryClient();
  const { profileId, role } = useAdminAuth();
  const canAct = role != null && canApproveOffices(role);
  const canMut = role != null && canMutateOffices(role);
  const [note, setNote] = useState("");
  const [publishOnApprove, setPublishOnApprove] = useState(true);
  const [adminNotes, setAdminNotes] = useState("");

  const detailQ = useQuery({
    queryKey: ["office-detail", officeId],
    queryFn: () => fetchOfficeAdminDetail(getSupabase(), officeId),
  });

  useEffect(() => {
    const row = detailQ.data;
    if (!row) return;
    setAdminNotes(row.reviewNotesAdmin ?? "");
  }, [detailQ.data]);

  const docsQ = useQuery({
    queryKey: ["office-docs", officeId],
    queryFn: () => fetchOfficeDocuments(getSupabase(), officeId),
  });

  const leadsQ = useQuery({
    queryKey: ["office-leads", officeId],
    queryFn: () => fetchLeadsForOffice(getSupabase(), officeId, 60),
  });

  const activityQ = useQuery({
    queryKey: ["office-activity", officeId],
    queryFn: () => fetchOfficeActivityLogs(getSupabase(), officeId, 100),
  });

  const d = detailQ.data;

  const eligibility = useMemo(() => {
    if (!d) return null;
    return computePublicListingEligibility({
      moderationStatus: d.moderationStatus,
      visibilityPublished: d.visibilityPublished,
      uploadedDocumentKeys: d.uploadedDocumentKeys,
      hasDescription: Boolean(d.description?.trim()),
      hasWhatsapp: Boolean(d.whatsapp?.trim()),
      hasCity: Boolean(d.cityId ?? d.cityNameSnapshot?.trim()),
      hasLogo: Boolean(d.logoUrl),
      hasCover: Boolean(d.coverImageUrl),
      categoriesCount: d.categories.length,
      financingTypesCount: d.financingTypes.length,
    });
  }, [d]);

  const invalidate = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["office-detail", officeId] }),
      qc.invalidateQueries({ queryKey: ["office-docs", officeId] }),
      qc.invalidateQueries({ queryKey: ["offices"] }),
      qc.invalidateQueries({ queryKey: ["pending"] }),
      qc.invalidateQueries({ queryKey: ["kpi"] }),
    ]);
  };

  const syncAdminNotes = useMutation({
    mutationFn: async () => {
      if (!profileId || !d) return;
      await patchOfficeFields(getSupabase(), {
        officeId: d.id,
        officeName: d.name,
        actorId: profileId,
        fields: { review_notes_admin: adminNotes.trim() || null },
      });
    },
    onSuccess: async () => {
      toast.success("تم حفظ ملاحظات الإدارة");
      await invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (detailQ.isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-64 animate-pulse rounded-lg bg-muted" />
        <div className="h-96 animate-pulse rounded-2xl bg-muted" />
      </div>
    );
  }

  if (detailQ.isError || !d) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
        تعذر تحميل بيانات المكتب أو غير موجود.
        <div className="mt-4">
          <Button variant="outline" asChild>
            <Link to="/offices">العودة للمكاتب</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button variant="ghost" size="sm" asChild className="shrink-0">
            <Link to="/offices" className="gap-1">
              <ArrowRight className="h-4 w-4 rotate-180" /> المكاتب
            </Link>
          </Button>
          <Separator orientation="vertical" className="h-6" />
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold text-foreground">{d.name}</h1>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <StatusPill status={d.moderationStatus} />
              {d.visibilityPublished ? (
                <span className="rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success">
                  منشور في السوق
                </span>
              ) : (
                <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                  غير منشور
                </span>
              )}
              <span className="text-xs text-muted-foreground num">ID: {d.id.slice(0, 8)}…</span>
            </div>
          </div>
        </div>
      </div>

      <Tabs defaultValue="overview" dir="rtl" className="w-full">
        <ScrollArea className="w-full whitespace-nowrap pb-2">
          <TabsList className="inline-flex h-auto flex-wrap justify-start gap-1 bg-muted/40 p-1">
            <TabsTrigger value="overview">نظرة عامة</TabsTrigger>
            <TabsTrigger value="documents">الوثائق</TabsTrigger>
            <TabsTrigger value="mobile">ظهور التطبيق</TabsTrigger>
            <TabsTrigger value="moderation">المراجعة والتحكم</TabsTrigger>
            <TabsTrigger value="leads">Leads</TabsTrigger>
            <TabsTrigger value="data">بيانات تقنية</TabsTrigger>
          </TabsList>
        </ScrollArea>

        <TabsContent value="overview" className="mt-4 space-y-4">
          <OverviewTab d={d} eligibility={eligibility} />
        </TabsContent>
        <TabsContent value="documents" className="mt-4">
          <DocumentsTab docs={docsQ.data} loading={docsQ.isLoading} />
        </TabsContent>
        <TabsContent value="mobile" className="mt-4">
          <MobileTab
            d={d}
            eligibility={eligibility}
            profileId={profileId}
            canMut={canMut}
            onInvalidate={invalidate}
          />
        </TabsContent>
        <TabsContent value="moderation" className="mt-4 space-y-4">
          <ModerationTab
            d={d}
            canAct={canAct}
            canMut={canMut}
            profileId={profileId}
            note={note}
            setNote={setNote}
            publishOnApprove={publishOnApprove}
            setPublishOnApprove={setPublishOnApprove}
            adminNotes={adminNotes}
            setAdminNotes={setAdminNotes}
            onSavedNotes={() => syncAdminNotes.mutate()}
            savingNotes={syncAdminNotes.isPending}
            onInvalidate={invalidate}
          />
        </TabsContent>
        <TabsContent value="leads" className="mt-4">
          <LeadsTab leads={leadsQ.data} loading={leadsQ.isLoading} />
        </TabsContent>
        <TabsContent value="data" className="mt-4">
          <DataTab d={d} activity={activityQ.data} activityLoading={activityQ.isLoading} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function OverviewTab({
  d,
  eligibility,
}: {
  d: OfficeAdminDetail;
  eligibility: ReturnType<typeof computePublicListingEligibility> | null;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="lg:col-span-2 space-y-4 rounded-2xl border border-border bg-card p-5">
        <h3 className="text-sm font-bold text-foreground">بيانات التشغيل</h3>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Def label="المالك" value={d.owner.displayName ?? "—"} />
          <Def label="بريد المالك" value={d.owner.email ?? "—"} mono />
          <Def label="جوال المالك" value={d.owner.phone ?? "—"} mono />
          <Def label="واتساب المكتب" value={d.whatsapp ?? "—"} mono />
          <Def label="هاتف المكتب" value={d.phone ?? "—"} mono />
          <Def label="المدينة" value={d.cityNameAr ?? d.cityNameSnapshot ?? "—"} />
          <Def label="أُنشئ" value={formatDate(d.createdAt)} />
          <Def label="آخر تحديث" value={formatDate(d.updatedAt)} />
          <Def label="الأولوية" value={String(d.priority)} />
          <Def label="التقييم" value={String(d.rating)} />
        </dl>
        <Separator />
        <div>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            التصنيفات وأنواع الخدمة
          </h4>
          <p className="text-sm text-foreground">
            {d.categories.length ? d.categories.join("، ") : "—"}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">
            {d.financingTypes.length ? d.financingTypes.join("، ") : "—"}
          </p>
          {d.tags.length > 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">وسوم: {d.tags.join("، ")}</p>
          ) : null}
        </div>
        <Separator />
        <div>
          <h4 className="mb-2 text-xs font-semibold text-muted-foreground">الوصف</h4>
          <p className="text-sm leading-relaxed text-foreground whitespace-pre-wrap">
            {d.description?.trim() || "—"}
          </p>
        </div>
        {(d.workHoursText || d.financingConditionsText || d.clientFacingNotes) && (
          <>
            <Separator />
            <div className="grid gap-3 sm:grid-cols-1">
              {d.workHoursText ? (
                <div>
                  <h4 className="mb-1 text-xs font-semibold text-muted-foreground">
                    أوقات العمل (للتطبيق)
                  </h4>
                  <p className="text-sm whitespace-pre-wrap">{d.workHoursText}</p>
                </div>
              ) : null}
              {d.financingConditionsText ? (
                <div>
                  <h4 className="mb-1 text-xs font-semibold text-muted-foreground">
                    شروط التقديم (للتطبيق)
                  </h4>
                  <p className="text-sm whitespace-pre-wrap">{d.financingConditionsText}</p>
                </div>
              ) : null}
              {d.clientFacingNotes ? (
                <div>
                  <h4 className="mb-1 text-xs font-semibold text-muted-foreground">
                    ملاحظات للعملاء (review_notes_owner)
                  </h4>
                  <p className="text-sm whitespace-pre-wrap">{d.clientFacingNotes}</p>
                </div>
              ) : null}
            </div>
          </>
        )}
      </div>
      <div className="space-y-4">
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="aspect-video w-full bg-muted">
            {d.coverImageUrl ? (
              <img src={d.coverImageUrl} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full items-center justify-center text-xs text-muted-foreground">
                لا غلاف
              </div>
            )}
          </div>
          <div className="flex items-center gap-3 p-4">
            <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-background">
              {d.logoUrl ? (
                <img src={d.logoUrl} alt="" className="h-full w-full object-contain" />
              ) : (
                <ImageIcon className="h-6 w-6 text-muted-foreground" />
              )}
            </div>
            <div className="min-w-0 text-sm">
              <div className="font-semibold truncate">{d.name}</div>
              <div className="text-xs text-muted-foreground">Leads: {d.leadsCount}</div>
            </div>
          </div>
        </div>
        {eligibility ? (
          <div className="rounded-2xl border border-border bg-card p-4 text-sm">
            <h4 className="mb-2 flex items-center gap-2 font-bold text-foreground">
              <Smartphone className="h-4 w-4" /> الجاهزية للسوق
            </h4>
            <p
              className={
                eligibility.wouldAppearInMarketplace ? "font-semibold text-success" : "text-warning"
              }
            >
              {eligibility.wouldAppearInMarketplace
                ? "يظهر في قائمة السوق عندما يطبّق التطبيق نفس شرطي الاعتماد + النشر."
                : "لا يظهر كمنشور في السوق حالياً."}
            </p>
            {eligibility.blockers.length > 0 ? (
              <ul className="mt-2 list-disc pe-4 text-xs text-muted-foreground">
                {eligibility.blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function Def({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-[11px] font-medium text-muted-foreground">{label}</dt>
      <dd className={`mt-1 text-sm font-medium text-foreground ${mono ? "num" : ""}`}>{value}</dd>
    </div>
  );
}

function DocumentsTab({
  docs,
  loading,
}: {
  docs: OfficeDocumentItem[] | undefined;
  loading: boolean;
}) {
  if (loading) return <p className="text-sm text-muted-foreground">جاري التحميل…</p>;
  if (!docs?.length) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-muted/20 p-8 text-center text-sm text-muted-foreground">
        لا توجد وثائق مسجّلة لهذا المكتب.
      </div>
    );
  }
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {docs.map((doc) => (
        <article
          key={doc.id}
          className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
        >
          <div className="aspect-[4/3] bg-muted flex items-center justify-center overflow-hidden">
            {doc.type === "image" && doc.url !== "#" ? (
              <img src={doc.url} alt="" className="h-full w-full object-contain" />
            ) : doc.type === "pdf" ? (
              <div className="flex flex-col items-center gap-2 p-6 text-center">
                <FileText className="h-12 w-12 text-primary" />
                <span className="text-xs text-muted-foreground">PDF — معاينة في تبويب جديد</span>
              </div>
            ) : (
              <FileText className="h-10 w-10 text-muted-foreground" />
            )}
          </div>
          <div className="space-y-2 p-4">
            <div className="text-xs font-semibold text-primary">
              {documentKeyLabelAr(doc.documentKey)}
            </div>
            <div className="truncate text-sm font-medium text-foreground" title={doc.name}>
              {doc.name}
            </div>
            <div className="text-[11px] text-muted-foreground num">
              {formatDate(doc.uploadedAt)}
            </div>
            {doc.reviewStatus ? (
              <div className="text-[11px] text-muted-foreground">
                حالة المراجعة: {doc.reviewStatus}
              </div>
            ) : null}
            <Button
              variant="secondary"
              size="sm"
              className="w-full"
              type="button"
              disabled={doc.url === "#"}
              onClick={() => window.open(doc.url, "_blank", "noopener,noreferrer")}
            >
              فتح / تنزيل
            </Button>
          </div>
        </article>
      ))}
    </div>
  );
}

function MobileTab({
  d,
  eligibility,
  profileId,
  canMut,
  onInvalidate,
}: {
  d: OfficeAdminDetail;
  eligibility: ReturnType<typeof computePublicListingEligibility> | null;
  profileId: string | null;
  canMut: boolean;
  onInvalidate: () => Promise<void>;
}) {
  return (
    <div className="space-y-6">
      <OfficeDisplayPropertiesPanel
        office={d}
        profileId={profileId}
        canEdit={canMut}
        onSaved={onInvalidate}
      />
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="rounded-2xl border border-border bg-gradient-to-br from-card to-muted/30 p-5">
        <h3 className="mb-4 flex items-center gap-2 text-sm font-bold">
          <Layers className="h-4 w-4" /> معاينة بطاقة (مجرّد توضيح للإدارة)
        </h3>
        <div className="overflow-hidden rounded-xl border border-border bg-background shadow-md">
          <div className="h-28 bg-muted">
            {d.coverImageUrl ? (
              <img src={d.coverImageUrl} alt="" className="h-full w-full object-cover" />
            ) : null}
          </div>
          <div className="flex gap-3 p-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border bg-card">
              {d.logoUrl ? (
                <img src={d.logoUrl} alt="" className="h-full w-full object-contain" />
              ) : null}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-bold">{d.name}</div>
              <div className="text-xs text-muted-foreground">
                {d.cityNameAr ?? d.cityNameSnapshot ?? ""}
              </div>
              <div className="mt-2 text-[11px] text-muted-foreground line-clamp-2">
                {d.description}
              </div>
            </div>
          </div>
          <div className="flex gap-2 border-t border-border px-4 py-3">
            <Button size="sm" className="flex-1" variant="secondary" type="button" disabled>
              <MessageSquare className="me-1 h-3.5 w-3.5" /> واتساب
            </Button>
            <Button size="sm" variant="outline" type="button" disabled>
              <Phone className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
          في التطبيق الفعلي تُبنى البطاقة من نفس الحقول المنشورة؛ هنا نعرض القيم الحالية من قاعدة
          البيانات دون محاكاة كاملة لواجهة Flutter.
        </p>
      </div>
      <div className="space-y-3 rounded-2xl border border-border bg-card p-5 text-sm">
        <h4 className="font-bold">منطق الظهور</h4>
        <ul className="list-disc pe-4 space-y-1 text-muted-foreground text-xs leading-relaxed">
          <li>الاعتماد (approved) شرط أساسي لاعتبار المكتب جاهزاً من ناحية الإدارة.</li>
          <li>النشر (visibility_published) يتحكم في إظهاره في سوق التطبيق مع الاعتماد.</li>
          <li>
            الحقول أدناه لا تمنع الظهور آلياً في كل نسخ من الـ API، لكنها تؤثر على جودة التجربة.
          </li>
        </ul>
        {eligibility?.profileGaps.length ? (
          <div className="rounded-lg bg-warning/10 p-3 text-xs text-warning">
            <div className="font-semibold mb-1">فجوات مقترَحة للمراجعة</div>
            <ul className="list-disc pe-4">
              {eligibility.profileGaps.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
    </div>
  );
}

function ModerationTab({
  d,
  canAct,
  canMut,
  profileId,
  note,
  setNote,
  publishOnApprove,
  setPublishOnApprove,
  adminNotes,
  setAdminNotes,
  onSavedNotes,
  savingNotes,
  onInvalidate,
}: {
  d: OfficeAdminDetail;
  canAct: boolean;
  canMut: boolean;
  profileId: string | null;
  note: string;
  setNote: (v: string) => void;
  publishOnApprove: boolean;
  setPublishOnApprove: (v: boolean) => void;
  adminNotes: string;
  setAdminNotes: (v: string) => void;
  onSavedNotes: () => void;
  savingNotes: boolean;
  onInvalidate: () => Promise<void>;
}) {
  const run = async (fn: () => Promise<void>) => {
    try {
      await fn();
      await onInvalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "خطأ");
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <h3 className="text-sm font-bold">إجراءات</h3>
        <label className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm">
          <span>نشر في السوق عند الاعتماد</span>
          <input
            type="checkbox"
            checked={publishOnApprove}
            onChange={(e) => setPublishOnApprove(e.target.checked)}
            disabled={!canAct}
          />
        </label>
        <Textarea
          rows={3}
          placeholder="ملاحظة للمالك (رفض / طلب تعديل)…"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            className="bg-gradient-brand text-primary-foreground"
            disabled={!canAct || !profileId}
            onClick={() =>
              void run(async () => {
                if (!profileId) return;
                await approveOffice(getSupabase(), {
                  officeId: d.id,
                  officeName: d.name,
                  actorId: profileId,
                  visibilityPublished: publishOnApprove,
                });
                toast.success("تم الاعتماد");
              })
            }
          >
            <ShieldCheck className="me-2 h-4 w-4" /> اعتماد
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!canAct || !profileId}
            onClick={() =>
              void run(async () => {
                if (!profileId) return;
                await requestOfficeChanges(getSupabase(), {
                  officeId: d.id,
                  officeName: d.name,
                  actorId: profileId,
                  message: note.trim() || "يُرجى مراجعة البيانات.",
                });
                toast.success("تم طلب التعديلات");
              })
            }
          >
            طلب تعديلات
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={!canAct || !profileId}
            onClick={() =>
              void run(async () => {
                if (!profileId) return;
                await rejectOffice(getSupabase(), {
                  officeId: d.id,
                  officeName: d.name,
                  actorId: profileId,
                  reason: note.trim() || "مرفوض",
                  ownerMessage: note.trim() || "مرفوض",
                });
                toast.warning("تم الرفض");
              })
            }
          >
            <X className="me-2 h-4 w-4" /> رفض
          </Button>
        </div>
        <Separator />
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            disabled={!canMut || !profileId}
            onClick={() =>
              void run(async () => {
                if (!profileId) return;
                const next = !d.visibilityPublished;
                await toggleOfficeVisibility(getSupabase(), {
                  officeId: d.id,
                  officeName: d.name,
                  actorId: profileId,
                  published: next,
                });
                toast.success(next ? "تم النشر" : "تم الإخفاء");
              })
            }
          >
            {d.visibilityPublished ? (
              <EyeOff className="me-2 h-4 w-4" />
            ) : (
              <Eye className="me-2 h-4 w-4" />
            )}
            {d.visibilityPublished ? "إخفاء عن السوق" : "نشر في السوق"}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!canMut || !profileId}
            onClick={() => {
              const raw = window.prompt("الأولوية (رقم أصغر = أعلى)", String(d.priority));
              if (raw == null || raw === "") return;
              const pr = Number.parseInt(raw, 10);
              if (Number.isNaN(pr)) return;
              void run(async () => {
                if (!profileId) return;
                await updateOfficePriority(getSupabase(), {
                  officeId: d.id,
                  officeName: d.name,
                  actorId: profileId,
                  priority: pr,
                });
                toast.success("تم تحديث الأولوية");
              });
            }}
          >
            <Hash className="me-2 h-4 w-4" /> أولوية
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!canMut || !profileId}
            onClick={() =>
              void run(async () => {
                if (!profileId) return;
                await suspendOffice(getSupabase(), {
                  officeId: d.id,
                  officeName: d.name,
                  actorId: profileId,
                });
                toast.warning("تم التعليق");
              })
            }
          >
            <Pause className="me-2 h-4 w-4" /> تعليق
          </Button>
        </div>
      </div>
      <div className="space-y-4 rounded-2xl border border-border bg-card p-5">
        <h3 className="text-sm font-bold">ملاحظات داخلية (لا تظهر للمالك تلقائياً)</h3>
        <Textarea rows={6} value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)} />
        <Button
          type="button"
          disabled={!canMut || !profileId || savingNotes}
          onClick={() => onSavedNotes()}
        >
          {savingNotes ? "جاري الحفظ…" : "حفظ الملاحظات"}
        </Button>
        <Separator />
        <Checklist d={d} />
        {d.rejectionReason ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
            سبب الرفض الأخير: {d.rejectionReason}
          </div>
        ) : null}
        <div className="text-xs text-muted-foreground">
          مراجع بواسطة: {d.reviewedBy ? d.reviewedBy.slice(0, 8) + "…" : "—"} ·{" "}
          {d.reviewedAt ? formatDate(d.reviewedAt) : "—"}
        </div>
      </div>
    </div>
  );
}

function Checklist({ d }: { d: OfficeAdminDetail }) {
  const el = computePublicListingEligibility({
    moderationStatus: d.moderationStatus,
    visibilityPublished: d.visibilityPublished,
    uploadedDocumentKeys: d.uploadedDocumentKeys,
    hasDescription: Boolean(d.description?.trim()),
    hasWhatsapp: Boolean(d.whatsapp?.trim()),
    hasCity: Boolean(d.cityId ?? d.cityNameSnapshot?.trim()),
    hasLogo: Boolean(d.logoUrl),
    hasCover: Boolean(d.coverImageUrl),
    categoriesCount: d.categories.length,
    financingTypesCount: d.financingTypes.length,
  });
  return (
    <div>
      <h4 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase text-muted-foreground">
        <ClipboardList className="h-3.5 w-3.5" /> قائمة جاهزية مقترحة
      </h4>
      <ul className="space-y-1 text-xs">
        <Check ok={d.moderationStatus === "approved"} text="حالة الاعتبار: معتمد" />
        <Check ok={d.visibilityPublished} text="النشر في السوق مفعّل" />
        <Check ok={el.missingRequiredDocs.length === 0} text="الوثائق الإلزامية مرفوعة" />
        <Check ok={d.categories.length > 0} text="تصنيف واحد على الأقل" />
        <Check ok={d.financingTypes.length > 0} text="نوع خدمة واحد على الأقل" />
        <Check ok={Boolean(d.whatsapp?.trim())} text="واتساب للتواصل" />
      </ul>
    </div>
  );
}

function Check({ ok, text }: { ok: boolean; text: string }) {
  return (
    <li className="flex items-center gap-2">
      <span className={ok ? "text-success" : "text-muted-foreground"}>{ok ? "✓" : "○"}</span>
      <span className={ok ? "text-foreground" : "text-muted-foreground"}>{text}</span>
    </li>
  );
}

function LeadsTab({ leads, loading }: { leads: OfficeLeadRow[] | undefined; loading: boolean }) {
  if (loading) return <p className="text-sm text-muted-foreground">جاري التحميل…</p>;
  if (!leads?.length)
    return <p className="text-sm text-muted-foreground">لا توجد leads لهذا المكتب بعد.</p>;
  const wa = leads.filter((l) => l.contactType === "whatsapp").length;
  const ph = leads.filter((l) => l.contactType === "phone").length;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 text-sm">
        <span className="rounded-lg bg-muted px-3 py-1">إجمالي: {leads.length}</span>
        <span className="rounded-lg bg-muted px-3 py-1">واتساب: {wa}</span>
        <span className="rounded-lg bg-muted px-3 py-1">اتصال: {ph}</span>
      </div>
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40 text-right text-xs text-muted-foreground">
              <th className="p-3">التاريخ</th>
              <th className="p-3">نوع التواصل</th>
              <th className="p-3">المدينة</th>
              <th className="p-3">المصدر</th>
            </tr>
          </thead>
          <tbody>
            {leads.map((l) => (
              <tr key={l.id} className="border-b border-border/80">
                <td className="p-3 num text-muted-foreground">{formatDate(l.createdAt)}</td>
                <td className="p-3">{l.contactType === "whatsapp" ? "واتساب" : "هاتف"}</td>
                <td className="p-3">{l.city ?? "—"}</td>
                <td className="p-3 num">{l.source}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DataTab({
  d,
  activity,
  activityLoading,
}: {
  d: OfficeAdminDetail;
  activity: ActivityLogRow[] | undefined;
  activityLoading: boolean;
}) {
  const snapshot = useMemo(
    () =>
      JSON.stringify(
        {
          id: d.id,
          ownerId: d.ownerId,
          slug: d.slug,
          moderationStatus: d.moderationStatus,
          visibilityPublished: d.visibilityPublished,
          priority: d.priority,
          submittedAt: d.submittedAt,
          galleryCount: d.galleryImageUrls.length,
          documentKeys: d.uploadedDocumentKeys,
        },
        null,
        2,
      ),
    [d],
  );
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div>
        <h4 className="mb-2 flex items-center gap-2 text-sm font-bold">
          <Terminal className="h-4 w-4" /> لقطة JSON (غير حساسة)
        </h4>
        <pre className="max-h-[420px] overflow-auto rounded-xl border border-border bg-muted/30 p-4 text-[11px] leading-relaxed num">
          {snapshot}
        </pre>
      </div>
      <div>
        <h4 className="mb-2 flex items-center gap-2 text-sm font-bold">
          <Calendar className="h-4 w-4" /> سجل نشاط المكتب
        </h4>
        {activityLoading ? (
          <p className="text-xs text-muted-foreground">جاري التحميل…</p>
        ) : !activity?.length ? (
          <p className="text-xs text-muted-foreground">لا سجلات مرتبطة بهذا المكتب.</p>
        ) : (
          <ScrollArea className="h-[420px] rounded-xl border border-border p-3">
            <ul className="space-y-3 text-xs">
              {activity.map((a) => (
                <li key={a.id} className="border-b border-border/60 pb-2">
                  <div className="font-medium text-foreground">{a.action}</div>
                  <div className="text-muted-foreground num">{formatDate(a.created_at)}</div>
                </li>
              ))}
            </ul>
          </ScrollArea>
        )}
      </div>
    </div>
  );
}
