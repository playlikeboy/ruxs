"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function AdminPagination({
  page,
  totalPages,
  totalItems,
  limit = 20,
}: {
  page: number;
  totalPages: number;
  totalItems: number;
  limit?: number;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  if (totalPages <= 1 && totalItems <= limit) return null;

  const createPageUrl = (p: number) => {
    const params = new URLSearchParams(searchParams.toString());
    if (p <= 1) {
      params.delete("page");
    } else {
      params.set("page", String(p));
    }
    const q = params.toString();
    return q ? `${pathname}?${q}` : pathname;
  };

  // A page past the end must not read "Showing 41 to 20 of 20".
  const end = Math.min(totalItems, page * limit);
  const start = Math.min(end, (page - 1) * limit + 1);

  // Generate page numbers with ellipsis
  const getPageNumbers = () => {
    const pages: (number | "...")[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (page > 3) pages.push("...");
      const startPage = Math.max(2, page - 1);
      const endPage = Math.min(totalPages - 1, page + 1);
      for (let i = startPage; i <= endPage; i++) {
        pages.push(i);
      }
      if (page < totalPages - 2) pages.push("...");
      pages.push(totalPages);
    }
    return pages;
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-sm text-muted sm:text-xs">
      <div className="tabular-nums">
        Showing <span className="font-semibold text-ink">{start}</span> to{" "}
        <span className="font-semibold text-ink">{end}</span> of{" "}
        <span className="font-semibold text-ink">{totalItems}</span> results
      </div>

      <nav aria-label="Pagination" className="flex items-center gap-1">
        {page > 1 ? (
          <Link
            href={createPageUrl(page - 1)}
            className="flex h-11 items-center gap-1 rounded-control border border-line bg-surface px-3 sm:h-9 font-medium text-ink transition hover:bg-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Previous</span>
          </Link>
        ) : (
          <span aria-disabled="true" className="flex h-11 cursor-not-allowed items-center gap-1 rounded-control border border-line/60 bg-surface/50 px-3 sm:h-9 font-medium text-muted/70">
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Previous</span>
          </span>
        )}

        <span className="px-2 tabular-nums sm:hidden">
          Page <span className="font-semibold text-ink">{page}</span> of {totalPages}
        </span>

        <div className="hidden sm:flex items-center gap-1">
          {getPageNumbers().map((p, idx) =>
            p === "..." ? (
              <span key={`ellipsis-${idx}`} className="px-1.5 text-muted">
                …
              </span>
            ) : (
              <Link
                key={`page-${p}`}
                href={createPageUrl(p)}
                aria-label={`Page ${p}`}
                aria-current={p === page ? "page" : undefined}
                className={
                  "flex h-9 min-w-9 items-center justify-center rounded-control border px-2 font-semibold tabular-nums transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent " +
                  (p === page
                    ? "border-ink bg-ink text-white"
                    : "border-line bg-surface text-ink hover:bg-bg")
                }
              >
                {p}
              </Link>
            )
          )}
        </div>

        {page < totalPages ? (
          <Link
            href={createPageUrl(page + 1)}
            className="flex h-11 items-center gap-1 rounded-control border border-line bg-surface px-3 sm:h-9 font-medium text-ink transition hover:bg-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        ) : (
          <span aria-disabled="true" className="flex h-11 cursor-not-allowed items-center gap-1 rounded-control border border-line/60 bg-surface/50 px-3 sm:h-9 font-medium text-muted/70">
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        )}
      </nav>
    </div>
  );
}
