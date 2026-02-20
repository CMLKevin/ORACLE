"use client";

import { useEffect, useState } from "react";
import { Search, Filter, ArrowUpDown, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ForecastStatus } from "@/lib/types";

export type SortField = "date" | "probability" | "status";
export type SortOrder = "asc" | "desc";

export interface HistoryFiltersState {
  search: string;
  status: ForecastStatus | "all";
  sortBy: SortField;
  sortOrder: SortOrder;
}

interface HistoryFiltersProps {
  filters: HistoryFiltersState;
  onFiltersChange: (filters: HistoryFiltersState) => void;
  totalCount?: number;
  filteredCount?: number;
  className?: string;
}

const STATUS_OPTIONS: { value: ForecastStatus | "all"; label: string }[] = [
  { value: "all", label: "All Statuses" },
  { value: "PENDING", label: "Pending" },
  { value: "RUNNING", label: "Running" },
  { value: "COMPLETED", label: "Completed" },
  { value: "FAILED", label: "Failed" },
];

const SORT_OPTIONS: { value: SortField; label: string }[] = [
  { value: "date", label: "Date" },
  { value: "probability", label: "Probability" },
  { value: "status", label: "Status" },
];

export function HistoryFilters({
  filters,
  onFiltersChange,
  totalCount,
  filteredCount,
  className,
}: HistoryFiltersProps) {
  const [searchInput, setSearchInput] = useState(filters.search);

  const handleSearchChange = (value: string) => {
    setSearchInput(value);
  };

  useEffect(() => {
    const timeout = setTimeout(() => {
      if (searchInput !== filters.search) {
        onFiltersChange({ ...filters, search: searchInput });
      }
    }, 220);

    return () => clearTimeout(timeout);
  }, [searchInput, filters, onFiltersChange]);

  useEffect(() => {
    setSearchInput(filters.search);
  }, [filters.search]);

  const handleStatusChange = (status: ForecastStatus | "all") => {
    onFiltersChange({ ...filters, status });
  };

  const handleSortChange = (sortBy: SortField) => {
    onFiltersChange({ ...filters, sortBy });
  };

  const toggleSortOrder = () => {
    onFiltersChange({
      ...filters,
      sortOrder: filters.sortOrder === "asc" ? "desc" : "asc",
    });
  };

  const clearFilters = () => {
    setSearchInput("");
    onFiltersChange({
      search: "",
      status: "all",
      sortBy: "date",
      sortOrder: "desc",
    });
  };

  const hasActiveFilters =
    filters.search ||
    filters.status !== "all" ||
    filters.sortBy !== "date" ||
    filters.sortOrder !== "desc";

  return (
    <div className={cn("space-y-3", className)}>
      {/* Main Filter Row */}
      <div className="flex flex-col sm:flex-row gap-3">
        {/* Search Input */}
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search forecasts..."
            value={searchInput}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="pl-9"
          />
          {searchInput && (
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-1 top-1/2 -translate-y-1/2 h-6 w-6"
              onClick={() => handleSearchChange("")}
            >
              <X className="h-3 w-3" />
            </Button>
          )}
        </div>

        {/* Status Filter */}
        <Select
          value={filters.status}
          onValueChange={(v) => handleStatusChange(v as ForecastStatus | "all")}
        >
          <SelectTrigger className="w-full sm:w-[160px]">
            <Filter className="h-4 w-4 mr-2 text-muted-foreground" />
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Sort By */}
        <Select
          value={filters.sortBy}
          onValueChange={(v) => handleSortChange(v as SortField)}
        >
          <SelectTrigger className="w-full sm:w-[140px]">
            <SelectValue placeholder="Sort by" />
          </SelectTrigger>
          <SelectContent>
            {SORT_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Sort Order Toggle */}
        <Button
          variant="outline"
          size="icon"
          onClick={toggleSortOrder}
          title={filters.sortOrder === "asc" ? "Ascending" : "Descending"}
        >
          <ArrowUpDown
            className={cn(
              "h-4 w-4 transition-transform",
              filters.sortOrder === "asc" && "rotate-180"
            )}
          />
        </Button>
      </div>

      {/* Active Filters & Count Row */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 flex-wrap">
          {hasActiveFilters && (
            <>
              {filters.search && (
                <Badge variant="secondary" className="gap-1">
                  Search: "{filters.search}"
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-4 w-4 p-0 ml-1"
                    onClick={() => handleSearchChange("")}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </Badge>
              )}
              {filters.status !== "all" && (
                <Badge variant="secondary" className="gap-1">
                  Status: {filters.status}
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-4 w-4 p-0 ml-1"
                    onClick={() => handleStatusChange("all")}
                  >
                    <X className="h-3 w-3" />
                  </Button>
                </Badge>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="text-xs h-6"
                onClick={clearFilters}
              >
                Clear all
              </Button>
            </>
          )}
        </div>

        {/* Results Count */}
        {totalCount !== undefined && (
          <span className="text-sm text-muted-foreground">
            {filteredCount !== undefined && filteredCount !== totalCount
              ? `Showing ${filteredCount} of ${totalCount}`
              : `${totalCount} forecast${totalCount !== 1 ? "s" : ""}`}
          </span>
        )}
      </div>
    </div>
  );
}

// Utility function to filter and sort forecasts
export function applyFilters<
  T extends {
    statusQuo: string;
    status: ForecastStatus;
    createdAt: string;
    pointEstimate: number | null;
  }
>(forecasts: T[], filters: HistoryFiltersState): T[] {
  let result = [...forecasts];

  // Apply search filter
  if (filters.search) {
    const searchLower = filters.search.toLowerCase();
    result = result.filter((f) =>
      f.statusQuo.toLowerCase().includes(searchLower)
    );
  }

  // Apply status filter
  if (filters.status !== "all") {
    result = result.filter((f) => f.status === filters.status);
  }

  // Apply sorting
  result.sort((a, b) => {
    let comparison = 0;

    switch (filters.sortBy) {
      case "date":
        comparison =
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        break;
      case "probability":
        const probA = a.pointEstimate ?? -1;
        const probB = b.pointEstimate ?? -1;
        comparison = probA - probB;
        break;
      case "status":
        const statusOrder: Record<ForecastStatus, number> = {
          RUNNING: 0,
          PENDING: 1,
          COMPLETED: 2,
          FAILED: 3,
        };
        comparison = statusOrder[a.status] - statusOrder[b.status];
        break;
    }

    return filters.sortOrder === "asc" ? comparison : -comparison;
  });

  return result;
}

export default HistoryFilters;
