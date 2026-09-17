import type { Metadata } from "next";
import { SearchScreen } from "@/features/search/SearchScreen";
import { parseFilters } from "@/lib/search";

export const metadata: Metadata = {
  title: "Search",
  description: "Search things to borrow near you by category, price, distance, rating and availability.",
};

export default async function SearchPage(props: PageProps<"/search">) {
  const filters = parseFilters(await props.searchParams);
  return <SearchScreen key={JSON.stringify(filters)} initialFilters={filters} />;
}
