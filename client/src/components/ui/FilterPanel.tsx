import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Search, RotateCcw, Filter } from "lucide-react";

interface FilterPanelProps {
  onApply: (filters: FilterValues) => void;
  onReset: () => void;
  showDecorType?: boolean;
  decorTypes?: { value: string; label: string }[];
}

export interface FilterValues {
  month: string;
  decorType: string;
  search: string;
}

const getLastMonths = (count: number) => {
  const months = [];
  const now = new Date();
  for (let i = 0; i < count; i++) {
    const date = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const value = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    const label = date.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long' });
    months.push({ value, label });
  }
  return months;
};

export function FilterPanel({ onApply, onReset, showDecorType = false, decorTypes = [] }: FilterPanelProps) {
  const [month, setMonth] = useState("__all__");
  const [decorType, setDecorType] = useState("__all__");
  const [search, setSearch] = useState("");

  const months = getLastMonths(3);

  const handleApply = () => {
    onApply({
      month: month === "__all__" ? "" : month,
      decorType: decorType === "__all__" ? "" : decorType,
      search,
    });
  };

  const handleReset = () => {
    setMonth("__all__");
    setDecorType("__all__");
    setSearch("");
    onReset();
  };

  return (
    <div className="filter-panel">
      <div className="flex items-center gap-2 mb-4">
        <Filter size={18} className="text-muted-foreground" />
        <h3 className="font-semibold text-foreground">تصفية النتائج</h3>
      </div>
      
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
        <div className="space-y-2">
          <Label className="text-sm text-muted-foreground">الشهر</Label>
          <Select value={month} onValueChange={setMonth}>
            <SelectTrigger data-testid="filter-month">
              <SelectValue placeholder="جميع الأشهر" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all__">جميع الأشهر</SelectItem>
              {months.map((m) => (
                <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {showDecorType && decorTypes.length > 0 && (
          <div className="space-y-2">
            <Label className="text-sm text-muted-foreground">نوع الديكور</Label>
            <Select value={decorType} onValueChange={setDecorType}>
              <SelectTrigger data-testid="filter-decor-type">
                <SelectValue placeholder="جميع الأنواع" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">جميع الأنواع</SelectItem>
                {decorTypes.map((t) => (
                  <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        <div className="space-y-2">
          <Label className="text-sm text-muted-foreground">بحث</Label>
          <div className="relative">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="اسم أو رقم..."
              className="pr-10"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              data-testid="filter-search"
            />
          </div>
        </div>

        <div className="flex gap-2">
          <Button onClick={handleApply} className="flex-1" data-testid="filter-apply">
            تطبيق
          </Button>
          <Button variant="outline" onClick={handleReset} data-testid="filter-reset">
            <RotateCcw size={16} />
          </Button>
        </div>
      </div>
    </div>
  );
}
