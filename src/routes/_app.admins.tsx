import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { UserPlus, MoreHorizontal, Trash2, KeyRound } from "lucide-react";
import { api } from "@/core/api";
import { canManageAdmins, canModifyAdminTarget } from "@/core/auth/permissions";
import { useAdminAuth } from "@/core/context/AdminAuthContext";
import type { Admin, AdminRole } from "@/core/types";
import { setAdminMembershipActive } from "@/core/services/admins.service";
import { DataTable, type Column } from "@/shared/components/DataTable";
import { SectionCard } from "@/shared/components/SectionCard";
import { StatusPill } from "@/shared/components/StatusPill";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { formatRelative } from "@/core/utils";
import { Check, X } from "lucide-react";
import { getSupabase } from "@/lib/supabase";
import { provisionDashboardAdminFn } from "@/rpc/dashboard-provision.server";
import { deleteDashboardAdminFn } from "@/rpc/delete-dashboard-admin.server";
import { resetDashboardAdminPasswordFn } from "@/rpc/reset-dashboard-admin-password.server";
import { AddAdminDialog } from "@/features/admins/AddAdminDialog";
import { AdminPasswordRevealDialog } from "@/features/admins/AdminPasswordRevealDialog";
import { toast } from "sonner";

export const Route = createFileRoute("/_app/admins")({ component: AdminsPage });

const ROLE_LABEL: Record<AdminRole, string> = {
  super_admin: "مدير عام",
  moderator: "مشرف",
  viewer: "مراقب",
};

const PERMISSIONS = [
  {
    key: "view_dashboard",
    label: "عرض لوحة التحكم",
    roles: ["super_admin", "moderator", "viewer"],
  },
  { key: "manage_offices", label: "إدارة المكاتب", roles: ["super_admin", "moderator"] },
  { key: "approve_offices", label: "اعتماد المكاتب", roles: ["super_admin", "moderator"] },
  { key: "manage_users", label: "إدارة المستخدمين", roles: ["super_admin", "moderator"] },
  {
    key: "view_leads",
    label: "عرض الـ Leads",
    roles: ["super_admin", "moderator", "viewer"],
  },
  { key: "export_data", label: "تصدير البيانات", roles: ["super_admin", "moderator"] },
  { key: "manage_admins", label: "إدارة المدراء", roles: ["super_admin"] },
  { key: "system_settings", label: "إعدادات النظام", roles: ["super_admin"] },
];

