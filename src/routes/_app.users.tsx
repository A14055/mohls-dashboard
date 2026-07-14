import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { MoreHorizontal, ShieldOff, ShieldCheck, Eye, Trash2 } from "lucide-react";
import { api } from "@/core/api";
import { canManageUsers } from "@/core/auth/permissions";
import { useAdminAuth } from "@/core/context/AdminAuthContext";
import { setEndUserBlocked } from "@/core/services/users.service";
import type { AppUser } from "@/core/types";
import { DataTable, type Column } from "@/shared/components/DataTable";
import { SearchInput } from "@/shared/components/SearchInput";
import { StatusPill } from "@/shared/components/StatusPill";
import { Button } from "@/components/ui/button";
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDate } from "@/core/utils";
import { getSupabase } from "@/lib/supabase";
import {
  deleteDashboardAnonymousUserFn,
  deleteDashboardAnonymousUsersFn,
} from "@/rpc/dashboard-admin-metrics.server";
import { toast } from "sonner";

/** عند false: إخفاء شارة «زائر» في الداشبورد (مستخدمي الهاتف يظهرون بالاسم فقط). التحديد الجماعي والحذف يبقيان متاحين لمن يملك صلاحية الإشراف. */
const SHOW_ANONYMOUS_GUEST_ADMIN_UI = false;

function isBulkDeletableUser(u: AppUser): boolean {
  return u.profileRole !== "office_owner";
}

export const Route = createFileRoute("/_app/users")({ component: UsersPage });

