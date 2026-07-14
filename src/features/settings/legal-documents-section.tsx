import { useRef, useState, type ReactNode } from "react";
import { FileText, ScrollText, Upload } from "lucide-react";
import { SectionCard } from "@/shared/components/SectionCard";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import type { LegalDocumentSlot, LegalDocumentsSettings } from "@/core/services/settings.service";
import { uploadAppLegalDocument, type AppLegalKind } from "@/core/services/storage.service";
import { getSupabase } from "@/lib/supabase";
import { toast } from "sonner";

type Props = {
  value: LegalDocumentsSettings;
  onChange: (next: LegalDocumentsSettings) => void;
  disabled?: boolean;
};

export function LegalDocumentsSection({ value, onChange, disabled }: Props) {
  const privacyFileRef = useRef<HTMLInputElement>(null);
  const termsFileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<AppLegalKind | null>(null);

  const patchSlot = (key: keyof LegalDocumentsSettings, patch: Partial<LegalDocumentSlot>) => {
    onChange({
      ...value,
      [key]: { ...value[key], ...patch },
    });
  };

  const handleUpload = async (kind: AppLegalKind, file: File | undefined) => {
    if (!file) return;
    setUploading(kind);
    try {
      const { path, publicUrl } = await uploadAppLegalDocument({
        sb: getSupabase(),
        kind,
        file,
      });
      const slotKey = kind === "privacy" ? "privacy_policy" : "terms_and_conditions";
      patchSlot(slotKey, { file_path: path, public_url: publicUrl });
      toast.success(kind === "privacy" ? "تم رفع سياسة الخصوصية" : "تم رفع الشروط والأحكام");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذّر رفع الملف");
    } finally {
      setUploading(null);
    }
  };

  return (
    <SectionCard
      title="الشروط وسياسة الخصوصية"
      description="النص يظهر في تطبيق الموبايل (الحساب، التسجيل). يمكن رفع PDF اختياري."
    >
      <LegalSlotEditor
        icon={ScrollText}
        title="سياسة الخصوصية"
        slot={value.privacy_policy}
        disabled={disabled || uploading === "privacy"}
        onBodyChange={(body_ar) => patchSlot("privacy_policy", { body_ar })}
        onPickFile={() => privacyFileRef.current?.click()}
        fileInput={
          <input
            ref={privacyFileRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            disabled={disabled}
            onChange={(e) => {
              void handleUpload("privacy", e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        }
      />
      <div className="my-6 border-t border-border" />
      <LegalSlotEditor
        icon={FileText}
        title="الشروط والأحكام"
        slot={value.terms_and_conditions}
        disabled={disabled || uploading === "terms"}
        onBodyChange={(body_ar) => patchSlot("terms_and_conditions", { body_ar })}
        onPickFile={() => termsFileRef.current?.click()}
        fileInput={
          <input
            ref={termsFileRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            disabled={disabled}
            onChange={(e) => {
              void handleUpload("terms", e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        }
      />
    </SectionCard>
  );
}

function LegalSlotEditor({
  icon: Icon,
  title,
  slot,
  disabled,
  onBodyChange,
  onPickFile,
  fileInput,
}: {
  icon: typeof ScrollText;
  title: string;
  slot: LegalDocumentSlot;
  disabled?: boolean;
  onBodyChange: (body: string) => void;
  onPickFile: () => void;
  fileInput: ReactNode;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="h-4 w-4" />
        </div>
        <div>
          <p className="text-sm font-semibold text-foreground">{title}</p>
          <p className="text-xs text-muted-foreground">
            مفتاح Supabase: <span className="num">app.legal</span>
          </p>
        </div>
      </div>
      <div className="space-y-2">
        <Label className="text-xs">النص (عربي)</Label>
        <Textarea
          disabled={disabled}
          rows={5}
          dir="rtl"
          value={slot.body_ar}
          onChange={(e) => onBodyChange(e.target.value)}
          className="text-sm"
        />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {fileInput}
        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={onPickFile}>
          <Upload className="me-2 h-4 w-4" />
          رفع PDF
        </Button>
        {slot.public_url ? (
          <a
            href={slot.public_url}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-primary underline-offset-2 hover:underline num"
          >
            عرض الملف المرفوع
          </a>
        ) : (
          <span className="text-xs text-muted-foreground">لا يوجد ملف PDF مرفوع</span>
        )}
      </div>
    </div>
  );
}