function AdminsPage() {
  const qc = useQueryClient();
  const { profileId, role, session } = useAdminAuth();
  const superOnly = profileId != null && role != null && canManageAdmins(role);
  const runProvisionAdmin = useServerFn(provisionDashboardAdminFn);
  const runDeleteAdmin = useServerFn(deleteDashboardAdminFn);
  const runResetAdminPassword = useServerFn(resetDashboardAdminPasswordFn);

  const { data, isLoading } = useQuery({ queryKey: ["admins"], queryFn: api.admins });

  const [open, setOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Admin | null>(null);
  const [resetTarget, setResetTarget] = useState<Admin | null>(null);
  const [revealedPassword, setRevealedPassword] = useState<{
    name: string;
    email: string;
    password: string;
  } | null>(null);

  function canManageTarget(admin: Admin): boolean {
    if (profileId == null || role == null) return false;
    return canModifyAdminTarget(role, admin, profileId);
  }

  const addM = useMutation({
    mutationFn: async (payload: {
      email: string;
      displayName: string;
      password: string;
      adminRole: AdminRole;
    }) => {
      const token = session?.access_token;
      if (!token) throw new Error("لا يوجد جلسة — سجّل الدخول من جديد.");
      return runProvisionAdmin({
        data: {
          callerAccessToken: token,
          email: payload.email,
          password: payload.password,
          displayName: payload.displayName,
          adminRole: payload.adminRole,
        },
      });
    },
    onSuccess: async (res) => {
      toast.success(res.wasExisting ? "تم ضبط المستخدم وإضافة صلاحية المدير" : "تم إنشاء مدير جديد");
      setOpen(false);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["admins"] }),
        qc.invalidateQueries({ queryKey: ["activity"] }),
      ]);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const toggleM = useMutation({
    mutationFn: async (p: { uid: string; active: boolean }) => {
      if (!profileId) return;
      await setAdminMembershipActive(getSupabase(), p.uid, p.active, profileId);
    },
    onSuccess: async () => {
      toast.success("تم تحديث حالة المدير");
      await qc.invalidateQueries({ queryKey: ["admins"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const resetPasswordM = useMutation({
    mutationFn: async (target: Admin) => {
      const token = session?.access_token;
      if (!token) throw new Error("لا يوجد جلسة — سجّل الدخول من جديد.");
      return runResetAdminPassword({
        data: { callerAccessToken: token, targetProfileId: target.id },
      });
    },
    onSuccess: async (res) => {
      setResetTarget(null);
      setRevealedPassword({ name: res.name, email: res.email, password: res.password });
      try {
        await navigator.clipboard.writeText(res.password);
        toast.success("تم تعيين كلمة مرور جديدة ونسخها");
      } catch {
        toast.success("تم تعيين كلمة مرور جديدة — انسخها من النافذة");
      }
      await qc.invalidateQueries({ queryKey: ["activity"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteM = useMutation({
    mutationFn: async (uid: string) => {
      const token = session?.access_token;
      if (!token) throw new Error("لا يوجد جلسة — سجّل الدخول من جديد.");
      return runDeleteAdmin({ data: { callerAccessToken: token, targetProfileId: uid } });
    },
    onSuccess: async () => {
      toast.success("تم حذف المدير من اللوحة");
      setDeleteTarget(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["admins"] }),
        qc.invalidateQueries({ queryKey: ["activity"] }),
      ]);
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const columns: Column<Admin>[] = [
    {
      key: "name",
      header: "المدير",
      render: (a) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-brand text-xs font-bold text-primary-foreground">
            {a.name
              .split(" ")
              .map((s) => s[0])
              .slice(0, 2)
              .join("")}
          </div>
          <div>
            <div className="text-sm font-semibold text-foreground">{a.name}</div>
            <div className="text-xs text-muted-foreground">{a.email}</div>
          </div>
        </div>
      ),
    },
    {
      key: "role",
      header: "الدور",
      render: (a) => (
        <span className="rounded-lg bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">
          {ROLE_LABEL[a.role]}
        </span>
      ),
    },
    { key: "status", header: "الحالة", render: (a) => <StatusPill status={a.status} /> },
    {
      key: "last",
      header: "آخر نشاط",
      render: (a) => (
        <span className="text-xs text-muted-foreground">{formatRelative(a.lastActive)}</span>
      ),
    },
    {
      key: "actions",
      header: "",
      align: "end",
      width: "60px",
      render: (a) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8" type="button">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              disabled={!superOnly}
              onClick={() => setResetTarget(a)}
            >
              <KeyRound className="me-2 h-4 w-4" />
              نسخ كلمة المرور
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={!canManageTarget(a)}
              onClick={() => toggleM.mutate({ uid: a.id, active: a.status !== "active" })}
            >
              {a.status === "active" ? "تعطيل" : "تفعيل"}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              disabled={!canManageTarget(a)}
              className="text-destructive focus:text-destructive"
              onClick={() => setDeleteTarget(a)}
            >
              <Trash2 className="me-2 h-4 w-4" />
              حذف المدير
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-foreground">المدراء</h2>
          <p className="text-xs text-muted-foreground">{data?.length ?? 0} مدير لديهم وصول للوحة</p>
        </div>
        <Button
          type="button"
          className="bg-gradient-brand text-primary-foreground hover:opacity-95"
          disabled={!superOnly}
          onClick={() => setOpen(true)}
        >
          <UserPlus className="me-2 h-4 w-4" /> إضافة مدير
        </Button>
      </div>

      <DataTable<Admin>
        data={data}
        loading={isLoading}
        columns={columns}
        rowKey={(a) => a.id}
        emptyTitle="لا يوجد مدراء"
      />

      <SectionCard title="مصفوفة الصلاحيات" description="عرض الصلاحيات حسب الدور" padded={false}>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-6 py-3 text-start">الصلاحية</th>
                {(["super_admin", "moderator", "viewer"] as AdminRole[]).map((r) => (
                  <th key={r} className="px-6 py-3 text-center">
                    {ROLE_LABEL[r]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {PERMISSIONS.map((p) => (
                <tr key={p.key} className="hover:bg-muted/30">
                  <td className="px-6 py-3.5 font-medium text-foreground">{p.label}</td>
                  {(["super_admin", "moderator", "viewer"] as AdminRole[]).map((r) => (
                    <td key={r} className="px-6 py-3.5 text-center">
                      {p.roles.includes(r) ? (
                        <Check className="mx-auto h-4 w-4 text-success" />
                      ) : (
                        <X className="mx-auto h-4 w-4 text-muted-foreground/40" />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <AddAdminDialog
        open={open}
        onOpenChange={setOpen}
        busy={addM.isPending}
        onSubmit={(payload) => addM.mutate(payload)}
      />

      <AlertDialog open={resetTarget != null} onOpenChange={(v) => !v && setResetTarget(null)}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>تعيين كلمة مرور جديدة؟</AlertDialogTitle>
            <AlertDialogDescription className="text-pretty">
              لا يمكن استرجاع كلمة المرور الحالية. سيتم إنشاء كلمة مرور جديدة لـ{" "}
              <strong>{resetTarget?.name}</strong> ونسخها إلى الحافظة.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-2">
            <AlertDialogCancel type="button">إلغاء</AlertDialogCancel>
            <AlertDialogAction
              type="button"
              disabled={resetPasswordM.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (resetTarget) resetPasswordM.mutate(resetTarget);
              }}
            >
              {resetPasswordM.isPending ? "جاري التعيين…" : "تعيين ونسخ"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AdminPasswordRevealDialog
        open={revealedPassword != null}
        onOpenChange={(v) => !v && setRevealedPassword(null)}
        adminName={revealedPassword?.name ?? ""}
        email={revealedPassword?.email ?? ""}
        password={revealedPassword?.password ?? ""}
      />

      <AlertDialog open={deleteTarget != null} onOpenChange={(v) => !v && setDeleteTarget(null)}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>حذف مدير؟</AlertDialogTitle>
            <AlertDialogDescription className="text-pretty">
              سيتم إزالة <strong>{deleteTarget?.name}</strong> من جدول المدراء ولن يستطيع الدخول
              للوحة. حساب Supabase يبقى كما هو (يمكن إعادة إضافته لاحقاً).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:gap-2">
            <AlertDialogCancel type="button">إلغاء</AlertDialogCancel>
            <AlertDialogAction
              type="button"
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteM.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (deleteTarget) deleteM.mutate(deleteTarget.id);
              }}
            >
              {deleteM.isPending ? "جاري الحذف…" : "حذف"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
