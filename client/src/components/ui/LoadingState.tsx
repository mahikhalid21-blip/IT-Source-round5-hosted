interface LoadingStateProps {
  text?: string;
}

export function LoadingState({ text = "جاري التحميل..." }: LoadingStateProps) {
  return (
    <div className="loading-state py-16">
      <div className="loading-spinner mb-4" />
      <p className="text-sm text-muted-foreground">{text}</p>
    </div>
  );
}
