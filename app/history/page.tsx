"use client";

import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import {
  Loader2,
  AlertCircle,
  CheckCircle2,
  Clock,
  Trash2,
  ExternalLink,
  RefreshCw,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useToast } from "@/components/ui/use-toast";
import { AnimatedList } from "@/components/ui/animated-list";
import { ForecastCardSkeleton } from "@/components/ui/loading-skeleton";
import { Pagination } from "@/components/ui/pagination";
import {
  HistoryFilters,
  HistoryFiltersState,
  applyFilters,
} from "@/components/forecast/history-filters";
import { cn, formatDate, formatRelativeTime, formatProbability, truncateText } from "@/lib/utils";
import { ForecastStatus, ForecastSummary } from "@/lib/types";

interface ForecastListResponse {
  success: boolean;
  data?: Array<{
    id: string;
    createdAt: string;
    statusQuo: string;
    status: ForecastStatus;
    currentLayer: number;
    totalLayers?: number;
    questionType?: "binary" | "multi_outcome";
    outcomeCount?: number;
    pointEstimate: number | null;
    ci90: [number, number] | null;
    topOutcome?: {
      id: string;
      label: string;
      probability: number;
    } | null;
    completedAt: string | null;
  }>;
  pagination?: {
    total: number;
    limit: number;
    offset: number;
    hasMore: boolean;
  };
  error?: { code: string; message: string };
}

const DEFAULT_PAGE_SIZE = 10;

export default function HistoryPage() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [deletingForecastId, setDeletingForecastId] = useState<string | null>(null);

  // Filter state
  const [filters, setFilters] = useState<HistoryFiltersState>({
    search: "",
    status: "all",
    sortBy: "date",
    sortOrder: "desc",
  });

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const {
    data: response,
    isLoading,
    error,
    refetch,
  } = useQuery<ForecastListResponse>({
    queryKey: ["forecasts"],
    queryFn: async () => {
      const res = await fetch("/api/forecast?limit=100");
      if (!res.ok) {
        throw new Error("Failed to fetch forecasts");
      }
      return res.json();
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/forecast/${id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        throw new Error("Failed to delete forecast");
      }
      return res.json();
    },
    onMutate: (id: string) => {
      setDeletingForecastId(id);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["forecasts"] });
      toast({
        title: "Forecast Deleted",
        description: "The forecast has been deleted successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    },
    onSettled: () => {
      setDeletingForecastId(null);
    },
  });

  // Memoize allForecasts to avoid creating new array reference on every render
  const allForecasts = useMemo(() => response?.data || [], [response?.data]);

  // Apply filters and sorting
  const filteredForecasts = useMemo(() => {
    return applyFilters(allForecasts, filters);
  }, [allForecasts, filters]);

  // Apply pagination
  const totalPages = Math.ceil(filteredForecasts.length / pageSize);
  const paginatedForecasts = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredForecasts.slice(start, start + pageSize);
  }, [filteredForecasts, currentPage, pageSize]);

  // Reset to page 1 when filters change
  const handleFiltersChange = (newFilters: HistoryFiltersState) => {
    setFilters(newFilters);
    setCurrentPage(1);
  };

  // Reset to page 1 when page size changes
  const handlePageSizeChange = (size: number) => {
    setPageSize(size);
    setCurrentPage(1);
  };

  const statusCounts = useMemo(() => {
    const initial = {
      PENDING: 0,
      RUNNING: 0,
      COMPLETED: 0,
      FAILED: 0,
    };
    allForecasts.forEach((forecast) => {
      initial[forecast.status] += 1;
    });
    return initial;
  }, [allForecasts]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      {/* Page Header */}
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Forecast History</h1>
          <p className="mt-2 text-muted-foreground">
            View and manage your past forecasts
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          disabled={isLoading}
        >
          <RefreshCw
            className={cn("mr-2 h-4 w-4", isLoading && "animate-spin")}
          />
          Refresh
        </Button>
      </div>

      {/* Filters - Show when we have data */}
      {!isLoading && allForecasts.length > 0 && (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <StatusStat label="Running" value={statusCounts.RUNNING} tone="warning" />
            <StatusStat label="Completed" value={statusCounts.COMPLETED} tone="success" />
            <StatusStat label="Failed" value={statusCounts.FAILED} tone="destructive" />
            <StatusStat label="Pending" value={statusCounts.PENDING} tone="secondary" />
          </div>
          <HistoryFilters
            filters={filters}
            onFiltersChange={handleFiltersChange}
            totalCount={allForecasts.length}
            filteredCount={filteredForecasts.length}
            className="mb-6"
          />
        </>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <ForecastCardSkeleton key={i} />
          ))}
        </div>
      )}

      {/* Error State */}
      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            {response?.error?.message || "Failed to load forecasts"}
          </AlertDescription>
        </Alert>
      )}

      {/* Empty State - No forecasts at all */}
      {!isLoading && !error && allForecasts.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Clock className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium mb-2">No forecasts yet</h3>
            <p className="text-muted-foreground text-center mb-4">
              Create your first forecast to see it appear here
            </p>
            <Link href="/">
              <Button>Create Forecast</Button>
            </Link>
          </CardContent>
        </Card>
      )}

      {/* Empty State - No matching results */}
      {!isLoading && !error && allForecasts.length > 0 && filteredForecasts.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <AlertCircle className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium mb-2">No matching forecasts</h3>
            <p className="text-muted-foreground text-center mb-4">
              Try adjusting your search or filters
            </p>
            <Button
              variant="outline"
              onClick={() => handleFiltersChange({
                search: "",
                status: "all",
                sortBy: "date",
                sortOrder: "desc",
              })}
            >
              Clear Filters
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Forecasts List */}
      {!isLoading && paginatedForecasts.length > 0 && (
        <div className="space-y-4">
          <AnimatedList className="space-y-4" staggerDelay={0.05}>
            {paginatedForecasts.map((forecast) => (
              <ForecastCard
                key={forecast.id}
                forecast={forecast}
                onDelete={() => deleteMutation.mutate(forecast.id)}
                isDeleting={deletingForecastId === forecast.id}
              />
            ))}
          </AnimatedList>

          {/* Pagination */}
          {totalPages > 1 && (
            <Pagination
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              pageSize={pageSize}
              onPageSizeChange={handlePageSizeChange}
              showPageSizeSelector
              className="mt-6"
            />
          )}
        </div>
      )}
    </div>
  );
}

