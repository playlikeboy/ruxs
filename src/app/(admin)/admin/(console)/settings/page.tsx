import { getAdminSettings } from "@/features/admin/queries";
import { getAdminAssignees } from "@/features/admin/ops-queries";
import { AdminsEditor, CategoriesEditor, DiscoveryRadiusEditor, LocalitiesEditor } from "@/features/admin/components/settings-editors";

export const metadata = { title: "Settings" };

export default async function AdminSettingsPage() {
  const [{ categories, localities, admins, discoveryRadiusKm }, assignees] = await Promise.all([getAdminSettings(), getAdminAssignees()]);
  const myIds = new Set(assignees.filter((a) => a.isMe).map((a) => a.id));
  return (
    <div className="space-y-8 p-4 sm:p-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">Platform settings</h1>
        <p className="mt-1 text-sm text-muted">Search radius, categories, localities and who can use this console. Changes show in the app right away.</p>
      </div>
      <section className="max-w-xl space-y-3">
        <h2 className="text-base font-semibold">Geofence</h2>
        <p className="text-sm text-muted">The search radius a household starts with. Each household can change it in the app, up to 50 km. Orders are checked against each store&apos;s own delivery radius.</p>
        <DiscoveryRadiusEditor value={discoveryRadiusKm} />
      </section>
      <section className="space-y-3">
        <h2 className="text-base font-semibold">Categories</h2>
        <p className="text-sm text-muted">The service types on the household home screen and in the merchant menu form. Turn one off to hide it. Each row saves on its own; scroll sideways on a phone.</p>
        <CategoriesEditor rows={categories} />
      </section>
      <section className="space-y-3">
        <h2 className="text-base font-semibold">Localities ({localities.length})</h2>
        <p className="text-sm text-muted">Neighbourhood centres used to label a household&apos;s location and to place stores without a map pin.</p>
        <LocalitiesEditor rows={localities} />
      </section>
      <section className="max-w-xl space-y-3">
        <h2 className="text-base font-semibold">Admins ({admins.length})</h2>
        <AdminsEditor rows={admins.map((a) => ({ id: a.id, email: a.email, userId: a.userId, isMe: myIds.has(a.id) }))} />
      </section>
    </div>
  );
}
