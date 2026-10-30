import { cn } from "@/lib/utils";
import { Eye, EyeOff, LucideIcon } from "lucide-react";

interface MetricCardProps {
  title: string;
  value: string;
  icon: LucideIcon;
  trend?: string;
  trendUp?: boolean;
  variant?: "default" | "primary" | "success" | "destructive" | "warning";
  hidden?: boolean;
  onToggleHidden?: () => void;
}


const variantStyles = {
  default: "bg-card border border-border",
  primary: "bg-primary text-primary-foreground",
  success: "bg-primary/10 border border-primary/20",
  destructive: "bg-destructive/10 border border-destructive/20",
  warning: "bg-warning/10 border border-warning/20",
};

const iconStyles = {
  default: "bg-muted text-muted-foreground",
  primary: "bg-primary-foreground/20 text-primary-foreground",
  success: "bg-primary/10 text-primary",
  destructive: "bg-destructive/10 text-destructive",
  warning: "bg-warning/10 text-warning",
};

export default function MetricCard({ title, value, icon: Icon, trend, trendUp, variant = "default", hidden = false, onToggleHidden }: MetricCardProps) {
  return (
    <div className={cn("rounded-xl p-5 shadow-card transition-shadow hover:shadow-card-hover", variantStyles[variant])}>
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-1.5">
            <p className={cn("text-sm font-medium", variant === "primary" ? "text-primary-foreground/80" : "text-muted-foreground")}>
              {title}
            </p>
            {onToggleHidden && (
              <button
                type="button"
                onClick={onToggleHidden}
                title={hidden ? `Mostrar ${title}` : `Ocultar ${title}`}
                aria-label={hidden ? `Mostrar ${title}` : `Ocultar ${title}`}
                className={cn(
                  "rounded p-0.5 opacity-60 transition-opacity hover:opacity-100",
                  variant === "primary" ? "text-primary-foreground" : "text-muted-foreground"
                )}
              >
                {hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              </button>
            )}
          </div>
          <p className={cn("mt-2 text-2xl font-bold tracking-tight", hidden && "blur-sm select-none")}>
            {hidden ? "R$ •••••,••" : value}
          </p>
          {trend && (
            <p className={cn("mt-1 text-xs font-medium", trendUp ? "text-primary" : "text-destructive")}>
              {trend}
            </p>
          )}
        </div>
        <div className={cn("flex h-10 w-10 items-center justify-center rounded-lg", iconStyles[variant])}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}


