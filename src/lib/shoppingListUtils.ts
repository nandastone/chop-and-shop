export interface StoreSummary {
  _id: string;
  name: string;
  sortOrder: number;
  color?: string;
}

export interface AggregatedShoppingItem {
  ingredientId: string;
  name: string;
  storeId: string | null;
  totalCount: number;
  manualQuantity: number;
  isExcluded: boolean;
  isChecked: boolean;
}

export interface AggregatedMiscItem {
  id: string;
  name: string;
  storeId: string | null;
  checked: boolean;
}

export interface StoreSection<
  TStore extends StoreSummary = StoreSummary,
  TItem extends AggregatedShoppingItem = AggregatedShoppingItem,
  TMisc extends AggregatedMiscItem = AggregatedMiscItem,
> {
  store: TStore | null;
  items: Array<TItem>;
  miscItems: Array<TMisc>;
}

/**
 * Group shopping items and misc items by store in a single O(S + N + M) pass
 * and compute active/checked progress counts.
 */
export function groupShoppingListByStore<
  TStore extends StoreSummary,
  TItem extends AggregatedShoppingItem,
  TMisc extends AggregatedMiscItem,
>(
  stores: ReadonlyArray<TStore>,
  items: ReadonlyArray<TItem>,
  miscItems: ReadonlyArray<TMisc>
): {
  sections: Array<StoreSection<TStore, TItem, TMisc>>;
  totalItems: number;
  checkedItems: number;
} {
  const itemsByStore = new Map<string | null, Array<TItem>>();
  let activeCount = 0;
  let checkedCount = 0;

  for (const item of items) {
    if (!item.isExcluded) {
      activeCount += 1;
      if (item.isChecked) checkedCount += 1;
    }
    const bucket = itemsByStore.get(item.storeId);
    if (bucket) bucket.push(item);
    else itemsByStore.set(item.storeId, [item]);
  }

  const miscByStore = new Map<string | null, Array<TMisc>>();
  for (const item of miscItems) {
    if (item.checked) checkedCount += 1;
    const bucket = miscByStore.get(item.storeId);
    if (bucket) bucket.push(item);
    else miscByStore.set(item.storeId, [item]);
  }

  const sections: Array<StoreSection<TStore, TItem, TMisc>> = [];
  for (const store of stores) {
    const storeItems = itemsByStore.get(store._id) ?? [];
    const storeMisc = miscByStore.get(store._id) ?? [];
    if (storeItems.length > 0 || storeMisc.length > 0) {
      sections.push({ store, items: storeItems, miscItems: storeMisc });
    }
  }

  const otherItems = itemsByStore.get(null) ?? [];
  const otherMisc = miscByStore.get(null) ?? [];
  if (otherItems.length > 0 || otherMisc.length > 0) {
    sections.push({ store: null, items: otherItems, miscItems: otherMisc });
  }

  return {
    sections,
    totalItems: activeCount + miscItems.length,
    checkedItems: checkedCount,
  };
}
