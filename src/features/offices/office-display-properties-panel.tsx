import { useEffect, useState } from "react";
import { Plus, Sparkles, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { updateOfficeDisplayProperties } from "@/core/services/offices.service";
import type { OfficeAdminDetail } from "@/core/types";
import { getSupabase } from "@/lib/supabase";

type Props = {
  office: OfficeAdminDetail;
  profileId: string | null;
  canEdit: boolean;
  onSaved: () => Promise<void>;
};

export function OfficeDisplayPropertiesPanel({ office, profileId, canEdit, onSaved }: Props) {
  const [isFeatured, setIsFeatured] = useState(office.isFeatured);
  const [labels, setLabels] = useState<string[]>(office.displayProperties);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setIsFeatured(office.isFeatured);
    setLabels(office.displayProperties);
  }, [office.isFeatured, office.displayProperties]);

  function addLabel() {
    const t = draft.trim();
    if (!t) return;
    if (labels.includes(t)) {
      toast.message("الخاصية موجودة مسبقاً");
      return;
    }
    setLabels((prev) => [...prev, t]);
    setDraft("");
  }

  async function save() {
    if (!profileId || !canEdit) return;
    setSaving(true);
    try {
      await updateOfficeDisplayProperties(getSupabase(), {
        officeId: office.id,
        officeName: office.name,
        actorId: profileId,
        isFeatured,
        displayProperties: labels,
      });
      toast.success("تم حفظ خصائص العرض");
      await onSaved();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذّر الحفظ");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4 rounded-2xl border border-primary/20 bg-primary/5 p-5">
      <h3 className="flex items-center gap-2 text-sm font-bold text-foreground">
        <Sparkles className="h-4 w-4 text-primary" />
        خصائص العرض في التطبيق
      </h3>
      <p className="text-xs leading-relaxed text-muted-foreground">
        تُدار يدوياً من الإدارة فقط. «مميّز» يظهر في الشريط الأفقي بالرئيسية (مع تفعيل القسم من
        الإعدادات). الشارات تظهر في صفحة تفاصيل المكتب فقط عند إضافتها.
      </p>

      <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-card p-3">
        <div className="flex items-start gap-2">
          <Star className="mt-0.5 h-4 w-4 text-amber-500" />
          <div>
            <p className="text-sm font-semibold">مميّز (شريط أفقي)</p>
            <p className="text-xs text-muted-foreground">is_featured في قاعدة البيانات</p>
          </div>
        </div>
        <Switch
          disabled={!canEdit || saving}
          checked={isFeatured}
          onCheckedChange={setIsFeatured}
        />
      </div>

      <div className="space-y-2">
        <Label className="text-xs">شارات صفحة التفاصيل (عربي)</Label>
        <div className="flex gap-2">
          <Input
            dir="rtl"
            placeholder="مثال: موثوق، عروض خاصة"
            value={draft}
            disabled={!canEdit || saving}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addLabel();
              }
            }}
          />
          <Button type="button" variant="outline" size="icon" disabled={!canEdit || saving} onClick={addLabel}>
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        {labels.length === 0 ? (
          <p className="text-xs text-muted-foreground">لا توجد شارات — لن يظهر قسم الخصائص في التطبيق.</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {labels.map((label) => (
              <li
                key={label}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium"
              >
                {label}
                <button
                  type="button"
                  className="text-muted-foreground hover:text-destructive"
                  disabled={!canEdit || saving}
                  onClick={() => setLabels((prev) => prev.filter((x) => x !== label))}
                  aria-label={`حذف ${label}`}
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Button
        type="button"
        className="bg-gradient-brand text-primary-foreground"
        disabled={!canEdit || !profileId || saving}
        onClick={() => void save()}
      >
        {saving ? "جاري الحفظ…" : "حفظ خصائص العرض"}
      </Button>
    </div>
  );
}
