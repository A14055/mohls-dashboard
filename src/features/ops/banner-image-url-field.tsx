import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";

import { uploadBannerImage } from "@/core/services/storage.service";
import { getSupabase } from "@/lib/supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function BannerImageUrlField(props: {
  value: string;
  onChange: (url: string) => void;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const onPick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || props.disabled) return;
    setBusy(true);
    try {
      const { publicUrl } = await uploadBannerImage({ sb: getSupabase(), file });
      props.onChange(publicUrl);
      toast.success("تم رفع الصورة");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "فشل الرفع");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <Label>رابط الصورة</Label>
      <Input
        className="mt-1"
        dir="ltr"
        value={props.value}
        disabled={props.disabled || busy}
        onChange={(e) => props.onChange(e.target.value)}
        placeholder="https://… أو ارفع ملفاً"
      />
      <div className="flex flex-wrap items-center gap-2">
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={onPick} />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={props.disabled || busy}
          onClick={() => inputRef.current?.click()}
        >
          <Upload className="me-1 h-4 w-4" />
          {busy ? "جاري الرفع…" : "رفع من الجهاز"}
        </Button>
        <p className="text-[11px] text-muted-foreground">
          التخزين: bucket عام <code className="rounded bg-muted px-1">banners</code> (مسار admin/…).
          تأكد من تطبيق migration 020 إن لم يكن الـ bucket موجوداً.
        </p>
      </div>
    </div>
  );
}
