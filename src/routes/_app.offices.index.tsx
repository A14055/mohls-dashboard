import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  Download,
  Eye,
  EyeOff,
  ExternalLink,
  Hash,
  MoreHorizontal,
  Pencil,
  Pause,
  Star,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { REQUIRED_OFFICE_DOCUMENT_KEYS } from "@/core/office-document-labels";
import { api } from "@/core/api";
import { canMutateOffices } from "@/core/auth/permissions";
import { useAdminAuth } from "@/core/context/AdminAuthContext";
import {
  deleteOffice,
  patchOfficeFields,
  suspendOffice,
  toggleOfficeVisibility,
  updateOfficePriority,
} from "@/core/services/offices.service";
import type { Office } from "@/core/types";
import { DataTable, type Column } from "@/shared/components/DataTable";
import { SearchInput } from "@/shared/components/SearchInput";
import { StatusPill } from "@/shared/components/StatusPill";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { exportToCSV, formatDate } from "@/core/utils";
import { getSupabase } from "@/lib/supabase";

export const Route = createFileRoute("/_app/offices/")({
  component: OfficesPage,
});

function officeMissingRequiredDocs(o: Office): boolean {
  const keys = new Set(o.documentKeysUploaded ?? []);
  return REQUIRED_OFFICE_DOCUMENT_KEYS.some((k) => !keys.has(k));
}

