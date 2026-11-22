import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import DashboardLayout from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Star, Loader2, Trophy, Users, MessageSquare } from "lucide-react";
import { useTranslation } from "react-i18next";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { api } from "@/lib/api";
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";

type CsatRating = {
  id: string;
  ticketId: string;
  rating: number;
  comment: string | null;
  submittedAt: string;
  tenantId: string | null;
  ratedByUserId: string | null;
  technicianId: string | null;
};

type TechnicianStat = {
  engineerId: string;
  avgRating: number;
  totalRatings: number;
};

type CsatStats = {
  averageRating: number;
  totalRatings: number;
  distribution: { rating: number; count: number }[];
};

const COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#0d9488"];

function StarRating({ rating }: { rating: number }) {
  return (
    <div className="flex">
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          size={14}
          className={cn(
            rating >= star ? "text-yellow-400 fill-yellow-400" : "text-muted-foreground/30"
          )}
        />
      ))}
    </div>
  );
}

export default function Ratings() {
  const { t } = useTranslation();
  const currentUser = useCurrentUser();
  const isSystemAdmin = currentUser?.isSystemAdmin;

  const { data: companies = [] } = useQuery({
    queryKey: ["/api/tenants"],
    queryFn: () => api.tenants.getAll(),
    enabled: isSystemAdmin,
  });

  const [selectedTenantId, setSelectedTenantId] = useState<string | undefined>(undefined);

  const tenantId = isSystemAdmin ? selectedTenantId : currentUser?.tenantId;

  const { data: ratings = [], isLoading: loadingRatings } = useQuery<CsatRating[]>({
    queryKey: ["/api/csat/all", tenantId],
    queryFn: async () => {
      const url = tenantId ? `/api/csat/all?tenantId=${tenantId}` : "/api/csat/all";
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch ratings");
      return res.json();
    },
  });

  const { data: stats, isLoading: loadingStats } = useQuery<CsatStats>({
    queryKey: ["/api/csat/stats", tenantId],
    queryFn: async () => {
      const url = tenantId ? `/api/csat/stats?tenantId=${tenantId}` : "/api/csat/stats";
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch stats");
      return res.json();
    },
  });

  const { data: technicianStats = [], isLoading: loadingTechStats } = useQuery<TechnicianStat[]>({
    queryKey: ["/api/csat/technician-stats", tenantId],
    queryFn: async () => {
      const url = tenantId ? `/api/csat/technician-stats?tenantId=${tenantId}` : "/api/csat/technician-stats";
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch technician stats");
      return res.json();
    },
  });

  const { data: users = [] } = useQuery({
    queryKey: ["/api/users"],
    queryFn: () => api.users.getAll(),
  });

  const getUserName = (userId: string | null) => {
    if (!userId) return "Unknown";
    const user = users.find((u: any) => u.id === userId);
    return user?.name || "Unknown";
  };

  const pieData = stats?.distribution?.map((d) => ({
    name: `${d.rating} Star${d.rating !== 1 ? "s" : ""}`,
    value: d.count,
  })) || [];

  const topTechnicians = [...technicianStats]
    .sort((a, b) => b.avgRating - a.avgRating)
    .slice(0, 5)
    .map((t) => ({
      ...t,
      name: getUserName(t.engineerId),
    }));

  return (
    <DashboardLayout>
      <div className="space-y-6" data-testid="ratings-page">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold" data-testid="text-ratings-title">
              {t("ratings.title", "Customer Satisfaction Ratings")}
            </h1>
            <p className="text-muted-foreground">
              {t("ratings.subtitle", "Track and analyze customer feedback for support tickets")}
            </p>
          </div>
          {isSystemAdmin && (
            <Select
              value={selectedTenantId || "__all__"}
              onValueChange={(v) => setSelectedTenantId(v === "__all__" ? undefined : v)}
            >
              <SelectTrigger className="w-[200px]" data-testid="select-company-filter">
                <SelectValue placeholder={t("ratings.allCompanies", "All Companies")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">{t("ratings.allCompanies", "All Companies")}</SelectItem>
                {companies.map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">{t("ratings.averageRating", "Average Rating")}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-3xl font-bold">{stats?.averageRating?.toFixed(1) || "0.0"}</span>
                    <StarRating rating={Math.round(stats?.averageRating || 0)} />
                  </div>
                </div>
                <Star className="h-10 w-10 text-yellow-400" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">{t("ratings.totalRatings", "Total Ratings")}</p>
                  <span className="text-3xl font-bold">{stats?.totalRatings || 0}</span>
                </div>
                <MessageSquare className="h-10 w-10 text-blue-500" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-muted-foreground">{t("ratings.topPerformers", "Top Performers")}</p>
                  <span className="text-3xl font-bold">{technicianStats.length}</span>
                </div>
                <Trophy className="h-10 w-10 text-amber-500" />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle>{t("ratings.ratingDistribution", "Rating Distribution")}</CardTitle>
              <CardDescription>{t("ratings.distributionDesc", "Breakdown of all customer ratings")}</CardDescription>
            </CardHeader>
            <CardContent>
              {loadingStats ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              ) : pieData.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <MessageSquare className="h-12 w-12 mx-auto mb-3 opacity-30" />
                  <p>{t("ratings.noRatingsYet", "No ratings yet")}</p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="40%"
                      innerRadius={50}
                      outerRadius={75}
                      paddingAngle={5}
                      dataKey="value"
                    >
                      {pieData.map((_, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend 
                      layout="horizontal" 
                      verticalAlign="bottom" 
                      align="center"
                      wrapperStyle={{ paddingTop: 15 }}
                      formatter={(value, entry: any) => {
                        const item = pieData.find(d => d.name === value);
                        return `${value}: ${item?.value || 0}`;
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-amber-500" />
                {t("ratings.topTechnicians", "Top IT Representatives")}
              </CardTitle>
              <CardDescription>{t("ratings.technicianPerfDesc", "Highest rated support technicians")}</CardDescription>
            </CardHeader>
            <CardContent>
              {loadingTechStats ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
                </div>
              ) : topTechnicians.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Users className="h-12 w-12 mx-auto mb-3 opacity-30" />
                  <p>{t("ratings.noTechnicianRatings", "No technician ratings yet")}</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {topTechnicians.map((tech, index) => (
                    <div key={tech.engineerId} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                      <div className="flex items-center gap-3">
                        <div className={cn(
                          "w-8 h-8 rounded-full flex items-center justify-center text-white font-bold",
                          index === 0 ? "bg-amber-500" : index === 1 ? "bg-gray-400" : index === 2 ? "bg-amber-700" : "bg-slate-500"
                        )}>
                          {index + 1}
                        </div>
                        <div>
                          <p className="font-medium">{tech.name}</p>
                          <p className="text-xs text-muted-foreground">{tech.totalRatings} {t("ratings.ratings", "ratings")}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-lg">{tech.avgRating.toFixed(1)}</span>
                        <StarRating rating={Math.round(tech.avgRating)} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t("ratings.allRatings", "All Ratings")}</CardTitle>
            <CardDescription>{t("ratings.allRatingsDesc", "Complete list of customer feedback")}</CardDescription>
          </CardHeader>
          <CardContent>
            {loadingRatings ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : ratings.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <MessageSquare className="h-12 w-12 mx-auto mb-3 opacity-30" />
                <p>{t("ratings.noRatingsYet", "No ratings yet")}</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("ratings.ticketId", "Ticket ID")}</TableHead>
                      <TableHead>{t("ratings.rating", "Rating")}</TableHead>
                      <TableHead>{t("ratings.ratedBy", "Rated By")}</TableHead>
                      <TableHead>{t("ratings.technician", "IT Representative")}</TableHead>
                      <TableHead>{t("ratings.comment", "Comment")}</TableHead>
                      <TableHead>{t("ratings.date", "Date")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ratings.map((rating) => (
                      <TableRow key={rating.id} data-testid={`rating-row-${rating.id}`}>
                        <TableCell className="font-mono text-sm">
                          {rating.ticketId.slice(0, 8)}...
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Badge variant={rating.rating >= 4 ? "default" : rating.rating >= 3 ? "secondary" : "destructive"}>
                              {rating.rating}/5
                            </Badge>
                            <StarRating rating={rating.rating} />
                          </div>
                        </TableCell>
                        <TableCell>{getUserName(rating.ratedByUserId)}</TableCell>
                        <TableCell>{getUserName(rating.technicianId)}</TableCell>
                        <TableCell className="max-w-[300px] truncate">
                          {rating.comment || "-"}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          {formatDistanceToNow(new Date(rating.submittedAt))} ago
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </DashboardLayout>
  );
}
