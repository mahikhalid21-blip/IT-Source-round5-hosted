import { cn } from "@/lib/utils";

type IconTileProps = {
  icon: React.ReactNode;
  onClick?: () => void;
  href?: string;
  disabled?: boolean;
};

export default function IconTile({ icon, onClick, href, disabled = false }: IconTileProps) {
  const tileContent = (
    <div
      className={cn(
        "w-[120px] h-[120px] md:w-[140px] md:h-[140px] bg-white rounded-xl flex items-center justify-center cursor-pointer transition-all duration-200 ease-out",
        "shadow-[0_4px_12px_rgba(0,0,0,0.06)] hover:shadow-[0_8px_20px_rgba(0,0,0,0.12)] hover:-translate-y-1",
        disabled && "opacity-50 cursor-not-allowed hover:translate-y-0 hover:shadow-[0_4px_12px_rgba(0,0,0,0.06)]"
      )}
      onClick={disabled ? undefined : onClick}
      data-testid="icon-tile"
    >
      <div className="w-14 h-14 md:w-16 md:h-16 flex items-center justify-center">
        {icon}
      </div>
    </div>
  );

  if (href && !disabled) {
    return (
      <a href={href} className="no-underline">
        {tileContent}
      </a>
    );
  }

  return tileContent;
}
