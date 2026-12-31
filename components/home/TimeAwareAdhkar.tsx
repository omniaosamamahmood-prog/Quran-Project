import { TimeAwareAdhkarCard } from "@/components/home/TimeAwareAdhkarCard";
import {
  getCategoryBySlug,
  getItemsByCategorySlug,
} from "@/lib/adhkar";

export function TimeAwareAdhkar() {
  const category = getCategoryBySlug("morning-evening");
  const items = getItemsByCategorySlug("morning-evening");
  const firstItem = items[0];

  return (
    <TimeAwareAdhkarCard
      available={Boolean(category && items.length > 0)}
      itemCount={category?.itemCount ?? items.length}
      firstArabic={firstItem?.arabic ?? null}
    />
  );
}
