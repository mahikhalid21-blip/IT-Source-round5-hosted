import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import EngineerLayout from "@/components/layout/EngineerLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Star, Loader2, MessageSquare, TrendingUp } from "lucide-react";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { api } from "@/lib/api";
import { formatDistanceToNow } from "date-fns";

export default function EngineerRating() {
  const currentUser = useCurrentUser();
  const userId = currentUser?.id || "";
  const [dateRange, setDateRange] = useState("90");

  const { data: ratingsData, isLoading } = useQuery({
    queryKey: ["/api/engineer/ratings", userId, dateRange],
    queryFn: () => api.engineer.getRatings(userId, parseInt(dateRange)),
    enabled: !!userId,
  });

  const renderStars = (rating: number) => {
    return (
      <div className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            size={16}
            className={star <= rating ? "fill-yellow-400 text-yellow-400" : "text-gray-300"}
          />
        ))}
      </div>
    );
  };

  if (isLoading) {
    return (
      <EngineerLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </EngineerLayout>
    );
  }

  const ratings = ratingsData || {
    averageRating: 0,
    totalRatings: 0,
    ratingDistribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    recentFeedback: [],
  };

  return (
    <EngineerLayout>
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground" data-testid="page-title">My Rating</h1>
          <p className="text-muted-foreground mt-1">View your customer satisfaction ratings</p>
        </div>
        <Select value={dateRange} onValueChange={setDateRange}>
          <SelectTrigger className="w-[180px]" data-testid="filter-date-range">
            <SelectValue placeholder="Select period" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="30">Last 30 days</SelectItem>
            <SelectItem value="90">Last 90 days</SelectItem>
            <SelectItem value="365">Last year</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
        <Card className="card-odoo md:col-span-1" data-testid="card-average-rating">
          <CardContent className="pt-6">
            <div className="text-center">
              <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-yellow-100 mb-4">
                <Star className="h-10 w-10 text-yellow-500 fill-yellow-400" />
              </div>
              <div className="text-4xl font-bold mb-1" data-testid="average-rating">
                {ratings.averageRating?.toFixed(1) || "0.0"}
              </div>
              <div className="flex justify-center gap-1 mb-2">
                {renderStars(Math.round(ratings.averageRating || 0))}
              </div>
              <p className="text-sm text-muted-foreground">
                Based on <span className="font-medium" data-testid="total-ratings">{ratings.totalRatings}</span> ratings
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="card-odoo md:col-span-2" data-testid="card-rating-distribution">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <TrendingUp size={18} />
              Rating Distribution
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = ratings.ratingDistribution?.[star] || 0;
                const percentage = ratings.totalRatings > 0 
                  ? (count / ratings.totalRatings) * 100 
                  : 0;
                
                return (
                  <div key={star} className="flex items-center gap-3">
                    <div className="flex items-center gap-1 w-16">
                      <span className="text-sm font-medium">{star}</span>
                      <Star size={14} className="fill-yellow-400 text-yellow-400" />
                    </div>
                    <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-yellow-400 rounded-full transition-all"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                    <span className="text-sm text-muted-foreground w-12 text-right">
                      {count}
                    </span>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="card-odoo">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <MessageSquare size={18} />
            Recent Feedback
          </CardTitle>
          <CardDescription>Customer comments from the last {dateRange} days</CardDescription>
        </CardHeader>
        <CardContent>
          {!ratings.recentFeedback || ratings.recentFeedback.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground" data-testid="empty-feedback">
              <MessageSquare className="h-12 w-12 mx-auto mb-3 opacity-30" />
              <p className="font-medium">No feedback yet</p>
              <p className="text-sm">Customer feedback will appear here</p>
            </div>
          ) : (
            <div className="space-y-4">
              {ratings.recentFeedback.map((feedback: any, index: number) => (
                <div 
                  key={feedback.id || index} 
                  className="p-4 rounded-lg border bg-muted/30"
                  data-testid={`feedback-${feedback.id || index}`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      {renderStars(feedback.rating)}
                      {feedback.ticketId && (
                        <Badge variant="outline" className="text-xs font-mono">
                          #{feedback.ticketId.slice(0, 8)}
                        </Badge>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {formatDistanceToNow(new Date(feedback.createdAt), { addSuffix: true })}
                    </span>
                  </div>
                  {feedback.comment && (
                    <p className="text-sm text-muted-foreground">{feedback.comment}</p>
                  )}
                  {feedback.customerName && (
                    <p className="text-xs text-muted-foreground mt-2">— {feedback.customerName}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </EngineerLayout>
  );
}
