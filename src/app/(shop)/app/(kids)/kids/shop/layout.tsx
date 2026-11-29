/**
 * RUXs Store pages sit under the Kids layout. Each page renders one screen
 * template (src/components/app-ui/screen.tsx) with the StoreBar as its header;
 * the layout adds nothing on top.
 */
export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
