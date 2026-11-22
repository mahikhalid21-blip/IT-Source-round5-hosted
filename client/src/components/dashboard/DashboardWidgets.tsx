import { useState, useEffect } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  rectSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { GripVertical, X, Plus, Settings, RotateCcw } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export interface WidgetConfig {
  id: string;
  type: string;
  title: string;
  description?: string;
  size: "small" | "medium" | "large" | "full";
  visible: boolean;
}

interface SortableWidgetProps {
  widget: WidgetConfig;
  children: React.ReactNode;
  onRemove: (id: string) => void;
  isEditing: boolean;
}

function SortableWidget({ widget, children, onRemove, isEditing }: SortableWidgetProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: widget.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  };

  const sizeClasses = {
    small: "col-span-1",
    medium: "col-span-1 md:col-span-2",
    large: "col-span-1 md:col-span-2 lg:col-span-3",
    full: "col-span-full",
  };

  const isKpi = widget.type === "kpi";

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`${sizeClasses[widget.size]} ${isDragging ? "z-50" : ""}`}
    >
      <Card className={`group h-full overflow-hidden ${isEditing ? "ring-2 ring-primary/20 ring-dashed" : ""} ${isKpi ? "hover:-translate-y-1 hover:shadow-lg transition-all duration-300 cursor-default" : "card-odoo"}`}>
        {isEditing && (
          <div className="absolute top-2 right-2 flex gap-1 z-10">
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 cursor-grab active:cursor-grabbing"
              {...attributes}
              {...listeners}
              data-testid={`widget-drag-${widget.id}`}
            >
              <GripVertical className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-6 w-6 text-destructive hover:text-destructive"
              onClick={() => onRemove(widget.id)}
              data-testid={`widget-remove-${widget.id}`}
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}
        {children}
      </Card>
    </div>
  );
}

interface DashboardWidgetsProps {
  widgets: WidgetConfig[];
  onWidgetsChange: (widgets: WidgetConfig[]) => void;
  renderWidget: (widget: WidgetConfig) => React.ReactNode;
  availableWidgets: WidgetConfig[];
}

export function DashboardWidgets({
  widgets,
  onWidgetsChange,
  renderWidget,
  availableWidgets,
}: DashboardWidgetsProps) {
  const [isEditing, setIsEditing] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: {
        distance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = widgets.findIndex((w) => w.id === active.id);
      const newIndex = widgets.findIndex((w) => w.id === over.id);
      const newWidgets = arrayMove(widgets, oldIndex, newIndex);
      onWidgetsChange(newWidgets);
    }
  };

  const handleRemoveWidget = (id: string) => {
    onWidgetsChange(widgets.filter((w) => w.id !== id));
  };

  const handleAddWidget = (widget: WidgetConfig) => {
    if (!widgets.find((w) => w.id === widget.id)) {
      onWidgetsChange([...widgets, { ...widget, visible: true }]);
    }
  };

  const handleResetLayout = () => {
    onWidgetsChange(availableWidgets.filter((w) => w.visible));
  };

  const hiddenWidgets = availableWidgets.filter(
    (aw) => !widgets.find((w) => w.id === aw.id)
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end gap-2">
        {isEditing && hiddenWidgets.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" data-testid="add-widget-btn">
                <Plus className="h-4 w-4 mr-2" />
                Add Widget
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {hiddenWidgets.map((widget) => (
                <DropdownMenuItem
                  key={widget.id}
                  onClick={() => handleAddWidget(widget)}
                  data-testid={`add-widget-${widget.id}`}
                >
                  {widget.title}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {isEditing && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleResetLayout}
            data-testid="reset-layout-btn"
          >
            <RotateCcw className="h-4 w-4 mr-2" />
            Reset Layout
          </Button>
        )}
        <Button
          variant={isEditing ? "default" : "outline"}
          size="sm"
          onClick={() => setIsEditing(!isEditing)}
          data-testid="customize-dashboard-btn"
        >
          <Settings className="h-4 w-4 mr-2" />
          {isEditing ? "Done" : "Customize"}
        </Button>
      </div>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={widgets.map((w) => w.id)}
          strategy={rectSortingStrategy}
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {widgets.map((widget) => (
              <SortableWidget
                key={widget.id}
                widget={widget}
                onRemove={handleRemoveWidget}
                isEditing={isEditing}
              >
                {renderWidget(widget)}
              </SortableWidget>
            ))}
          </div>
        </SortableContext>
      </DndContext>

      {widgets.length === 0 && (
        <Card className="card-odoo p-8 text-center">
          <p className="text-muted-foreground mb-4">No widgets added to your dashboard.</p>
          <Button
            variant="outline"
            onClick={() => setIsEditing(true)}
            data-testid="start-customizing-btn"
          >
            <Plus className="h-4 w-4 mr-2" />
            Add Widgets
          </Button>
        </Card>
      )}
    </div>
  );
}

export function useWidgetLayout(storageKey: string, defaultWidgets: WidgetConfig[]) {
  const [widgets, setWidgets] = useState<WidgetConfig[]>(() => {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return defaultWidgets.filter((w) => w.visible);
      }
    }
    return defaultWidgets.filter((w) => w.visible);
  });

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(widgets));
  }, [widgets, storageKey]);

  return [widgets, setWidgets] as const;
}
