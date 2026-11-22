import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Languages } from "lucide-react";

export function LanguageToggle() {
  const { language, setLanguage } = useLanguage();

  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => setLanguage(language === "ar" ? "en" : "ar")}
      className="gap-2"
      data-testid="button-language-toggle"
    >
      <Languages size={16} />
      <span className="text-xs font-medium">
        {language === "ar" ? "EN" : "ع"}
      </span>
    </Button>
  );
}
