"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogOut } from "lucide-react";
import { useHexclaveApp } from "@hexclave/next";

/** Signs out. Callers style it (the household Account passes actionClass "danger"). */
export function SignOutButton({ className = "" }: { className?: string }) {
  const app = useHexclaveApp();
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <button
      type="button"
      disabled={pending}
      aria-busy={pending || undefined}
      onClick={async () => {
        setPending(true);
        try {
          const user = await app.getUser();
          if (user) await user.signOut();
          else router.push("/");
        } catch {
          setPending(false);
        }
      }}
      className={"items-center gap-2 font-semibold disabled:opacity-60 " + (className.includes("flex") ? "" : "flex ") + className}
    >
      {pending ? (
        <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
      ) : (
        <LogOut className="h-5 w-5" aria-hidden="true" />
      )}
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
