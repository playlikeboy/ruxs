import { notFound } from "next/navigation";
import { PriceTag } from "@/components/app-ui/price-tag";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { razorpayKeyId } from "@/lib/razorpay";
import { getMyProfile } from "@/features/consumer/queries";
import { getBookableService, getSlotCalendar } from "@/features/bookings/queries";
import { getCategoryMap } from "@/features/platform/queries";
import { StoreCover } from "@/features/consumer/components/store-cover";
import { BookingPicker } from "@/features/bookings/components/booking-picker";

export const metadata = { title: "Book a session" };

export default async function BookPage({ params }: { params: Promise<{ slug: string; serviceId: string }> }) {
  const { slug, serviceId } = await params;
  const [found, { profile }, category] = await Promise.all([getBookableService(serviceId), getMyProfile(), getCategoryMap()]);
  if (!found || found.vendor.slug !== slug) notFound();
  const { service, vendor } = found;
  const calendar = await getSlotCalendar({ vendorId: vendor.id, durationMinutes: service.durationMinutes, noticeMinutes: vendor.bookingNoticeMinutes, days: 14 });

  return (
    <div className="pb-40">
      <ScreenHeader title="Book a session" back={`/app/store/${slug}`} backLabel={`Back to ${vendor.name}`} />
      <div className="space-y-6 px-4 pt-4">
        <div className="flex items-center gap-4">
          <StoreCover cover={category(service.categoryId)} alt="" className="h-16 w-16 shrink-0 rounded-control" />
          <div className="min-w-0">
            <h2 className="text-[17px] font-semibold leading-snug text-ink">{service.name}</h2>
            <p className="truncate text-[13px] text-muted">{vendor.name}</p>
            <PriceTag paise={service.pricePaise} unit={`${service.durationMinutes} min`} className="mt-0.5" />
          </div>
        </div>
        <p className="text-[13px] text-muted tabular-nums">Free cancellation up to {vendor.cancelCutoffHours} h before.</p>
        {service.description && <p className="line-clamp-3 text-[15px] leading-relaxed text-ink">{service.description}</p>}
        <BookingPicker
          serviceId={service.id}
          pricePaise={service.pricePaise}
          modes={service.modes}
          calendar={calendar}
          hasProfile={!!profile}
          onlineEnabled={!!razorpayKeyId()}
          studioAddress={`${vendor.area}, ${vendor.city}`}
        />
      </div>
    </div>
  );
}
