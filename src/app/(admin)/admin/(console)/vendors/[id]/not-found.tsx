import Link from "next/link";
import { buttonClass } from "@/components/ui/button";

export default function VendorNotFound() {
  return (
    <div className="mx-4 my-8 max-w-md space-y-4 rounded-card border border-line bg-surface p-6 sm:mx-auto">
      <div>
        <h1 className="text-base font-semibold text-ink">Vendor not found</h1>
        <p className="mt-1 text-sm text-muted">This store does not exist. It may have been deleted, or the link is wrong.</p>
      </div>
      <Link href="/admin/vendors" className={buttonClass("primary", "md")}>
        All vendors
      </Link>
    </div>
  );
}
