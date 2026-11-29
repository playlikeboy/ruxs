import { SearchField } from "@/components/app-ui/search-field";

/** The household store search: a plain GET form to /app/search, so it works without client JS. */
export function SearchBar({ defaultValue = "" }: { defaultValue?: string }) {
  return <SearchField action="/app/search" label="Search stores and items" placeholder="Search stores and items" defaultValue={defaultValue} />;
}