function ForecastCard({
  forecast,
  onDelete,
  isDeleting,
}: {
  forecast: {
    id: string;
    createdAt: string;
    statusQuo: string;
    status: ForecastStatus;
    currentLayer: number;
    totalLayers?: number;
    questionType?: "binary" | "multi_outcome";
    outcomeCount?: number;
    pointEstimate: number | null;
    ci90: [number, number] | null;
    topOutcome?: {
      id: string;
      label: string;
      probability: number;
    } | null;
    completedAt: string | null;
  };
  onDelete: () => void;
  isDeleting: boolean;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col sm:flex-row">
        {/* Main Content */}
        <div className="flex-1 p-4 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-2">
                <Link
                  href={`/forecast/${forecast.id}`}
                  className="text-sm font-medium hover:underline"
                >
                  #{forecast.id.slice(0, 8)}
                </Link>
                <StatusBadge status={forecast.status} />
                <Badge variant="outline" className="text-[10px] uppercase tracking-wide">
                  {forecast.questionType === "multi_outcome" ? "Multi" : "Binary"}
                </Badge>
                {forecast.questionType === "multi_outcome" && forecast.outcomeCount ? (
                  <Badge variant="secondary" className="text-[10px]">
                    {forecast.outcomeCount} outcomes
                  </Badge>
                ) : null}
              </div>
              <p className="text-sm text-muted-foreground line-clamp-2">
                {truncateText(forecast.statusQuo, 200)}
              </p>
              <p className="text-xs text-muted-foreground mt-2">
                {formatRelativeTime(forecast.createdAt)}
              </p>
            </div>

            {/* Result Preview */}
            {forecast.status === "COMPLETED" && forecast.pointEstimate !== null && (
              <div className="text-right shrink-0">
                <p className="text-2xl font-bold">
                  {formatProbability(forecast.pointEstimate)}
                </p>
                {forecast.ci90 && (
                  <p className="text-xs text-muted-foreground">
                    90% CI: {formatProbability(forecast.ci90[0])} -{" "}
                    {formatProbability(forecast.ci90[1])}
                  </p>
                )}
              </div>
            )}

            {/* Multi-outcome Result Preview */}
            {forecast.status === "COMPLETED" &&
              forecast.pointEstimate === null &&
              forecast.topOutcome && (
                <div className="text-right shrink-0">
                  <p className="text-sm font-semibold">{forecast.topOutcome.label}</p>
                  <p className="text-lg font-bold">
                    {formatProbability(forecast.topOutcome.probability)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Top outcome
                    {forecast.outcomeCount && forecast.outcomeCount > 0
                      ? ` of ${forecast.outcomeCount}`
                      : ""}
                  </p>
                </div>
              )}

            {/* Running State */}
            {forecast.status === "RUNNING" && (
              <div className="flex items-center gap-2 text-amber-500 shrink-0">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span className="text-sm">
                  Layer {forecast.currentLayer}/{forecast.totalLayers || 5}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 border-t sm:border-t-0 sm:border-l p-4 bg-muted/30">
          <Link href={`/forecast/${forecast.id}`}>
            <Button variant="outline" size="sm">
              <ExternalLink className="mr-2 h-4 w-4" />
              View
            </Button>
          </Link>

          <Dialog>
            <DialogTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="text-destructive hover:text-destructive"
                disabled={forecast.status === "RUNNING" || isDeleting}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Delete Forecast</DialogTitle>
                <DialogDescription>
                  Are you sure you want to delete this forecast? This action
                  cannot be undone.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="outline">Cancel</Button>
                </DialogClose>
                <Button
                  variant="destructive"
                  onClick={onDelete}
                  disabled={isDeleting}
                >
                  {isDeleting ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <Trash2 className="mr-2 h-4 w-4" />
                  )}
                  Delete
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>
    </Card>
  );
}

function StatusStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "success" | "warning" | "destructive" | "secondary";
}) {
  return (
    <div className="rounded-lg border bg-muted/20 p-3">
      <p className="text-xs uppercase tracking-wide text-muted-foreground">{label}</p>
      <div className="mt-1 flex items-center justify-between">
        <p className="text-2xl font-semibold tabular-nums">{value}</p>
        <Badge variant={tone} className="text-[10px] uppercase tracking-wide">
          {label}
        </Badge>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: ForecastStatus }) {
  const config: Record<
    ForecastStatus,
    { label: string; variant: "default" | "secondary" | "destructive" | "success" | "warning"; icon: typeof CheckCircle2 }
  > = {
    PENDING: { label: "Pending", variant: "secondary", icon: Clock },
    RUNNING: { label: "Running", variant: "warning", icon: Loader2 },
    COMPLETED: { label: "Completed", variant: "success", icon: CheckCircle2 },
    FAILED: { label: "Failed", variant: "destructive", icon: AlertCircle },
  };

  const { label, variant, icon: Icon } = config[status];

  return (
    <Badge variant={variant} className="gap-1 text-xs">
      <Icon
        className={cn("h-3 w-3", status === "RUNNING" && "animate-spin")}
      />
      {label}
    </Badge>
  );
}
