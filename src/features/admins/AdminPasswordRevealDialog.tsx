import { Copy } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type AdminPasswordRevealDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  adminName: string;
  email: string;
  password: string;
};

export function AdminPasswordRevealDialog({
  open,
  onOpenChange,
  adminName,
  email,
  password,
}: AdminPasswordRevealDialogProps) {
  async function copyPassword() {
    try {
      await navigator.clipboard.writeText(password);
      toast.success("تم نسخ كلمة المرور");
    } catch {
      toast.error("تعذّر النسخ — انسخ يدوياً");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent dir="rtl" className="max-w-lg">
        <DialogHeader>
          <DialogTitle>كلمة مرور المدير</DialogTitle>
          <p className="text-xs text-muted-foreground pt-2 text-pretty">
            كلمة مرور جديدة لـ <strong>{adminName}</strong> ({email}). انسخها الآن — لن تُعرض
            مرة أخرى بعد الإغلاق.
          </p>
        </DialogHeader>
        <div className="flex gap-2 py-2">
          <Input dir="ltr" readOnly value={password} className="font-mono text-sm" />
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="shrink-0"
            onClick={() => void copyPassword()}
            aria-label="نسخ كلمة المرور"
          >
            <Copy className="h-4 w-4" />
          </Button>
        </div>
        <DialogFooter>
          <Button type="button" onClick={() => onOpenChange(false)}>
            تم
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
