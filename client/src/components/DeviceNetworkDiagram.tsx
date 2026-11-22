import { useMemo } from "react";
import { 
  Laptop, 
  Printer, 
  Monitor, 
  Wifi, 
  Phone, 
  Tablet, 
  Server, 
  HardDrive,
  Cloud,
  Lock,
  Camera,
  Settings
} from "lucide-react";
import { cn } from "@/lib/utils";

interface DeviceCount {
  type: string;
  count: number;
}

interface DeviceNetworkDiagramProps {
  devices: DeviceCount[];
  className?: string;
  size?: "sm" | "md" | "lg";
}

const deviceIconMap: Record<string, any> = {
  laptop: Laptop,
  desktop: Monitor,
  printer: Printer,
  router: Wifi,
  phone: Phone,
  tablet: Tablet,
  server: Server,
  network: Wifi,
  monitor: Monitor,
  ups: HardDrive,
  scanner: Printer,
  peripheral: HardDrive,
  camera: Camera,
  cloud: Cloud,
  security: Lock,
  other: Settings,
};

const deviceColors: Record<string, { bg: string; icon: string; ring: string }> = {
  laptop: { bg: "bg-blue-100", icon: "text-blue-600", ring: "ring-blue-200" },
  desktop: { bg: "bg-slate-100", icon: "text-slate-600", ring: "ring-slate-200" },
  printer: { bg: "bg-orange-100", icon: "text-orange-600", ring: "ring-orange-200" },
  router: { bg: "bg-cyan-100", icon: "text-cyan-600", ring: "ring-cyan-200" },
  phone: { bg: "bg-green-100", icon: "text-green-600", ring: "ring-green-200" },
  tablet: { bg: "bg-purple-100", icon: "text-purple-600", ring: "ring-purple-200" },
  server: { bg: "bg-red-100", icon: "text-red-600", ring: "ring-red-200" },
  network: { bg: "bg-teal-100", icon: "text-teal-600", ring: "ring-teal-200" },
  monitor: { bg: "bg-indigo-100", icon: "text-indigo-600", ring: "ring-indigo-200" },
  ups: { bg: "bg-amber-100", icon: "text-amber-600", ring: "ring-amber-200" },
  scanner: { bg: "bg-pink-100", icon: "text-pink-600", ring: "ring-pink-200" },
  peripheral: { bg: "bg-gray-100", icon: "text-gray-600", ring: "ring-gray-200" },
  camera: { bg: "bg-violet-100", icon: "text-violet-600", ring: "ring-violet-200" },
  cloud: { bg: "bg-sky-100", icon: "text-sky-600", ring: "ring-sky-200" },
  security: { bg: "bg-emerald-100", icon: "text-emerald-600", ring: "ring-emerald-200" },
  other: { bg: "bg-neutral-100", icon: "text-neutral-600", ring: "ring-neutral-200" },
};

const sizeConfig = {
  sm: {
    container: "w-56 h-56 sm:w-64 sm:h-64",
    centerSize: "w-12 h-12 sm:w-16 sm:h-16",
    centerIcon: 24,
    nodeSize: "w-8 h-8 sm:w-10 sm:h-10",
    nodeIcon: 14,
    radius: 75,
    strokeWidth: 1,
    countSize: "text-[9px] w-3.5 h-3.5 sm:text-[10px] sm:w-4 sm:h-4",
  },
  md: {
    container: "w-64 h-64 sm:w-80 sm:h-80",
    centerSize: "w-14 h-14 sm:w-20 sm:h-20",
    centerIcon: 28,
    nodeSize: "w-9 h-9 sm:w-12 sm:h-12",
    nodeIcon: 16,
    radius: 90,
    strokeWidth: 1.5,
    countSize: "text-[10px] w-4 h-4 sm:text-xs sm:w-5 sm:h-5",
  },
  lg: {
    container: "w-72 h-72 sm:w-80 sm:h-80 md:w-96 md:h-96",
    centerSize: "w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24",
    centerIcon: 32,
    nodeSize: "w-10 h-10 sm:w-12 sm:h-12 md:w-14 md:h-14",
    nodeIcon: 18,
    radius: 100,
    strokeWidth: 2,
    countSize: "text-[10px] w-4 h-4 sm:text-xs sm:w-5 sm:h-5 md:text-sm md:w-6 md:h-6",
  },
};

