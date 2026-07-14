import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { ImageIcon, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { api } from "@/core/api";
import type { Office } from "@/core/types";
import { canMutateOffices } from "@/core/auth/permissions";
import { useAdminAuth } from "@/core/context/AdminAuthContext";
import type { BannerAdminRow, BannerInsertInput, BannerType } from "@/core/services/banners.service";
import {
  deleteBannerAdmin,
  insertBannerAdmin,
  updateBannerAdmin,
} from "@/core/services/banners.service";
import { BannerFormField } from "@/features/ops/banner-form-field";
import { BannerImageUrlField } from "@/features/ops/banner-image-url-field";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { DataTable, type Column } from "@/shared/components/DataTable";
import { SectionCard } from "@/shared/components/SectionCard";

export function BannersAdminPage() {
  const qc = useQueryClient();
  const { role } = useAdminAuth();
  const canMut = role != null && canMutateOffices(role);

  const q = useQuery({ queryKey: ["banners"], queryFn: api.banners });
  const officesQ = useQuery({ queryKey: ["offices"], queryFn: api.offices });
  const [edit, setEdit] = useState<BannerAdminRow | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const officeNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const o of officesQ.data ?? []) {
      m.set(o.id, o.name);
    }
    return m;
  }, [officesQ.data]);

  const invalidate = async () => {
    await qc.invalidateQueries({ queryKey: ["banners"] });
    await qc.invalidateQueries({ queryKey: ["kpi"] });
  };

  const saveM = useMutation({
    mutationFn: async () => {
      if (!edit) return;
      await updateBannerAdmin(getSupabase(), edit.id, {
        title_ar: edit.title_ar,
        subtitle_ar: edit.subtitle_ar,
        image_url: edit.image_url,
        banner_type: edit.banner_type,
        link_url: edit.banner_type === "external" ? edit.link_url : null,
        office_id: edit.banner_type === "office" ? edit.office_id : null,
        sort_order: edit.sort_order,
        active: edit.active,
      });
    },
    onSuccess: () => {
      toast.success("تم حفظ البنر");
      setEdit(null);
      void invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const createM = useMutation({
    mutationFn: async (draft: BannerInsertInput) => {
      if (draft.banner_type === "office" && !(draft.office_id ?? "").trim()) {
        throw new Error("اختر المكتب عند اختيار نوع «مكتب».");
      }
      await insertBannerAdmin(getSupabase(), draft);
    },
    onSuccess: () => {
      toast.success("تم إنشاء البنر");
      setCreateOpen(false);
      void invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const delM = useMutation({
    mutationFn: async (id: string) => {
      await deleteBannerAdmin(getSupabase(), id);
    },
    onSuccess: () => {
      toast.success("تم حذف البنر");
      void invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const columns: Column<BannerAdminRow>[] = [
    {
      key: "img",
      header: "",
      width: "72px",
      render: (b) => (
        <div className="h-14 w-20 overflow-hidden rounded-lg border border-border bg-muted">
          <img src={b.image_url} alt="" className="h-full w-full object-cover" />
        </div>
      ),
    },
    {
      key: "title",
      header: "العنوان",
      render: (b) => (
        <div>
          <div className="text-sm font-semibold">{b.title_ar}</div>
          {b.subtitle_ar ? (
            <div className="text-xs text-muted-foreground">{b.subtitle_ar}</div>
          ) : null}
        </div>
      ),
    },
    {
      key: "sort",
      header: "الترتيب",
      align: "center",
      render: (b) => <span className="num text-sm">{b.sort_order}</span>,
    },
    {
      key: "active",
      header: "نشط",
      align: "center",
      render: (b) =>
        b.active ? (
          <span className="text-xs font-semibold text-success">نعم</span>
        ) : (
          <span className="text-xs text-muted-foreground">لا</span>
        ),
    },
    {
      key: "banner_type",
      header: "النوع",
      render: (b) => (
        <span className="text-xs font-medium text-foreground">
          {b.banner_type === "office" ? "مكتب" : "رابط خارجي"}
        </span>
      ),
    },
    {
      key: "clicks",
      header: "نقرات",
      align: "center",
      render: (b) => <span className="num text-sm">{b.click_count}</span>,
    },
    {
      key: "link",
      header: "الوجهة",
      render: (b) =>
        b.banner_type === "office" ? (
          <span className="text-xs text-muted-foreground">
            {b.office_id
              ? (officeNameById.get(b.office_id) ?? `مكتب ${b.office_id.slice(0, 8)}…`)
              : "—"}
          </span>
        ) : b.link_url ? (
          <a
            href={b.link_url}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-primary underline"
          >
            فتح الرابط
          </a>
        ) : (
          <span className="text-xs text-muted-foreground">بدون رابط</span>
        ),
    },
    {
      key: "actions",
      header: "",
      align: "end",
      render: (b) => (
        <div className="flex justify-end gap-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!canMut}
            onClick={() => setEdit({ ...b })}
          >
            تعديل
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="text-destructive"
            disabled={!canMut}
            onClick={() => {
              if (!window.confirm("حذف هذا البنر نهائياً؟")) return;
              delM.mutate(b.id);
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-foreground">البنرات — التطبيق</h2>
          <p className="text-xs text-muted-foreground">
            البنرات النشطة والمرتبة تظهر في شاشة الرئيسية للتطبيق. الضيوف يرون البنرات النشطة فقط.
          </p>
        </div>
        <Button
          type="button"
          className="bg-gradient-brand text-primary-foreground"
          disabled={!canMut}
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="me-2 h-4 w-4" /> بنر جديد
        </Button>
      </div>

      <SectionCard
        title="قواعد الظهور"
        description="الموبايل يقرأ جدول banners حيث active=true مرتبة بـ sort_order تصاعدياً."
      >
        <ul className="list-disc space-y-1 pe-5 text-sm text-muted-foreground">
          <li>تعطيل البنر يخفيه فوراً عن التطبيق.</li>
          <li>رابط خارجي: يفتح المتصفح عند النقر (اختياري).</li>
          <li>مكتب: يفتح صفحة المكتب في التطبيق ويُحسب النقر في الإحصائيات.</li>
        </ul>
      </SectionCard>

      <DataTable<BannerAdminRow>
        rowKey={(b) => b.id}
        data={q.data}
        loading={q.isLoading}
        columns={columns}
        emptyTitle="لا توجد بنرات"
        emptyDescription="أنشئ بنراً لعرضه في التطبيق."
      />

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent dir="rtl">
          <CreateBannerForm
            canMut={canMut}
            offices={officesQ.data ?? []}
            officesLoading={officesQ.isLoading}
            loading={createM.isPending}
            onCancel={() => setCreateOpen(false)}
            onSubmit={(draft) => createM.mutate(draft)}
          />
        </DialogContent>
      </Dialog>

      <Dialog open={edit != null} onOpenChange={(o) => !o && setEdit(null)}>
        <DialogContent dir="rtl" className="max-w-lg">
          <DialogHeader>
            <DialogTitle>تعديل بنر</DialogTitle>
          </DialogHeader>
          {edit ? (
            <div className="space-y-3 py-2">
              <BannerFormField
                label="العنوان"
                value={edit.title_ar}
                onChange={(v) => setEdit({ ...edit, title_ar: v })}
              />
              <BannerFormField
                label="الوصف"
                value={edit.subtitle_ar ?? ""}
                onChange={(v) => setEdit({ ...edit, subtitle_ar: v })}
              />
              <BannerImageUrlField
                value={edit.image_url}
                disabled={!canMut}
                onChange={(v) => setEdit({ ...edit, image_url: v })}
              />
              <div>
                <Label className="text-sm">نوع البنر</Label>
                <Select
                  value={edit.banner_type}
                  onValueChange={(v) =>
                    setEdit({
                      ...edit,
                      banner_type: v as BannerType,
                      link_url: v === "office" ? null : edit.link_url,
                      office_id: v === "external" ? null : edit.office_id,
                    })
                  }
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="external">رابط خارجي</SelectItem>
                    <SelectItem value="office">مكتب في التطبيق</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {edit.banner_type === "external" ? (
                <BannerFormField
                  label="رابط الوجهة (اختياري)"
                  value={edit.link_url ?? ""}
                  onChange={(v) => setEdit({ ...edit, link_url: v })}
                />
              ) : (
                <div>
                  <Label className="text-sm">المكتب</Label>
                  <Select
                    value={edit.office_id ?? ""}
                    onValueChange={(v) => setEdit({ ...edit, office_id: v || null })}
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="اختر المكتب" />
                    </SelectTrigger>
                    <SelectContent>
                      {(officesQ.data ?? []).map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div>
                <Label>ترتيب العرض</Label>
                <Input
                  type="number"
                  className="mt-1"
                  value={edit.sort_order}
                  onChange={(e) => setEdit({ ...edit, sort_order: Number(e.target.value) || 0 })}
                />
              </div>
              <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
                <Label>نشط في التطبيق</Label>
                <Switch
                  checked={edit.active}
                  onCheckedChange={(c) => setEdit({ ...edit, active: c })}
                />
              </div>
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setEdit(null)}>
              إلغاء
            </Button>
            <Button
              type="button"
              disabled={!canMut || saveM.isPending}
              onClick={() => {
                if (!edit) return;
                if (edit.banner_type === "office" && !(edit.office_id ?? "").trim()) {
                  toast.error("اختر المكتب عند نوع «مكتب».");
                  return;
                }
                saveM.mutate();
              }}
            >
              حفظ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function CreateBannerForm(props: {
  canMut: boolean;
  offices: Office[];
  officesLoading: boolean;
  loading: boolean;
  onCancel: () => void;
  onSubmit: (draft: BannerInsertInput) => void;
}) {
  const [title, setTitle] = useState("");
  const [image, setImage] = useState("");
  const [bannerType, setBannerType] = useState<BannerType>("external");
  const [linkUrl, setLinkUrl] = useState("");
  const [officeId, setOfficeId] = useState("");

  const submit = () => {
    const t = title.trim();
    const img = image.trim();
    if (!t || !img) return;
    if (bannerType === "office" && !officeId.trim()) {
      toast.error("اختر المكتب.");
      return;
    }
    props.onSubmit({
      title_ar: t,
      image_url: img,
      banner_type: bannerType,
      link_url: bannerType === "external" ? linkUrl.trim() || null : null,
      office_id: bannerType === "office" ? officeId.trim() : null,
    });
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <ImageIcon className="h-4 w-4" /> بنر جديد
        </DialogTitle>
      </DialogHeader>
      <div className="space-y-3 py-2">
        <BannerFormField label="العنوان" value={title} onChange={setTitle} />
        <BannerImageUrlField value={image} disabled={!props.canMut} onChange={setImage} />
        <div>
          <Label className="text-sm">نوع البنر</Label>
          <Select
            value={bannerType}
            onValueChange={(v) => {
              setBannerType(v as BannerType);
              if (v === "external") setOfficeId("");
              else setLinkUrl("");
            }}
          >
            <SelectTrigger className="mt-1">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="external">رابط خارجي</SelectItem>
              <SelectItem value="office">مكتب في التطبيق</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {bannerType === "external" ? (
          <BannerFormField label="رابط الوجهة (اختياري)" value={linkUrl} onChange={setLinkUrl} />
        ) : (
          <div>
            <Label className="text-sm">المكتب</Label>
            <Select value={officeId} onValueChange={setOfficeId} disabled={props.officesLoading}>
              <SelectTrigger className="mt-1">
                <SelectValue placeholder={props.officesLoading ? "جاري التحميل…" : "اختر المكتب"} />
              </SelectTrigger>
              <SelectContent>
                {props.offices.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={props.onCancel}>
          إلغاء
        </Button>
        <Button
          type="button"
          disabled={props.loading || !title.trim() || !image.trim()}
          onClick={submit}
        >
          إنشاء
        </Button>
      </DialogFooter>
    </>
  );
}