function OfficesPage() {
  const qc = useQueryClient();
  const { profileId, role } = useAdminAuth();
  const canMut = role != null && canMutateOffices(role);

  const { data, isLoading } = useQuery({ queryKey: ["offices"], queryFn: api.offices });
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [city, setCity] = useState("all");
  const [sortMode, setSortMode] = useState<"new" | "old" | "updated" | "leads">("new");
  const [publishedFilter, setPublishedFilter] = useState<"all" | "yes" | "no">("all");
  const [docsFilter, setDocsFilter] = useState<"all" | "missing" | "complete">("all");
  const [mediaFilter, setMediaFilter] = useState<"all" | "no_logo" | "no_cover">("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [financingFilter, setFinancingFilter] = useState("all");

  const [editOpen, setEditOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<Office | null>(null);
  const [editName, setEditName] = useState("");
  const [editWa, setEditWa] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editDesc, setEditDesc] = useState("");

  const cities = useMemo(() => Array.from(new Set((data ?? []).map((o) => o.city))), [data]);
  const categoryOptions = useMemo(() => {
    const s = new Set<string>();
    for (const o of data ?? []) {
      for (const c of o.categories ?? []) {
        if (c) s.add(c);
      }
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b, "ar"));
  }, [data]);

  const financingOptions = useMemo(() => {
    const s = new Set<string>();
    for (const o of data ?? []) {
      for (const f of o.financingTypes ?? []) {
        if (f) s.add(f);
      }
    }
    return Array.from(s).sort((a, b) => a.localeCompare(b, "ar"));
  }, [data]);

  const invalidate = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ["offices"] }),
      qc.invalidateQueries({ queryKey: ["pending"] }),
      qc.invalidateQueries({ queryKey: ["kpi"] }),
      qc.invalidateQueries({ queryKey: ["activity"] }),
    ]);
  };

  const patchM = useMutation({
    mutationFn: async () => {
      if (!profileId || !editTarget) return;
      await patchOfficeFields(getSupabase(), {
        officeId: editTarget.id,
        officeName: editName.trim() || editTarget.name,
        actorId: profileId,
        fields: {
          name: editName.trim(),
          whatsapp: editWa.trim(),
          phone: editPhone.trim() || null,
          description: editDesc.trim() || null,
        },
      });
    },
    onSuccess: async () => {
      toast.success("تم حفظ التعديلات");
      setEditOpen(false);
      setEditTarget(null);
      await invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const filtered = useMemo(() => {
    if (!data) return data;
    const qq = q.trim().toLowerCase();
    const rows = data.filter((o) => {
      if (status !== "all" && o.status !== status) return false;
      if (city !== "all" && o.city !== city) return false;
      if (publishedFilter === "yes" && !o.visibilityPublished) return false;
      if (publishedFilter === "no" && o.visibilityPublished) return false;
      if (docsFilter === "missing" && !officeMissingRequiredDocs(o)) return false;
      if (docsFilter === "complete" && officeMissingRequiredDocs(o)) return false;
      if (mediaFilter === "no_logo" && Boolean(o.logo)) return false;
      if (mediaFilter === "no_cover" && Boolean(o.coverUrl)) return false;
      if (categoryFilter !== "all") {
        const cats = o.categories ?? [];
        if (!cats.includes(categoryFilter)) return false;
      }
      if (financingFilter !== "all") {
        const fins = o.financingTypes ?? [];
        if (!fins.includes(financingFilter)) return false;
      }
      if (qq === "") return true;
      const hay = [
        o.name,
        o.whatsapp,
        o.phone ?? "",
        o.city,
        o.serviceType,
        o.description,
        o.ownerEmail ?? "",
        o.ownerDisplayName ?? "",
        o.ownerPhone ?? "",
        ...(o.categories ?? []),
        ...(o.financingTypes ?? []),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(qq);
    });
    const sorted = [...rows].sort((a, b) => {
      if (sortMode === "leads") return b.leadsCount - a.leadsCount;
      if (sortMode === "old") return a.createdAt.localeCompare(b.createdAt);
      if (sortMode === "updated") {
        const ua = a.updatedAt ?? a.createdAt;
        const ub = b.updatedAt ?? b.createdAt;
        return ub.localeCompare(ua);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
    return sorted;
  }, [data, q, status, city, sortMode, publishedFilter, docsFilter, mediaFilter, categoryFilter, financingFilter]);

  function openEdit(o: Office) {
    setEditTarget(o);
    setEditName(o.name);
    setEditWa(o.whatsapp);
    setEditPhone(o.phone ?? "");
    setEditDesc(o.description);
    setEditOpen(true);
  }

  async function runMuted(fn: () => Promise<void>) {
    try {
      await fn();
      await invalidate();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "خطأ");
    }
  }

  const columns: Column<Office>[] = [
    {
      key: "workspace",
      header: "",
      width: "44px",
      render: (o) => (
        <Button variant="ghost" size="icon" className="h-8 w-8" asChild>
          <Link to="/offices/$officeId" params={{ officeId: o.id }} title="لوحة تشغيل المكتب">
            <ExternalLink className="h-4 w-4" />
          </Link>
        </Button>
      ),
    },
    {
      key: "name",
      header: "المكتب",
      sortable: true,
      accessor: (o) => o.name,
      render: (o) => (
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-brand text-sm font-bold text-primary-foreground shadow-glow">
            {o.name.slice(0, 1)}
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-foreground">{o.name}</div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Star className="h-3 w-3 fill-warning text-warning" />
              <span className="num">{o.rating}</span>
              <span>·</span>
              <span>{o.serviceType}</span>
            </div>
            <div className="mt-1 flex flex-wrap gap-1">
              {officeMissingRequiredDocs(o) ? (
                <span className="rounded bg-warning/15 px-1.5 py-0.5 text-[10px] font-semibold text-warning">
                  وثائق ناقصة
                </span>
              ) : null}
              {!o.logo ? (
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  بدون شعار
                </span>
              ) : null}
              {!o.coverUrl ? (
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  بدون غلاف
                </span>
              ) : null}
            </div>
          </div>
        </div>
      ),
    },
    { key: "city", header: "المدينة", render: (o) => o.city },
    {
      key: "leads",
      header: "الـ Leads",
      sortable: true,
      accessor: (o) => o.leadsCount,
      align: "center",
      render: (o) => <span className="num font-semibold text-foreground">{o.leadsCount}</span>,
    },
    { key: "status", header: "الحالة", render: (o) => <StatusPill status={o.status} /> },
    {
      key: "vis",
      header: "الظهور",
      align: "center",
      render: (o) =>
        o.visibilityPublished ? (
          <span className="text-[11px] font-semibold text-success">منشور</span>
        ) : (
          <span className="text-[11px] text-muted-foreground">مخفي</span>
        ),
    },
    {
      key: "createdAt",
      header: "أُنشئ في",
      sortable: true,
      accessor: (o) => o.createdAt,
      render: (o) => (
        <span className="text-sm text-muted-foreground">{formatDate(o.createdAt)}</span>
      ),
    },
    {
      key: "actions",
      header: "",
      align: "end",
      width: "60px",
      render: (o) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              type="button"
              disabled={!canMut}
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => openEdit(o)}>
              <Pencil className="me-2 h-4 w-4" /> تعديل سريع
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                void runMuted(async () => {
                  if (!profileId) return;
                  const next = !(o.visibilityPublished ?? false);
                  await toggleOfficeVisibility(getSupabase(), {
                    officeId: o.id,
                    officeName: o.name,
                    actorId: profileId,
                    published: next,
                  });
                  toast.success(next ? "تم تفعيل الظهور في السوق" : "تم إخفاء المكتب عن السوق");
                })
              }
            >
              {o.visibilityPublished ? (
                <>
                  <EyeOff className="me-2 h-4 w-4" /> إخفاء عن السوق
                </>
              ) : (
                <>
                  <Eye className="me-2 h-4 w-4" /> ظهور في السوق
                </>
              )}
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                const raw = window.prompt("الأولوية (رقم أصغر = أعلى)", String(o.priority));
                if (raw == null || raw === "") return;
                const pr = Number.parseInt(raw, 10);
                if (Number.isNaN(pr)) {
                  toast.error("رقم غير صالح");
                  return;
                }
                void runMuted(async () => {
                  if (!profileId) return;
                  await updateOfficePriority(getSupabase(), {
                    officeId: o.id,
                    officeName: o.name,
                    actorId: profileId,
                    priority: pr,
                  });
                  toast.success("تم تحديث الأولوية");
                });
              }}
            >
              <Hash className="me-2 h-4 w-4" /> تغيير الأولوية
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() =>
                void runMuted(async () => {
                  if (!profileId) return;
                  await suspendOffice(getSupabase(), {
                    officeId: o.id,
                    officeName: o.name,
                    actorId: profileId,
                  });
                  toast.warning("تم تعليق المكتب");
                })
              }
            >
              <Pause className="me-2 h-4 w-4" /> تعليق
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive"
              onClick={() => {
                if (!window.confirm(`حذف «${o.name}» نهائياً؟`)) return;
                void runMuted(async () => {
                  if (!profileId) return;
                  await deleteOffice(getSupabase(), {
                    officeId: o.id,
                    officeName: o.name,
                    actorId: profileId,
                  });
                  toast.warning("تم حذف المكتب");
                });
              }}
            >
              <Trash2 className="me-2 h-4 w-4" /> حذف
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-bold text-foreground">إدارة المكاتب</h2>
        <p className="text-xs text-muted-foreground">
          {data?.length ?? 0} مكتب — التسجيل من التطبيق فقط
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput
          value={q}
          onChange={setQ}
          placeholder="بحث: مكتب، واتساب، هاتف، مدينة، وصف، تصنيف، خدمة، بريد/اسم/هاتف المالك…"
          className="w-full max-w-sm"
        />
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-48 bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">كل الحالات</SelectItem>
            <SelectItem value="draft">مسودة</SelectItem>
            <SelectItem value="submitted">مُرسل</SelectItem>
            <SelectItem value="pending_review">بانتظار المراجعة</SelectItem>
            <SelectItem value="approved">معتمد</SelectItem>
            <SelectItem value="in_review">legacy: قيد المراجعة</SelectItem>
            <SelectItem value="suspended">موقوف</SelectItem>
            <SelectItem value="rejected">مرفوض</SelectItem>
          </SelectContent>
        </Select>
        <Select value={city} onValueChange={setCity}>
          <SelectTrigger className="w-40 bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">كل المدن</SelectItem>
            {cities.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={publishedFilter}
          onValueChange={(v) => setPublishedFilter(v as typeof publishedFilter)}
        >
          <SelectTrigger className="w-44 bg-card">
            <SelectValue placeholder="النشر" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">كل حالات النشر</SelectItem>
            <SelectItem value="yes">منشور في السوق</SelectItem>
            <SelectItem value="no">غير منشور</SelectItem>
          </SelectContent>
        </Select>
        <Select value={docsFilter} onValueChange={(v) => setDocsFilter(v as typeof docsFilter)}>
          <SelectTrigger className="w-48 bg-card">
            <SelectValue placeholder="الوثائق" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">كل المكاتب</SelectItem>
            <SelectItem value="missing">وثائق إلزامية ناقصة</SelectItem>
            <SelectItem value="complete">وثائق إلزامية مكتملة</SelectItem>
          </SelectContent>
        </Select>
        <Select value={mediaFilter} onValueChange={(v) => setMediaFilter(v as typeof mediaFilter)}>
          <SelectTrigger className="w-44 bg-card">
            <SelectValue placeholder="الوسائط" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">كل الوسائط</SelectItem>
            <SelectItem value="no_logo">بدون شعار</SelectItem>
            <SelectItem value="no_cover">بدون غلاف</SelectItem>
          </SelectContent>
        </Select>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-48 bg-card">
            <SelectValue placeholder="التصنيف" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">كل التصنيفات</SelectItem>
            {categoryOptions.map((c) => (
              <SelectItem key={c} value={c}>
                {c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={financingFilter} onValueChange={setFinancingFilter}>
          <SelectTrigger className="w-52 bg-card">
            <SelectValue placeholder="نوع الخدمة" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">كل أنواع الخدمة</SelectItem>
            {financingOptions.map((f) => (
              <SelectItem key={f} value={f}>
                {f}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sortMode} onValueChange={(v) => setSortMode(v as typeof sortMode)}>
          <SelectTrigger className="w-48 bg-card">
            <SelectValue placeholder="الترتيب" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="new">الأحدث أولاً</SelectItem>
            <SelectItem value="old">الأقدم أولاً</SelectItem>
            <SelectItem value="updated">آخر تحديث للسجل</SelectItem>
            <SelectItem value="leads">الأكثر leads</SelectItem>
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            const rows = (filtered ?? []).map((o) => ({
              المعرف: o.id,
              الاسم: o.name,
              المدينة: o.city,
              الحالة: o.status,
              الظهور: o.visibilityPublished ? "منشور" : "مخفي",
              التقييم: o.rating,
              عدد_الليدز: o.leadsCount,
              واتساب: o.whatsapp ?? "",
              هاتف: o.phone ?? "",
              أُنشئ_في: o.createdAt,
            }));
            const ok = exportToCSV(rows, "offices");
            if (!ok) toast.error("لا توجد مكاتب للتصدير ضمن الفلاتر الحالية.");
            else toast.success("تم تنزيل الملف (يفتح في Excel).");
          }}
        >
          <Download className="me-2 h-4 w-4" /> تصدير Excel
        </Button>
      </div>

      <DataTable<Office>
        data={filtered}
        loading={isLoading}
        columns={columns}
        rowKey={(o) => o.id}
        emptyTitle="لا توجد مكاتب"
      />

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent dir="rtl" className="max-w-lg">
          <DialogHeader>
            <DialogTitle>تعديل بيانات مكتب</DialogTitle>
          </DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="space-y-2">
              <Label>الاسم</Label>
              <Input value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>واتساب</Label>
              <Input
                dir="ltr"
                value={editWa}
                onChange={(e) => setEditWa(e.target.value)}
                className="num"
              />
            </div>
            <div className="space-y-2">
              <Label>هاتف</Label>
              <Input
                dir="ltr"
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="num"
              />
            </div>
            <div className="space-y-2">
              <Label>الوصف</Label>
              <Textarea rows={4} value={editDesc} onChange={(e) => setEditDesc(e.target.value)} />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
              إلغاء
            </Button>
            <Button type="button" disabled={patchM.isPending} onClick={() => patchM.mutate()}>
              {patchM.isPending ? "جاري الحفظ…" : "حفظ"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
