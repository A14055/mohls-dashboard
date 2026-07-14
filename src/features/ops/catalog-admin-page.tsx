import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { api } from "@/core/api";
import { canMutateOffices } from "@/core/auth/permissions";
import { useAdminAuth } from "@/core/context/AdminAuthContext";
import type {
  CategoryAdminRow,
  CityAdminRow,
  FinancingTypeAdminRow,
} from "@/core/services/catalog.service";
import type { CatalogUsageMaps } from "@/core/services/catalog-usage.service";
import {
  deleteCategoryIfUnused,
  deleteCityIfUnused,
  deleteFinancingTypeIfUnused,
  upsertCategory,
  upsertCity,
  upsertFinancingType,
} from "@/core/services/catalog.service";
import { getSupabase } from "@/lib/supabase";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataTable, type Column } from "@/shared/components/DataTable";
import { SectionCard } from "@/shared/components/SectionCard";

type TabKey = "categories" | "cities" | "financing";

export function CatalogAdminPage() {
  const qc = useQueryClient();
  const { role } = useAdminAuth();
  const canMut = role != null && canMutateOffices(role);
  const [tab, setTab] = useState<TabKey>("categories");

  const catQ = useQuery({ queryKey: ["catalog", "categories"], queryFn: api.catalogCategories });
  const cityQ = useQuery({ queryKey: ["catalog", "cities"], queryFn: api.catalogCities });
  const finQ = useQuery({ queryKey: ["catalog", "financing"], queryFn: api.catalogFinancingTypes });
  const usageQ = useQuery({ queryKey: ["catalog", "usage"], queryFn: api.catalogUsage });

  const inv = async () => {
    await qc.invalidateQueries({ queryKey: ["catalog"] });
    await qc.invalidateQueries({ queryKey: ["offices"] });
    await qc.invalidateQueries({ queryKey: ["kpi"] });
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-bold text-foreground">الكتالوج — التطبيق</h2>
        <p className="text-xs text-muted-foreground">
          التصنيفات والمدن وأنواع الخدمة تُستخدم في فلاتر التطبيق وربط المكاتب. الحذف مسموح فقط عند
          عدم وجود ارتباطات.
        </p>
      </div>

      <SectionCard
        title="تأثير الموبايل"
        description="قوائم التصفية في التطبيق تقرأ هذه الجداول (مرتبة بـ sort_order)."
      >
        <p className="text-sm text-muted-foreground">
          بعد التعديل قد تحتاج لتحديث التطبيق لرؤية التغييرات؛ المكاتب المرتبطة تحتفظ بالـ UUIDs
          الحالية.
        </p>
      </SectionCard>

      <Tabs value={tab} onValueChange={(v) => setTab(v as TabKey)} dir="rtl">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="categories">التصنيفات</TabsTrigger>
          <TabsTrigger value="cities">المدن</TabsTrigger>
          <TabsTrigger value="financing">أنواع الخدمة</TabsTrigger>
        </TabsList>
        <TabsContent value="categories" className="mt-4">
          <CategoryTable
            rows={catQ.data}
            loading={catQ.isLoading}
            usage={usageQ.data}
            usageLoading={usageQ.isLoading}
            canMut={canMut}
            onChanged={inv}
          />
        </TabsContent>
        <TabsContent value="cities" className="mt-4">
          <CityTable
            rows={cityQ.data}
            loading={cityQ.isLoading}
            usage={usageQ.data}
            usageLoading={usageQ.isLoading}
            canMut={canMut}
            onChanged={inv}
          />
        </TabsContent>
        <TabsContent value="financing" className="mt-4">
          <FinancingTable
            rows={finQ.data}
            loading={finQ.isLoading}
            usage={usageQ.data}
            usageLoading={usageQ.isLoading}
            canMut={canMut}
            onChanged={inv}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function CategoryTable(props: {
  rows: CategoryAdminRow[] | undefined;
  loading: boolean;
  usage: CatalogUsageMaps | undefined;
  usageLoading: boolean;
  canMut: boolean;
  onChanged: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Partial<CategoryAdminRow>>({});

  const m = useMutation({
    mutationFn: async () => {
      await upsertCategory(getSupabase(), {
        id: draft.id,
        name_ar: draft.name_ar ?? "",
        name_en: draft.name_en,
        slug: draft.slug,
        sort_order: draft.sort_order ?? 0,
      });
    },
    onSuccess: async () => {
      toast.success("تم الحفظ");
      setOpen(false);
      setDraft({});
      await props.onChanged();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      await deleteCategoryIfUnused(getSupabase(), id);
    },
    onSuccess: async () => {
      toast.success("تم الحذف");
      await props.onChanged();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const cols: Column<CategoryAdminRow>[] = [
    { key: "n", header: "الاسم", render: (r) => <span className="font-medium">{r.name_ar}</span> },
    {
      key: "slug",
      header: "slug",
      render: (r) => <span className="text-xs text-muted-foreground">{r.slug ?? "—"}</span>,
    },
    {
      key: "so",
      header: "ترتيب",
      align: "center",
      render: (r) => <span className="num text-sm">{r.sort_order}</span>,
    },
    {
      key: "use",
      header: "مكاتب",
      align: "center",
      render: (r) => (
        <span className="num text-sm" title="عدد المكاتب المرتبطة بهذا التصنيف">
          {props.usageLoading ? "…" : (props.usage?.categoryById[r.id] ?? 0)}
        </span>
      ),
    },
    {
      key: "a",
      header: "",
      align: "end",
      render: (r) => {
        const n = props.usage?.categoryById[r.id] ?? 0;
        const blocked = props.usageLoading || n > 0;
        return (
          <div className="flex justify-end gap-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!props.canMut}
              onClick={() => {
                setDraft(r);
                setOpen(true);
              }}
            >
              <Pencil className="h-3 w-3" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-destructive"
              disabled={!props.canMut || blocked}
              title={
                blocked && n > 0
                  ? `مرتبط بـ ${n} مكتباً — احذف الربط أولاً أو عطّل التصنيف`
                  : undefined
              }
              onClick={() => {
                if (!window.confirm("حذف التصنيف إن لم يُستخدم؟")) return;
                del.mutate(r.id);
              }}
            >
              <Trash2 className="h-3 w-3" />
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button
          type="button"
          size="sm"
          disabled={!props.canMut}
          onClick={() => {
            setDraft({});
            setOpen(true);
          }}
        >
          <Plus className="me-1 h-3 w-3" /> إضافة
        </Button>
      </div>
      <DataTable<CategoryAdminRow>
        rowKey={(r) => r.id}
        data={props.rows}
        loading={props.loading}
        columns={cols}
        emptyTitle="لا توجد تصنيفات"
      />
      <CatalogEditDialog
        open={open}
        title={draft.id ? "تعديل تصنيف" : "تصنيف جديد"}
        onOpenChange={setOpen}
        canMut={props.canMut}
        saving={m.isPending}
        onSave={() => m.mutate()}
      >
        <L
          v="الاسم (عربي)"
          value={draft.name_ar ?? ""}
          onChange={(v) => setDraft({ ...draft, name_ar: v })}
        />
        <L
          v="الاسم (إنجليزي)"
          value={draft.name_en ?? ""}
          onChange={(v) => setDraft({ ...draft, name_en: v })}
        />
        <L v="slug" value={draft.slug ?? ""} onChange={(v) => setDraft({ ...draft, slug: v })} />
        <div>
          <Label>ترتيب</Label>
          <Input
            type="number"
            className="mt-1"
            value={draft.sort_order ?? 0}
            onChange={(e) => setDraft({ ...draft, sort_order: Number(e.target.value) || 0 })}
          />
        </div>
      </CatalogEditDialog>
    </div>
  );
}

function CityTable(props: {
  rows: CityAdminRow[] | undefined;
  loading: boolean;
  usage: CatalogUsageMaps | undefined;
  usageLoading: boolean;
  canMut: boolean;
  onChanged: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Partial<CityAdminRow>>({});

  const m = useMutation({
    mutationFn: async () => {
      await upsertCity(getSupabase(), {
        id: draft.id,
        name_ar: draft.name_ar ?? "",
        name_en: draft.name_en,
        region: draft.region,
        sort_order: draft.sort_order ?? 0,
      });
    },
    onSuccess: async () => {
      toast.success("تم الحفظ");
      setOpen(false);
      setDraft({});
      await props.onChanged();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      await deleteCityIfUnused(getSupabase(), id);
    },
    onSuccess: async () => {
      toast.success("تم الحذف");
      await props.onChanged();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const cols: Column<CityAdminRow>[] = [
    {
      key: "n",
      header: "المدينة",
      render: (r) => <span className="font-medium">{r.name_ar}</span>,
    },
    {
      key: "so",
      header: "ترتيب",
      align: "center",
      render: (r) => <span className="num text-sm">{r.sort_order}</span>,
    },
    {
      key: "use",
      header: "مكاتب",
      align: "center",
      render: (r) => (
        <span className="num text-sm" title="مكاتب تستخدم city_id = هذا الصف">
          {props.usageLoading ? "…" : (props.usage?.cityById[r.id] ?? 0)}
        </span>
      ),
    },
    {
      key: "a",
      header: "",
      align: "end",
      render: (r) => {
        const n = props.usage?.cityById[r.id] ?? 0;
        const blocked = props.usageLoading || n > 0;
        return (
          <div className="flex justify-end gap-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!props.canMut}
              onClick={() => {
                setDraft(r);
                setOpen(true);
              }}
            >
              <Pencil className="h-3 w-3" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-destructive"
              disabled={!props.canMut || blocked}
              title={
                blocked && n > 0 ? `${n} مكتب يستخدم هذه المدينة — غيّر city_id أولاً` : undefined
              }
              onClick={() => {
                if (!window.confirm("حذف المدينة إن لم تُستخدم في مكاتب؟")) return;
                del.mutate(r.id);
              }}
            >
              <Trash2 className="h-3 w-3" />
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button
          type="button"
          size="sm"
          disabled={!props.canMut}
          onClick={() => {
            setDraft({});
            setOpen(true);
          }}
        >
          <Plus className="me-1 h-3 w-3" /> إضافة
        </Button>
      </div>
      <DataTable<CityAdminRow>
        rowKey={(r) => r.id}
        data={props.rows}
        loading={props.loading}
        columns={cols}
        emptyTitle="لا توجد مدن"
      />
      <CatalogEditDialog
        open={open}
        title={draft.id ? "تعديل مدينة" : "مدينة جديدة"}
        onOpenChange={setOpen}
        canMut={props.canMut}
        saving={m.isPending}
        onSave={() => m.mutate()}
      >
        <L
          v="الاسم (عربي)"
          value={draft.name_ar ?? ""}
          onChange={(v) => setDraft({ ...draft, name_ar: v })}
        />
        <L
          v="الاسم (إنجليزي)"
          value={draft.name_en ?? ""}
          onChange={(v) => setDraft({ ...draft, name_en: v })}
        />
        <L
          v="المنطقة"
          value={draft.region ?? ""}
          onChange={(v) => setDraft({ ...draft, region: v })}
        />
        <div>
          <Label>ترتيب</Label>
          <Input
            type="number"
            className="mt-1"
            value={draft.sort_order ?? 0}
            onChange={(e) => setDraft({ ...draft, sort_order: Number(e.target.value) || 0 })}
          />
        </div>
      </CatalogEditDialog>
    </div>
  );
}

function FinancingTable(props: {
  rows: FinancingTypeAdminRow[] | undefined;
  loading: boolean;
  usage: CatalogUsageMaps | undefined;
  usageLoading: boolean;
  canMut: boolean;
  onChanged: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Partial<FinancingTypeAdminRow>>({});

  const m = useMutation({
    mutationFn: async () => {
      await upsertFinancingType(getSupabase(), {
        id: draft.id,
        name_ar: draft.name_ar ?? "",
        name_en: draft.name_en,
        slug: draft.slug,
        sort_order: draft.sort_order ?? 0,
      });
    },
    onSuccess: async () => {
      toast.success("تم الحفظ");
      setOpen(false);
      setDraft({});
      await props.onChanged();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const del = useMutation({
    mutationFn: async (id: string) => {
      await deleteFinancingTypeIfUnused(getSupabase(), id);
    },
    onSuccess: async () => {
      toast.success("تم الحذف");
      await props.onChanged();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const cols: Column<FinancingTypeAdminRow>[] = [
    { key: "n", header: "النوع", render: (r) => <span className="font-medium">{r.name_ar}</span> },
    {
      key: "slug",
      header: "slug",
      render: (r) => <span className="text-xs text-muted-foreground">{r.slug ?? "—"}</span>,
    },
    {
      key: "so",
      header: "ترتيب",
      align: "center",
      render: (r) => <span className="num text-sm">{r.sort_order}</span>,
    },
    {
      key: "use",
      header: "مكاتب",
      align: "center",
      render: (r) => (
        <span className="num text-sm" title="عدد الربط في office_financing_types">
          {props.usageLoading ? "…" : (props.usage?.financingById[r.id] ?? 0)}
        </span>
      ),
    },
    {
      key: "a",
      header: "",
      align: "end",
      render: (r) => {
        const n = props.usage?.financingById[r.id] ?? 0;
        const blocked = props.usageLoading || n > 0;
        return (
          <div className="flex justify-end gap-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!props.canMut}
              onClick={() => {
                setDraft(r);
                setOpen(true);
              }}
            >
              <Pencil className="h-3 w-3" />
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="text-destructive"
              disabled={!props.canMut || blocked}
              title={
                blocked && n > 0 ? `مرتبط بـ ${n} ربطاً — أزل الربط من المكاتب أولاً` : undefined
              }
              onClick={() => {
                if (!window.confirm("حذف نوع الخدمة إن لم يُستخدم؟")) return;
                del.mutate(r.id);
              }}
            >
              <Trash2 className="h-3 w-3" />
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button
          type="button"
          size="sm"
          disabled={!props.canMut}
          onClick={() => {
            setDraft({});
            setOpen(true);
          }}
        >
          <Plus className="me-1 h-3 w-3" /> إضافة
        </Button>
      </div>
      <DataTable<FinancingTypeAdminRow>
        rowKey={(r) => r.id}
        data={props.rows}
        loading={props.loading}
        columns={cols}
        emptyTitle="لا توجد أنواع خدمة"
      />
      <CatalogEditDialog
        open={open}
        title={draft.id ? "تعديل نوع خدمة" : "نوع خدمة جديد"}
        onOpenChange={setOpen}
        canMut={props.canMut}
        saving={m.isPending}
        onSave={() => m.mutate()}
      >
        <L
          v="الاسم (عربي)"
          value={draft.name_ar ?? ""}
          onChange={(v) => setDraft({ ...draft, name_ar: v })}
        />
        <L
          v="الاسم (إنجليزي)"
          value={draft.name_en ?? ""}
          onChange={(v) => setDraft({ ...draft, name_en: v })}
        />
        <L v="slug" value={draft.slug ?? ""} onChange={(v) => setDraft({ ...draft, slug: v })} />
        <div>
          <Label>ترتيب</Label>
          <Input
            type="number"
            className="mt-1"
            value={draft.sort_order ?? 0}
            onChange={(e) => setDraft({ ...draft, sort_order: Number(e.target.value) || 0 })}
          />
        </div>
      </CatalogEditDialog>
    </div>
  );
}

function L(props: { v: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <Label>{props.v}</Label>
      <Input
        className="mt-1"
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      />
    </div>
  );
}

function CatalogEditDialog(props: {
  open: boolean;
  title: string;
  onOpenChange: (o: boolean) => void;
  canMut: boolean;
  saving: boolean;
  onSave: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent dir="rtl" className="max-w-md">
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3 py-2">{props.children}</div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => props.onOpenChange(false)}>
            إلغاء
          </Button>
          <Button type="button" disabled={!props.canMut || props.saving} onClick={props.onSave}>
            حفظ
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