export default function DeviceNetworkDiagram({ 
  devices, 
  className,
  size = "md" 
}: DeviceNetworkDiagramProps) {
  const config = sizeConfig[size];
  const filteredDevices = devices.filter(d => d.count > 0);
  
  const nodePositions = useMemo(() => {
    const total = filteredDevices.length;
    if (total === 0) return [];
    
    return filteredDevices.map((device, index) => {
      const angle = (index * 2 * Math.PI) / total - Math.PI / 2;
      const x = Math.cos(angle) * config.radius;
      const y = Math.sin(angle) * config.radius;
      return { ...device, x, y, angle };
    });
  }, [filteredDevices, config.radius]);

  const totalDevices = devices.reduce((sum, d) => sum + d.count, 0);

  if (totalDevices === 0) {
    return (
      <div className={cn("flex items-center justify-center", config.container, className)}>
        <div className="text-center text-muted-foreground">
          <Wifi className="h-12 w-12 mx-auto mb-2 opacity-30" />
          <p className="text-sm">No devices connected</p>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("relative", config.container, className)} data-testid="device-network-diagram">
      <svg 
        className="absolute inset-0 w-full h-full" 
        viewBox="-200 -200 400 400"
        style={{ overflow: "visible" }}
      >
        <defs>
          <linearGradient id="lineGradient" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgb(59, 130, 246)" stopOpacity="0.3" />
            <stop offset="50%" stopColor="rgb(59, 130, 246)" stopOpacity="0.6" />
            <stop offset="100%" stopColor="rgb(59, 130, 246)" stopOpacity="0.3" />
          </linearGradient>
          <filter id="glow">
            <feGaussianBlur stdDeviation="2" result="coloredBlur"/>
            <feMerge>
              <feMergeNode in="coloredBlur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>
        
        {nodePositions.map((node, index) => (
          <g key={node.type}>
            <line
              x1="0"
              y1="0"
              x2={node.x}
              y2={node.y}
              stroke="url(#lineGradient)"
              strokeWidth={config.strokeWidth}
              className="animate-pulse"
              style={{ animationDelay: `${index * 0.2}s`, animationDuration: "3s" }}
            />
            <circle
              cx={node.x}
              cy={node.y}
              r="3"
              fill="rgb(59, 130, 246)"
              opacity="0.5"
              className="animate-ping"
              style={{ animationDelay: `${index * 0.3}s`, animationDuration: "2s" }}
            />
          </g>
        ))}
        
        {nodePositions.length > 1 && nodePositions.map((node, index) => {
          const nextIndex = (index + 1) % nodePositions.length;
          const nextNode = nodePositions[nextIndex];
          return (
            <line
              key={`outer-${index}`}
              x1={node.x}
              y1={node.y}
              x2={nextNode.x}
              y2={nextNode.y}
              stroke="rgb(203, 213, 225)"
              strokeWidth="1"
              strokeDasharray="4 4"
              opacity="0.4"
            />
          );
        })}
      </svg>

      <div 
        className={cn(
          "absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2",
          "rounded-full bg-gradient-to-br from-blue-400 to-blue-600 shadow-lg",
          "flex items-center justify-center ring-4 ring-blue-200 ring-opacity-50",
          "transition-transform duration-300 hover:scale-110 cursor-pointer",
          config.centerSize
        )}
        data-testid="diagram-center"
      >
        <Wifi className="text-white" size={config.centerIcon} />
      </div>

      {nodePositions.map((node) => {
        const Icon = deviceIconMap[node.type] || Settings;
        const colors = deviceColors[node.type] || deviceColors.other;
        
        const containerSize = parseInt(config.nodeSize.split(" ")[0].replace("w-", "")) * 4;
        const leftOffset = `calc(50% + ${node.x}px - ${containerSize / 2}px)`;
        const topOffset = `calc(50% + ${node.y}px - ${containerSize / 2}px)`;

        return (
          <div
            key={node.type}
            className="absolute transition-all duration-300 hover:scale-125 cursor-pointer group"
            style={{ left: leftOffset, top: topOffset }}
            data-testid={`diagram-node-${node.type}`}
          >
            <div 
              className={cn(
                "rounded-full flex items-center justify-center shadow-md",
                "ring-2 transition-shadow duration-200",
                "group-hover:shadow-lg group-hover:ring-4",
                colors.bg,
                colors.ring,
                config.nodeSize
              )}
            >
              <Icon className={colors.icon} size={config.nodeIcon} />
            </div>
            
            {node.count > 1 && (
              <div 
                className={cn(
                  "absolute -top-1 -right-1 rounded-full",
                  "bg-primary text-white font-bold",
                  "flex items-center justify-center shadow-sm",
                  config.countSize
                )}
              >
                {node.count}
              </div>
            )}

            <div className="absolute left-1/2 -translate-x-1/2 top-full mt-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200 whitespace-nowrap">
              <span className="text-xs font-medium bg-foreground text-background px-2 py-1 rounded shadow-lg capitalize">
                {node.type} ({node.count})
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
