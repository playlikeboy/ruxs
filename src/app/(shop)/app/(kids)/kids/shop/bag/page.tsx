import { redirect } from "next/navigation";

/** One Bag for local stores and the RUXs Store: it lives at /app/cart. */
export default function StoreBagPage() {
  redirect("/app/cart");
}
