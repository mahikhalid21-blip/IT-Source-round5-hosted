import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Star, MessageSquare, CheckCircle, Loader2 } from "lucide-react";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";

interface CSATDialogProps {
  ticketId: string;
  ticketStatus: string;
  trigger?: React.ReactNode;
  onRated?: () => void;
}

export function CSATDialog({ ticketId, ticketStatus, trigger, onRated }: CSATDialogProps) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState("");
  const { toast } = useToast();
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  const { data: existingRating, isLoading: loadingRating } = useQuery({
    queryKey: ["/api/tickets", ticketId, "csat"],
    queryFn: async () => {
      const res = await fetch(`/api/tickets/${ticketId}/csat`, { credentials: "include" });
      if (!res.ok) return null;
      return res.json();
    },
    enabled: ticketStatus === 'resolved' || ticketStatus === 'closed',
  });

  const submitRating = useMutation({
    mutationFn: async (data: { rating: number; comment?: string }) => {
      const res = await fetch(`/api/tickets/${ticketId}/csat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "include",
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || "Failed to submit rating");
      }
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tickets", ticketId, "csat"] });
      setOpen(false);
      toast({
        title: t("ratings.feedbackSubmitted", "Feedback Submitted"),
        description: t("ratings.thankYou", "Thank you for rating our service!"),
      });
      setRating(0);
      setFeedback("");
      onRated?.();
    },
    onError: (error: Error) => {
      toast({
        title: t("common.error", "Error"),
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (rating === 0) {
      toast({
        title: t("ratings.ratingRequired", "Rating Required"),
        description: t("ratings.pleaseSelectRating", "Please select a star rating to submit feedback."),
        variant: "destructive",
      });
      return;
    }
    submitRating.mutate({ rating, comment: feedback || undefined });
  };

  const canRate = (ticketStatus === 'resolved' || ticketStatus === 'closed') && !existingRating;
  const isSubmitting = submitRating.isPending;

  if (existingRating) {
    return (
      <div className="flex items-center gap-2 text-sm" data-testid="rating-display">
        <CheckCircle className="h-4 w-4 text-green-500" />
        <span className="text-muted-foreground">{t("ratings.rated", "Rated")}</span>
        <div className="flex">
          {[1, 2, 3, 4, 5].map((star) => (
            <Star
              key={star}
              size={14}
              className={existingRating.rating >= star ? "text-yellow-400 fill-yellow-400" : "text-muted-foreground/30"}
            />
          ))}
        </div>
      </div>
    );
  }

  if (!canRate) {
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm" className="gap-2" data-testid="button-rate-service">
            <Star size={16} /> {t("ratings.rateService", "Rate Service")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{t("ratings.rateExperience", "Rate Your Experience")}</DialogTitle>
          <DialogDescription>
            {t("ratings.howSatisfied", "How satisfied are you with the resolution of this ticket?")}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="grid gap-6 py-4">
          <div className="flex flex-col items-center gap-2">
            <Label className="text-muted-foreground mb-2">{t("ratings.selectRating", "Select a Rating")}</Label>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  data-testid={`button-star-${star}`}
                  className={cn(
                    "p-2 rounded-full transition-all hover:scale-110 focus:outline-none focus:ring-2 focus:ring-primary",
                    rating >= star ? "text-yellow-400" : "text-muted-foreground/30 hover:text-yellow-400/50"
                  )}
                >
                  <Star size={32} fill={rating >= star ? "currentColor" : "none"} />
                </button>
              ))}
            </div>
            <p className="text-sm font-medium text-muted-foreground h-5">
              {rating === 1 && t("ratings.veryDissatisfied", "Very Dissatisfied")}
              {rating === 2 && t("ratings.dissatisfied", "Dissatisfied")}
              {rating === 3 && t("ratings.neutral", "Neutral")}
              {rating === 4 && t("ratings.satisfied", "Satisfied")}
              {rating === 5 && t("ratings.verySatisfied", "Very Satisfied")}
            </p>
          </div>
          
          <div className="grid gap-2">
            <Label htmlFor="feedback">{t("ratings.additionalFeedback", "Additional Feedback (Optional)")}</Label>
            <Textarea
              id="feedback"
              placeholder={t("ratings.feedbackPlaceholder", "Tell us what went well or how we can improve...")}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              className="min-h-[100px]"
              data-testid="input-feedback"
            />
          </div>

          <DialogFooter>
            <Button type="submit" disabled={isSubmitting} data-testid="button-submit-rating">
              {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("ratings.submitFeedback", "Submit Feedback")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