function UsersPage() {
  const qc = useQueryClient();
  const { profileId, role, session } = useAdminAuth();
  const canModerateUsers = role != null && canManageUsers(role);
  const runDeleteAnonymousUser = useServerFn(deleteDashboardAnonymousUserFn);
  const runDeleteAnonymousUsers = useServerFn(deleteDashboardAnonymousUsersFn);

  const { data, isLoading } = useQuery({ queryKey: ["users"], queryFn: api.users });

  const [deleteTarget, setDeleteTarget] = useState<AppUser | null>(null);
  const [selectedUserIds, setSelectedUserIds] = useState<Set<string>>(() => new Set());
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  const invalidateUserQueries = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["users"] }),
      qc.invalidateQueries({ queryKey: ["activity"] }),
      qc.invalidateQueries({ queryKey: ["kpi"] }),
    ]);

  useEffect(() => {
    if (!data) return;
    const valid = new Set(data.filter(isBulkDeletableUser).map((u) => u.id));
    setSelectedUserIds((prev) => {
      const next = new Set([...prev].filter((id) => valid.has(id)));
      if (next.size === prev.size && [...prev].every((id) => next.has(id))) return prev;
      return next;
    });
  }, [data]);

  const onToggleUserSelection = (key: string, selected: boolean) => {
    setSelectedUserIds((prev) => {
      const next = new Set(prev);
      if (selected) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const deleteAnonM = useMutation({
    mutationFn: async (targetProfileId: string) => {
      const token = session?.access_token;
      if (!token) throw new Error("لا يوجد جلسة — سجّل الدخول من جديد.");
      return runDeleteAnonymousUser({
        data: { callerAccessToken: token, targetProfileId },
      });
    },
    onSuccess: async (_data, targetProfileId) => {
      toast.success("تم حذف المستخدم من المصادقة وقاعدة البيانات.");
      setDeleteTarget(null);
      setSelectedUserIds((prev) => {
        const next = new Set(prev);
        next.delete(targetProfileId);
        return next;
      });
      await invalidateUserQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deleteManyAnonM = useMutation({
    mutationFn: async (targetProfileIds: string[]) => {
      const token = session?.access_token;
      if (!token) throw new Error("لا يوجد جلسة — سجّل الدخول من جديد.");
      return runDeleteAnonymousUsers({
        data: { callerAccessToken: token, targetProfileIds },
      });
    },
    onSuccess: async (_res, ids) => {
      toast.success(`تم حذف ${ids.length} مستخدم من المصادقة وقاعدة البيانات.`);
      setBulkDeleteOpen(false);
      setSelectedUserIds(new Set());
      await invalidateUserQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const blockM = useMutation({
    mutationFn: async (p: { id: string; blocked: boolean; hint: string }) => {
      if (!profileId) return;
      await setEndUserBlocked(getSupabase(), p.id, p.blocked, profileId, p.hint);
    },
    onSuccess: async (_d, vars) => {
      toast.success(vars.blocked ? "تم الحظر" : "تم إلغاء الحظر");
      await invalidateUserQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<string>("all");
  const [detailUser, setDetailUser] = useState<AppUser | null>(null);

  const filtered = useMemo(() => {
    if (!data) return data;
    const qq = q.trim().toLowerCase();
    return data.filter(
      (u) =>
        (status === "all" || u.status === status) &&
        (qq === "" ||
          u.name.toLowerCase().includes(qq) ||
          u.phone.includes(q.trim()) ||
          u.city.includes(q.trim()) ||
          (typeof u.email === "string" && u.email.toLowerCase().includes(qq))),
    );
  }, [data, q, status]);

  const columns: Column<AppUser>[] = [
    {
      key: "name",
      header: "المستخدم",
      sortable: true,
      accessor: (u) => u.name,
      render: (u) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-brand text-xs font-bold text-primary-foreground">
            {u.name
              .split(" ")
              .map((s) => s[0])
              .slice(0, 2)
              .join("")}
          </div>
          <div>
            <div className="text-sm font-semibold text-foreground flex items-center gap-2 flex-wrap">
              <span>{u.name}</span>
              {SHOW_ANONYMOUS_GUEST_ADMIN_UI && u.isAnonymous ? (
                <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  زائر
                </span>
              ) : null}
            </div>
            <div className="text-xs text-muted-foreground num">{u.phone}</div>
          </div>
        </div>
      ),
    },
    { key: "city", header: "المدينة", render: (u) => <span className="text-sm">{u.city}</span> },
    {
      key: "visits",
      header: "الزيارات",
      sortable: true,
      accessor: (u) => u.visits,
      align: "center",
      render: (u) => <span className="num font-medium">{u.visits}</span>,
    },
    {
      key: "createdAt",
      header: "تاريخ التسجيل",
      sortable: true,
      accessor: (u) => u.createdAt,
      render: (u) => (
        <span className="text-sm text-muted-foreground">{formatDate(u.createdAt)}</span>
      ),
    },
    { key: "status", header: "الحالة", render: (u) => <StatusPill status={u.status} /> },
    {
      key: "actions",
      header: "",
      align: "end",
      width: "60px",
      render: (u) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              type="button"
              disabled={!canModerateUsers}
            >
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setDetailUser(u)}>
              <Eye className="me-2 h-4 w-4" /> عرض التفاصيل
            </DropdownMenuItem>
            {canModerateUsers && u.profileRole !== "office_owner" ? (
              <DropdownMenuItem
                className="text-destructive"
                onClick={() => setDeleteTarget(u)}
              >
                <Trash2 className="me-2 h-4 w-4" /> حذف المستخدم
              </DropdownMenuItem>
            ) : null}
            {u.status === "active" ? (
              <DropdownMenuItem
                className="text-destructive"
                onClick={() => blockM.mutate({ id: u.id, blocked: true, hint: u.name })}
              >
                <ShieldOff className="me-2 h-4 w-4" /> حظر
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                onClick={() => blockM.mutate({ id: u.id, blocked: false, hint: u.name })}
              >
                <ShieldCheck className="me-2 h-4 w-4" /> إلغاء الحظر
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-base font-bold text-foreground">قائمة المستخدمين</h2>
        <p className="text-xs text-muted-foreground">
          إدارة الحسابات وحالاتها — التسجيل من التطبيق فقط
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <SearchInput
          value={q}
          onChange={setQ}
          placeholder="ابحث بالاسم أو البريد أو الجوال…"
          className="w-full max-w-sm"
        />
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="w-44 bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">كل الحالات</SelectItem>
            <SelectItem value="active">نشط</SelectItem>
            <SelectItem value="blocked">محظور</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {canModerateUsers && selectedUserIds.size > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted/30 px-4 py-3">
          <span className="text-sm text-muted-foreground">
            محدّد: <span className="num font-medium text-foreground">{selectedUserIds.size}</span> مستخدم
          </span>
          <Button type="button" variant="outline" size="sm" onClick={() => setSelectedUserIds(new Set())}>
            إلغاء التحديد
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={selectedUserIds.size > 100}
            onClick={() => setBulkDeleteOpen(true)}
          >
            <Trash2 className="me-2 h-4 w-4" /> حذف المحدد
          </Button>
          {selectedUserIds.size > 100 ? (
            <span className="text-xs text-amber-600 dark:text-amber-500">حد أقصى 100 حساب لكل عملية.</span>
          ) : null}
        </div>
      ) : null}

      <DataTable<AppUser>
        data={filtered}
        loading={isLoading}
        columns={columns}
        rowKey={(u) => u.id}
        emptyTitle="لا يوجد مستخدمون مطابقون"
        emptyDescription="عدّل الفلاتر أو امسح البحث."
        bulkSelection={
          canModerateUsers
            ? {
                selectedKeys: selectedUserIds,
                isRowSelectable: isBulkDeletableUser,
                onToggleKey: onToggleUserSelection,
              }
            : undefined
        }
      />

      <Dialog open={detailUser !== null} onOpenChange={(o) => !o && setDetailUser(null)}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>تفاصيل المستخدم</DialogTitle>
          </DialogHeader>
          {detailUser !== null ? (
            <div className="grid gap-2 py-2 text-sm">
              <div>
                <span className="text-muted-foreground">الاسم: </span>
                <span>{detailUser.name}</span>
              </div>
              {detailUser.email !== undefined ? (
                <div className="num" dir="ltr">
                  <span className="text-muted-foreground">البريد: </span>
                  {detailUser.email || "—"}
                </div>
              ) : null}
              <div className="num" dir="ltr">
                <span className="text-muted-foreground">الجوال: </span>
                {detailUser.phone}
              </div>
              <div className="font-mono text-xs" dir="ltr">
                <span className="text-muted-foreground">المعرّف: </span>
                {detailUser.id}
              </div>
              <div>
                <span className="text-muted-foreground">تفاعلات (من leads): </span>
                <span className="num">{detailUser.visits}</span>
              </div>
              {SHOW_ANONYMOUS_GUEST_ADMIN_UI && detailUser.isAnonymous ? (
                <p className="text-xs text-amber-600 dark:text-amber-500">
                  حساب زائر (مصادقة مجهولة) — يمكن حذفه من القائمة دون التأثير على المستخدمين
                  المسجّلين.
                </p>
              ) : null}
            </div>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDetailUser(null)}>
              إغلاق
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={bulkDeleteOpen} onOpenChange={(o) => !o && setBulkDeleteOpen(false)}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>حذف المستخدمين المحددين؟</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground text-pretty py-2">
            سيتم حذف{" "}
            <span className="num font-semibold text-foreground">{selectedUserIds.size}</span> مستخدم من{" "}
            <span className="num">Supabase Auth</span> وملفاتهم في{" "}
            <span className="font-mono text-xs">profiles</span> والبيانات المرتبطة (حسب CASCADE). لا يمكن
            التراجع.
          </p>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setBulkDeleteOpen(false)}>
              إلغاء
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={selectedUserIds.size === 0 || selectedUserIds.size > 100 || deleteManyAnonM.isPending}
              onClick={() => {
                const ids = [...selectedUserIds];
                deleteManyAnonM.mutate(ids);
              }}
            >
              {deleteManyAnonM.isPending ? "جاري الحذف…" : "حذف نهائي للمجموعة"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteTarget !== null} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent dir="rtl" className="max-w-md">
          <DialogHeader>
            <DialogTitle>حذف المستخدم؟</DialogTitle>
          </DialogHeader>
          {deleteTarget !== null ? (
            <p className="text-sm text-muted-foreground text-pretty py-2">
              سيتم حذف المستخدم <span className="font-semibold text-foreground">{deleteTarget.name}</span> من{" "}
              <span className="num">Supabase Auth</span> وصفه في{" "}
              <span className="font-mono text-xs">profiles</span> وجميع البيانات المرتبطة (حسب CASCADE).
              لا يمكن التراجع.
            </p>
          ) : null}
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              إلغاء
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteTarget === null || deleteAnonM.isPending}
              onClick={() => {
                if (deleteTarget !== null) deleteAnonM.mutate(deleteTarget.id);
              }}
            >
              {deleteAnonM.isPending ? "جاري الحذف…" : "حذف نهائي"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
