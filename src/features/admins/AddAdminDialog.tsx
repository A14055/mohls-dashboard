import { useEffect, useState } from "react";
import { Copy, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import type { AdminRole } from "@/core/types";
import { generateTempPassword } from "@/core/utils/generate-temp-password";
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

const ROLE_LABEL: Record<AdminRole, string> = {
  super_admin: "مدير عام",
  moderator: "مشرف",
  viewer: "مراقب",
};

type AddAdminDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  busy: boolean;
  onSubmit: (payload: {
    email: string;
    displayName: string;
    password: string;
    adminRole: AdminRole;
  }) => void;
};

export function AddAdminDialog({ open, onOpenChange, busy, onSubmit }: AddAdminDialogProps) {
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newDisplayName, setNewDisplayName] = useState("");
  const [pickRole, setPickRole] = useState<AdminRole>("moderator");

  useEffect(() => {
    if (open) setNewPassword(generateTempPassword());
  }, [open]);

  function resetForm() {
    setNewEmail("");
    setNewDisplayName("");
    setPickRole("moderator");
    setNewPassword(generateTempPassword());
  }

  function handleOpenChange(next: boolean) {
    if (!next) resetForm();
    onOpenChange(next);
  }

  async function copyPassword() {
    try {
      await navigator.clipboard.writeText(newPassword);
      toast.success("تم نسخ كلمة المرور");
    } catch {
      toast.error("تعذّر النسخ — انسخ يدوياً");
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent dir="rtl" className="max-w-lg">
        <DialogHeader>
          <DialogTitle>إضافة مدير لوحة</DialogTitle>
          <p className="text-xs text-muted-foreground pt-2 text-pretty">
            انسخ كلمة المرور قبل الإنشاء — لن تُعرض مرة أخرى بعد الإغلاق.
          </p>
        </DialogHeader>
        <div className="grid gap-3 py-2">
          <div className="space-y-2">
            <Label>الاسم المعروض</Label>
            <Input value={newDisplayName} onChange={(e) => setNewDisplayName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>البريد</Label>
            <Input
              dir="ltr"
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label>كلمة المرور</Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 gap-1 text-xs"
                onClick={() => setNewPassword(generateTempPassword())}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden />
                توليد جديدة
              </Button>
            </div>
            <div className="flex gap-2">
              <Input
                dir="ltr"
                type="text"
                autoComplete="new-password"
                readOnly={false}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="font-mono text-sm"
              />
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
          </div>
          <div className="space-y-2">
            <Label>دور اللوحة</Label>
            <Select value={pickRole} onValueChange={(v) => setPickRole(v as AdminRole)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="super_admin">{ROLE_LABEL.super_admin}</SelectItem>
                <SelectItem value="moderator">{ROLE_LABEL.moderator}</SelectItem>
                <SelectItem value="viewer">{ROLE_LABEL.viewer}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
            إلغاء
          </Button>
          <Button
            type="button"
            disabled={
              busy ||
              newEmail.trim().length < 3 ||
              newDisplayName.trim().length < 1 ||
              newPassword.trim().length < 8
            }
            onClick={() =>
              onSubmit({
                email: newEmail.trim(),
                displayName: newDisplayName.trim(),
                password: newPassword.trim(),
                adminRole: pickRole,
              })
            }
          >
            {busy ? "جاري الإنشاء…" : "إنشاء مدير"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
