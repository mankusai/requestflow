import { ChevronRight } from "lucide-react";
import Link from "next/link";

export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export function Breadcrumbs({ items }: { items: BreadcrumbItem[] }) {
  return (
    <nav aria-label="Breadcrumb" className="mb-4 flex items-center text-xs text-zinc-500">
      <ol className="flex items-center flex-wrap gap-1">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="flex items-center gap-1">
              {idx > 0 ? <ChevronRight className="h-3.5 w-3.5 text-zinc-400" /> : null}
              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  className="hover:text-zinc-900 transition-colors font-medium"
                >
                  {item.label}
                </Link>
              ) : (
                <span className={isLast ? "text-zinc-900 font-medium" : ""}>
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
