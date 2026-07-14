import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  Download,
  MessageSquare,
  Calendar,
  TrendingUp,
  PieChart as PieChartIcon,
} from "lucide-react";
import { api } from "@/core/api";
import type { Lead } from "@/core/types";
import { DataTable, type Column } from "@/shared/components/DataTable";
import { SearchInput } from "@/shared/components/SearchInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { KpiCard } from "@/shared/components/KpiCard";
import { SectionCard } from "@/shared/components/SectionCard";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { formatRelative, exportToCSV } from "@/core/utils";
import { LeadUserCell } from "@/features/leads/lead-user-cell";
import { toast } from "sonner";

function isoDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

const PIE_COLORS = [
  "var(--color-chart-1)",
  "var(--color-chart-2)",
  "var(--color-chart-3)",
  "var(--color-chart-4)",
];

export const Route = createFileRoute("/_app/leads")({ component: LeadsPage });

function LeadsPage() {
  const { data, isLoading } = useQuery({ queryKey: ["leads"], queryFn: api.leads });
  const trend = useQuery({ queryKey: ["trend"], queryFn: api.trend });
  const officesQ = useQuery({ queryKey: ["offices"], queryFn: api.offices });
  const [q, setQ] = useState("");
  const [contactType, setContactType] = useState("all");
  const [city, setCity] = useState("all");
  const [dateFrom, setDateFrom] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return isoDateLocal(d);
  });
  const [dateTo, setDateTo] = useState(() => isoDateLocal(new Date()));
  const [officeFilter, setOfficeFilter] = useState("all");

  const cities = useMemo(() => Array.from(new Set((data ?? []).map((l) => l.city))), [data]);

  const officeOptions = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of data ?? []) {
      if (l.officeId) m.set(l.officeId, l.officeName);
    }
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], "ar"));
  }, [data]);

  const filtered = useMemo(() => {
    if (!data) return data;
    const qq = q.trim().toLowerCase();
    return data.filter(
      (l) =>
        (contactType === "all" ||
          (contactType === "whatsapp" && l.contactTypeRaw === "whatsapp") ||
          (contactType === "phone" && l.contactTypeRaw === "phone")) &&
        (city === "all" || l.city === city) &&
        (qq === "" ||
          l.userSearchText.includes(qq) ||
          l.officeName.toLowerCase().includes(qq) ||
          l.city.toLowerCase().includes(qq)),
    );
  }, [data, q, contactType, city]);

  const scoped = useMemo(() => {
    const rows = filtered ?? [];
    const t0 = new Date(`${dateFrom}T00:00:00`).getTime();
    const t1 = new Date(`${dateTo}T23:59:59.999`).getTime();
    return rows.filter((l) => {
      const t = new Date(l.createdAt).getTime();
      if (t < t0 || t > t1) return false;
      if (officeFilter !== "all" && l.officeId !== officeFilter) return false;
      return true;
    });
  }, [filtered, dateFrom, dateTo, officeFilter]);

  const contactPie = useMemo(() => {
    const bucket = new Map<string, number>();
    for (const l of scoped) {
      const k = l.serviceType.trim() || "—";
      bucket.set(k, (bucket.get(k) ?? 0) + 1);
    }
    return [...bucket.entries()].map(([name, value]) => ({ name, value }));
  }, [scoped]);

  const leadsByDay = useMemo(() => {
    const m = new Map<string, number>();
    for (const l of scoped) {
      const day = l.createdAt.slice(0, 10);
      m.set(day, (m.get(day) ?? 0) + 1);
    }
    return [...m.entries()]
      .map(([day, count]) => ({ day, count }))
      .sort((a, b) => a.day.localeCompare(b.day));
  }, [scoped]);

  const zeroLeadOffices = useMemo(() => {
    const rows = officesQ.data ?? [];
    return rows.filter((o) => o.leadsCount === 0).slice(0, 12);
  }, [officesQ.data]);

  const today = (data ?? []).filter(
    (l) => Date.now() - new Date(l.createdAt).getTime() < 86400000,
  ).length;
  const week = (data ?? []).filter(
    (l) => Date.now() - new Date(l.createdAt).getTime() < 7 * 86400000,
  ).length;

  const columns: Column<Lead>[] = [
    {
      key: "user",
      header: "المستخدم",
      width: "min(32%, 22rem)",
      render: (l) => <LeadUserCell lead={l} />,
    },
    {
      key: "office",
      header: "المكتب",
      render: (l) => <span className="font-medium text-foreground">{l.officeName}</span>,
    },
    {
      key: "city",
      header: "المدينة",
      render: (l) => <span className="text-muted-foreground">{l.city}</span>,
    },
    {
      key: "service",
      header: "نوع التواصل",
      render: (l) => (
        <span className="inline-flex rounded-full border border-border/80 bg-muted/40 px-2.5 py-0.5 text-xs font-medium text-foreground">
          {l.serviceType}
        </span>
      ),
    },
    {
      key: "time",
      header: "الوقت",
      sortable: true,
      accessor: (l) => l.createdAt,
      render: (l) => (
        <span className="whitespace-nowrap text-xs text-muted-foreground num">
          {formatRelative(l.createdAt)}
        </span>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          variant="brand"
          label="Leads اليوم"
          value={today}
          icon={MessageSquare}
          hint="آخر 24 ساعة (تقريبي)"
        />
        <KpiCard
          label="هذا الأسبوع"
          value={week}
          icon={Calendar}
          hint="آخر 7 أيام (تقريبي)"
          loading={isLoading}
        />
        <KpiCard label="الإجمالي" value={data?.length ?? 0} icon={TrendingUp} loading={isLoading} />
      </div>

      <SectionCard
        title="تحليلات من السجل"
        description="يُطبَّق على نتيجة البحث ونوع التواصل والمدينة، مع نطاق التاريخ والمكتب."
      >
        <div className="mb-4 flex flex-col flex-wrap gap-3 sm:flex-row sm:items-end">
          <div>
            <p className="mb-1 text-xs text-muted-foreground">من تاريخ</p>
            <Input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-40 bg-card"
            />
          </div>
          <div>
            <p className="mb-1 text-xs text-muted-foreground">إلى تاريخ</p>
            <Input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-40 bg-card"
            />
          </div>
          <div className="min-w-[200px] flex-1">
            <p className="mb-1 text-xs text-muted-foreground">المكتب</p>
            <Select value={officeFilter} onValueChange={setOfficeFilter}>
              <SelectTrigger className="bg-card">
                <SelectValue placeholder="كل المكاتب" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل المكاتب</SelectItem>
                {officeOptions.map(([id, name]) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <p className="text-sm text-muted-foreground sm:pb-2">
            المعروض للتحليل:{" "}
            <span className="num font-semibold text-foreground">{scoped.length}</span> lead
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-border bg-card/40 p-4 lg:col-span-2">
            <h3 className="mb-2 text-sm font-semibold text-foreground">بالتاريخ (حسب الفلاتر)</h3>
            <div className="h-[220px]">
              {leadsByDay.length === 0 ? (
                <p className="text-sm text-muted-foreground">لا بيانات في النطاق.</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={leadsByDay}>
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
                    />
                    <YAxis
                      stroke="var(--color-muted-foreground)"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      orientation="right"
                      allowDecimals={false}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "var(--color-popover)",
                        border: "1px solid var(--color-border)",
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Line
                      type="monotone"
                      dataKey="count"
                      name="Leads"
                      stroke="var(--color-chart-1)"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card/40 p-4">
            <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
              <PieChartIcon className="h-4 w-4" /> نوع التواصل
            </h3>
            <div className="h-[220px]">
              {contactPie.length === 0 ? (
                <p className="text-sm text-muted-foreground">لا بيانات.</p>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={contactPie}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={72}
                    >
                      {contactPie.map((_, i) => (
                        <Cell key={`c-${i}`} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>

      </SectionCard>

      <SectionCard
        title="مكاتب بدون Leads"
        description="من قائمة المكاتب (leadsCount = 0) — يفيد المتابعة التشغيلية"
      >
        {officesQ.isLoading ? (
          <p className="text-sm text-muted-foreground">جاري التحميل…</p>
        ) : zeroLeadOffices.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            لا توجد مكاتب بصفر leads في الدفعة المعروضة.
          </p>
        ) : (
          <ul className="space-y-2 text-sm">
            {zeroLeadOffices.map((o) => (
              <li
                key={o.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2 last:border-0"
              >
                <span className="font-medium text-foreground">{o.name}</span>
                <Link
                  to="/offices/$officeId"
                  params={{ officeId: o.id }}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  فتح المكتب
                </Link>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <SectionCard title="مسار الـ Leads" description="آخر 14 يوم">
        <div className="h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trend.data ?? []}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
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
              />
              <Line
                type="monotone"
                dataKey="leads"
                stroke="var(--color-chart-2)"
                strokeWidth={2.5}
                dot={{ r: 3 }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </SectionCard>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <SearchInput
            value={q}
            onChange={setQ}
            placeholder="ابحث في الـ Leads…"
            className="w-full max-w-sm"
          />
          <Select value={contactType} onValueChange={setContactType}>
            <SelectTrigger className="w-40 bg-card">
              <SelectValue placeholder="نوع التواصل" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل أنواع التواصل</SelectItem>
              <SelectItem value="whatsapp">واتساب</SelectItem>
              <SelectItem value="phone">اتصال</SelectItem>
            </SelectContent>
          </Select>
          <Select value={city} onValueChange={setCity}>
            <SelectTrigger className="w-40 bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">كل المدن</SelectItem>
              {cities.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex-1" />
          <Button
            variant="outline"
            onClick={() => {
              const flat = (scoped ?? []).map((l) => ({
                المعرف: l.id,
                المستخدم: l.userDisplay.isGuest ? "زائر" : l.userDisplay.primary,
                جوال_أو_بريد: l.userDisplay.secondary ?? "",
                معرف_المستخدم: l.userId ?? "",
                معرف_المكتب: l.officeId,
                المكتب: l.officeName,
                المدينة: l.city,
                نوع_التواصل: l.serviceType,
                المصدر: "تطبيق",
                التاريخ: l.createdAt,
              }));
              const ok = exportToCSV(flat, `leads-${dateFrom}-${dateTo}`);
              if (!ok) toast.error("لا توجد بيانات للتصدير ضمن الفلاتر الحالية.");
              else toast.success("تم تنزيل الملف (يفتح في Excel).");
            }}
          >
            <Download className="me-2 h-4 w-4" /> تصدير Excel
          </Button>
        </div>

        <DataTable<Lead>
          data={scoped}
          loading={isLoading}
          columns={columns}
          rowKey={(l) => l.id}
          pageSize={12}
          density="comfortable"
          emptyTitle="لا توجد Leads"
        />
      </div>
    </div>
  );
}
