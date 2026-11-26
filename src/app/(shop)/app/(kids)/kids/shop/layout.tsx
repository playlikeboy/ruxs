/**
 * RUXs Store pages sit under the Kids layout. Each page renders its own
 * StoreBar (features/store/components/store-bag-link) so it can pass its title
 * and back link; the layout adds nothing on top.
 */
export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
