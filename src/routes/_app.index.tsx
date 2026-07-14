import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  Users as UsersIcon,
  Building2,
  MessageSquare,
  Sparkles,
  ShieldCheck,
  Phone,
  Trophy,
  ImageIcon,
  Layers,
  CalendarDays,
  type LucideIcon,
} from "lucide-react";
import {
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  BarChart,
  Bar,
  Area,
  AreaChart,
} from "recharts";
import { api } from "@/core/api";
import { KpiCard } from "@/shared/components/KpiCard";
import { SectionCard } from "@/shared/components/SectionCard";
import { StatusPill } from "@/shared/components/StatusPill";
import { formatRelative } from "@/core/utils";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_app/")({
  component: Dashboard,
});

function Dashboard() {
  const kpi = useQuery({ queryKey: ["kpi"], queryFn: api.kpi });
  const trend = useQuery({ queryKey: ["trend"], queryFn: api.trend });
  const top = useQuery({ queryKey: ["top"], queryFn: api.topOffices });
  const activity = useQuery({ queryKey: ["activity"], queryFn: api.activity });
  const pending = useQuery({ queryKey: ["pending"], queryFn: api.pendingOffices });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          variant="brand"
          label="إجمالي الـ Leads"
          value={kpi.data?.totalLeads ?? 0}
          icon={Sparkles}
          loading={kpi.isLoading}
          hint="تحديث لحظي"
        />
        <KpiCard
          label="Leads واتساب"
          value={kpi.data?.whatsappLeads ?? 0}
          icon={MessageSquare}
          loading={kpi.isLoading}
          hint="نقرات زر واتساب"
        />
        <KpiCard
          label="Leads اتصال"
          value={kpi.data?.phoneLeads ?? 0}
          icon={Phone}
          loading={kpi.isLoading}
          hint="نقرات زر الهاتف"
        />
        <KpiCard
          label="المستخدمون"
          value={kpi.data?.totalUsers ?? 0}
          icon={UsersIcon}
          loading={kpi.isLoading}
          hint="بدون الزوار وحسابات المشرفين"
        />
        <KpiCard
          label="المكاتب المعتمدة"
          value={kpi.data?.totalOffices ?? 0}
          icon={Building2}
          loading={kpi.isLoading}
          hint="كل السجلات — جميع حالات المراجعة"
        />
        <KpiCard
          label="بانتظار المراجعة"
          value={kpi.data?.pendingApprovals ?? 0}
          icon={ShieldCheck}
          loading={kpi.isLoading}
        />
      </div>

      <SectionCard
        title="لوحة التشغيل — المكاتب والمحتوى"
        description="أرقام من قاعدة البيانات مباشرة (تتطابق مع سياسات ظهور التطبيق)."
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <MiniStat
            label="معتمد + منشور (موبايل)"
            value={kpi.data?.officesLiveOnMobile ?? 0}
            loading={kpi.isLoading}
          />
          <MiniStat
            label="بنرات نشطة"
            value={kpi.data?.activeBanners ?? 0}
            loading={kpi.isLoading}
          />
          <MiniStat label="مسودة" value={kpi.data?.officesDraft ?? 0} loading={kpi.isLoading} />
          <MiniStat label="مُرسل" value={kpi.data?.officesSubmitted ?? 0} loading={kpi.isLoading} />
          <MiniStat
            label="قيد المراجعة"
            value={kpi.data?.officesPendingReview ?? 0}
            loading={kpi.isLoading}
          />
          <MiniStat label="معتمد" value={kpi.data?.officesApproved ?? 0} loading={kpi.isLoading} />
          <MiniStat label="مرفوض" value={kpi.data?.officesRejected ?? 0} loading={kpi.isLoading} />
          <MiniStat label="موقوف" value={kpi.data?.officesSuspended ?? 0} loading={kpi.isLoading} />
          <MiniStat
            label="منشور (العلم)"
            value={kpi.data?.officesPublishedFlag ?? 0}
            loading={kpi.isLoading}
          />
          <MiniStat
            label="غير منشور"
            value={kpi.data?.officesUnpublishedFlag ?? 0}
            loading={kpi.isLoading}
          />
          <MiniStat
            label="Leads أسبوع"
            value={kpi.data?.leadsThisWeek ?? 0}
            loading={kpi.isLoading}
          />
          <MiniStat
            label="Leads شهر"
            value={kpi.data?.leadsThisMonth ?? 0}
            loading={kpi.isLoading}
          />
        </div>
      </SectionCard>

      <SectionCard
        title="ضوابط ظهور التطبيق"
        description="الموبايل يعرض مكاتب `approved` و`visibility_published=true`؛ البنرات النشطة فقط؛ فلاتر التصفية من الكتالوج."
      >
        <div className="flex flex-wrap gap-2">
          <ButtonLink to="/offices" icon={Building2} label="إدارة المكاتب" />
          <ButtonLink to="/approvals" icon={ShieldCheck} label="اعتماد" />
          <ButtonLink to="/banners" icon={ImageIcon} label="البنرات" />
          <ButtonLink to="/catalog" icon={Layers} label="الكتالوج" />
          <ButtonLink to="/leads" icon={MessageSquare} label="كل الـ Leads" />
          <ButtonLink to="/users" icon={UsersIcon} label="المستخدمون" />
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <SectionCard
          title="الـ Leads خلال أسبوعين"
          description="المقارنة بين الـ Leads والزيارات اليومية"
          className="lg:col-span-2"
        >
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend.data ?? []} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-chart-2)" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="var(--color-chart-2)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="g2" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--color-chart-1)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--color-chart-1)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--color-border)"
                  vertical={false}
                />
                <XAxis
                  dataKey="day"
                  stroke="var(--color-muted-foreground)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  reversed
                />
                <YAxis
                  stroke="var(--color-muted-foreground)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  orientation="right"
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--color-popover)",
                    border: "1px solid var(--color-border)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                  labelStyle={{ color: "var(--color-foreground)", fontWeight: 600 }}
                />
                <Area
                  type="monotone"
                  dataKey="visits"
                  stroke="var(--color-chart-1)"
                  fill="url(#g2)"
                  strokeWidth={2}
                />
                <Area
                  type="monotone"
                  dataKey="leads"
                  stroke="var(--color-chart-2)"
                  fill="url(#g1)"
                  strokeWidth={2.5}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="أفضل المكاتب" description="حسب عدد الـ Leads">
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={top.data ?? []} layout="vertical" margin={{ left: 8, right: 8 }}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="var(--color-border)"
                  horizontal={false}
                />
                <XAxis
                  type="number"
                  stroke="var(--color-muted-foreground)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  stroke="var(--color-muted-foreground)"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  width={120}
                  orientation="right"
                />
                <Tooltip
                  contentStyle={{
                    background: "var(--color-popover)",
                    border: "1px solid var(--color-border)",
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="leads" fill="var(--color-chart-2)" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <SectionCard
          title="آخر النشاطات"
          description="عمليات الإدارة الأخيرة"
          className="lg:col-span-2"
          padded={false}
        >
          <ul className="divide-y divide-border">
            {(activity.data ?? []).slice(0, 6).map((a) => (
              <li key={a.id} className="flex items-start gap-3 px-6 py-4">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Sparkles className="h-4 w-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-foreground">
                    <span className="font-semibold">{a.admin}</span>{" "}
                    <span className="text-muted-foreground">قام بـ</span>{" "}
                    <span className="font-medium">{a.action}</span>{" "}
                    <span className="text-muted-foreground">على</span>{" "}
                    <span className="font-medium">{a.entityName}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{formatRelative(a.time)}</p>
                </div>
              </li>
            ))}
          </ul>
        </SectionCard>

        <SectionCard
          title="بانتظار الاعتماد"
          description={`${pending.data?.length ?? 0} مكتب بحاجة للمراجعة`}
          padded={false}
        >
          <ul className="divide-y divide-border">
            {(pending.data ?? []).slice(0, 5).map((o) => (
              <li key={o.id} className="flex items-center gap-3 px-6 py-4">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-brand text-primary-foreground font-bold">
                  {o.name.slice(0, 1)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{o.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {o.city} · {o.serviceType}
                  </p>
                </div>
                <StatusPill status={o.status} />
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          label="Leads اليوم"
          value={kpi.data?.todayLeads ?? 0}
          icon={MessageSquare}
          loading={kpi.isLoading}
          hint="آخر 24 ساعة"
        />
        <KpiCard
          label="Leads هذا الأسبوع"
          value={kpi.data?.leadsThisWeek ?? 0}
          icon={CalendarDays}
          loading={kpi.isLoading}
          hint="منذ 7 أيام"
        />
        <div className="rounded-2xl border border-border bg-card p-5 shadow-elev">
          <p className="text-xs font-medium text-muted-foreground">أفضل مكتب هذا الشهر</p>
          <div className="mt-3 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-brand text-primary-foreground">
              <Trophy className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold text-foreground">
                {kpi.data?.topOffice.name ?? "—"}
              </p>
              <p className="text-xs text-muted-foreground num">
                {kpi.data?.topOffice.leads ?? 0} lead
              </p>
            </div>
          </div>
        </div>
        <KpiCard
          label="Leads هذا الشهر"
          value={kpi.data?.leadsThisMonth ?? 0}
          icon={CalendarDays}
          loading={kpi.isLoading}
          hint="منذ أول يوم في الشهر"
        />
      </div>
    </div>
  );
}

function MiniStat(props: { label: string; value: number; loading?: boolean }) {
  return (
    <div className="rounded-xl border border-border bg-card/80 p-3 shadow-sm">
      <p className="text-[10px] font-medium text-muted-foreground leading-tight">{props.label}</p>
      <p className="mt-1 text-lg font-bold text-foreground num">
        {props.loading ? "—" : props.value}
      </p>
    </div>
  );
}

function ButtonLink(props: { to: string; label: string; icon: LucideIcon }) {
  const Icon = props.icon;
  return (
    <Button variant="outline" size="sm" asChild className="gap-2">
      <Link to={props.to}>
        <Icon className="h-4 w-4" />
        {props.label}
      </Link>
    </Button>
  );
}
