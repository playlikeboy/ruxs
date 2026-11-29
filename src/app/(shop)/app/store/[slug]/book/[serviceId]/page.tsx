import { notFound } from "next/navigation";
import { CoverArt } from "@/components/ui/cover-art";
import { Notice } from "@/components/app-ui/notice";
import { PriceTag } from "@/components/app-ui/price-tag";
import { ScreenHeader } from "@/components/app-ui/screen-header";
import { CheckoutScreen } from "@/components/app-ui/screen";
import { Section } from "@/components/app-ui/section";
import { Thumb } from "@/components/app-ui/thumb";
import { razorpayKeyId } from "@/lib/razorpay";
import { getMyProfile } from "@/features/consumer/queries";
import { getBookableService, getSlotCalendar } from "@/features/bookings/queries";
import { BookingPicker } from "@/features/bookings/components/booking-picker";

export const metadata = { title: "Book a session" };

export default async function BookPage({ params }: { params: Promise<{ slug: string; serviceId: string }> }) {
  const { slug, serviceId } = await params;
  const [found, { profile }] = await Promise.all([getBookableService(serviceId), getMyProfile()]);
  if (!found || found.vendor.slug !== slug) notFound();
  const { service, vendor } = found;
  const calendar = await getSlotCalendar({ vendorId: vendor.id, durationMinutes: service.durationMinutes, noticeMinutes: vendor.bookingNoticeMinutes, days: 14 });

  return (
    <CheckoutScreen
      header={<ScreenHeader title="Book a session" subtitle={vendor.name} back={`/app/store/${slug}`} backLabel={`Back to ${vendor.name}`} />}
      notice={
        <Notice kind="info" title={`Free cancellation up to ${vendor.cancelCutoffHours} h before`}>
          Cancel from Bookings in Account.
        </Notice>
      }
      // BookingPicker pins its own StickyActionBar (it needs the picker state); this reserves the space for it.
      action={<></>}
    >
      <Section title="Your session">
        <div className="flex items-center gap-3 rounded-ui-card border border-line bg-surface p-3">
          <Thumb size="lg" cover={<CoverArt theme={service.categoryId} />} />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-ui-body font-semibold text-ink">{service.name}</p>
            {service.description ? (
              <p className="line-clamp-2 text-ui-caption text-muted">{service.description}</p>
            ) : (
              <p className="truncate text-ui-caption text-muted">{vendor.name}</p>
            )}
            <PriceTag paise={service.pricePaise} unit={`${service.durationMinutes} min`} className="mt-1" />
          </div>
        </div>
      </Section>
      <BookingPicker
        serviceId={service.id}
        pricePaise={service.pricePaise}
        modes={service.modes}
        calendar={calendar}
        hasProfile={!!profile}
        onlineEnabled={!!razorpayKeyId()}
        studioAddress={`${vendor.area}, ${vendor.city}`}
        homeAddress={profile ? `${profile.flat}, ${profile.society}, ${profile.area}` : null}
      />
    </CheckoutScreen>
  );
}
