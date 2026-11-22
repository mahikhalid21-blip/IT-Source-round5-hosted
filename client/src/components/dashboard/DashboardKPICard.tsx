import { Card, CardContent } from "@/components/ui/card";
import { TrendingUp, TrendingDown } from "lucide-react";
import { LucideIcon } from "lucide-react";

interface DashboardKPICardProps {
  title: string;
  value: number | string;
  icon: LucideIcon;
  iconBgColor: string;
  iconColor: string;
  trend?: {
    value: number;
    label: string;
    isPositive?: boolean;
  };
  "data-testid"?: string;
}

export function DashboardKPICard({
  title,
  value,
  icon: Icon,
  iconBgColor,
  iconColor,
  trend,
  "data-testid": testId,
}: DashboardKPICardProps) {
  return (
    <Card className="card-odoo h-full" data-testid={testId}>
      <CardContent className="p-5 flex flex-col justify-center min-h-[120px]">
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">{title}</p>
            <p className="text-2xl font-bold text-foreground">{value}</p>
            {trend && (
              <div className="flex items-center gap-1 mt-2">
                {trend.isPositive !== undefined && (
                  trend.isPositive ? (
                    <TrendingUp className="h-3 w-3 text-emerald-500" />
                  ) : (
                    <TrendingDown className="h-3 w-3 text-red-500" />
                  )
                )}
                <span className={`text-xs ${trend.isPositive ? 'text-emerald-500' : trend.isPositive === false ? 'text-red-500' : 'text-muted-foreground'}`}>
                  {trend.value > 0 ? '+' : ''}{trend.value}% {trend.label}
                </span>
              </div>
            )}
          </div>
          <div className={`w-10 h-10 rounded-lg ${iconBgColor} flex items-center justify-center flex-shrink-0`}>
            <Icon className={`h-5 w-5 ${iconColor}`} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
