import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  SubscriptionRetainer,
  serializeQueryKey,
} from "../src/lib/convexWarmQuery.ts";
import { generateProfileId } from "../src/lib/profileId.ts";
import { groupShoppingListByStore } from "../src/lib/shoppingListUtils.ts";
import { ToastStore } from "../src/lib/toastStore.ts";

describe("groupShoppingListByStore", () => {
  it("groups items and misc items by store order, omits empty stores, and computes progress", () => {
    const stores = [
      { _id: "s1", name: "Coles", sortOrder: 0, color: "#ef4444" },
      { _id: "s2", name: "Empty Store", sortOrder: 1 },
      { _id: "s3", name: "Aldi", sortOrder: 2, color: "#3b82f6" },
    ];
    const items = [
      {
        ingredientId: "i1",
        name: "Apples",
        storeId: "s1",
        totalCount: 2,
        manualQuantity: 0,
        isExcluded: false,
        isChecked: true,
      },
      {
        ingredientId: "i2",
        name: "Salt",
        storeId: "s1",
        totalCount: 1,
        manualQuantity: 0,
        isExcluded: true,
        isChecked: false,
      },
      {
        ingredientId: "i3",
        name: "Tofu",
        storeId: null,
        totalCount: 1,
        manualQuantity: 1,
        isExcluded: false,
        isChecked: false,
      },
    ];
    const miscItems = [
      { id: "m1", name: "Foil", storeId: "s3", checked: true },
      { id: "m2", name: "Tape", storeId: null, checked: false },
    ];

    const result = groupShoppingListByStore(stores, items, miscItems);

    // Excluded item "Salt" is omitted from totalItems; 2 active + 2 misc = 4.
    assert.equal(result.totalItems, 4);
    // Checked: Apples (active+checked) + Foil (misc+checked) = 2.
    assert.equal(result.checkedItems, 2);

    // Sections: Coles (s1), Aldi (s3), Other (null). Empty Store (s2) is omitted.
    assert.deepEqual(
      result.sections.map((s) => s.store?._id ?? null),
      ["s1", "s3", null]
    );
    assert.equal(result.sections[0].items.length, 2);
    assert.equal(result.sections[1].miscItems.length, 1);
    assert.equal(result.sections[2].items.length, 1);
    assert.equal(result.sections[2].miscItems.length, 1);
  });
});

describe("SubscriptionRetainer", () => {
  it("serializes query keys deterministically regardless of arg property order", () => {
    assert.equal(
      serializeQueryKey("dishes:get", { b: 2, a: "x" }),
      serializeQueryKey("dishes:get", { a: "x", b: 2 })
    );
  });

  it("ref-counts subscribers, keeps subscriptions warm across quick remounts, and cleans up after TTL", async () => {
    const retainer = new SubscriptionRetainer(40);
    let subscribeCalls = 0;
    let unsubscribeCalls = 0;
    const subscribe = () => {
      subscribeCalls += 1;
      return () => {
        unsubscribeCalls += 1;
      };
    };

    const release1 = retainer.acquire("k1", subscribe);
    const release2 = retainer.acquire("k1", subscribe);
    assert.equal(subscribeCalls, 1);
    assert.equal(retainer.activeCount, 1);

    // Releasing one subscriber while another is active keeps it alive.
    release1();
    // Double release is idempotent.
    release1();
    assert.equal(unsubscribeCalls, 0);

    // Releasing last subscriber starts TTL timer.
    release2();
    assert.equal(unsubscribeCalls, 0);

    // Re-acquiring before TTL cancels timer without resubscribing.
    await new Promise((r) => setTimeout(r, 15));
    const release3 = retainer.acquire("k1", subscribe);
    await new Promise((r) => setTimeout(r, 35));
    assert.equal(subscribeCalls, 1);
    assert.equal(unsubscribeCalls, 0);

    // Releasing and letting TTL expire unsubscribes cleanly.
    release3();
    await new Promise((r) => setTimeout(r, 60));
    assert.equal(unsubscribeCalls, 1);
    assert.equal(retainer.activeCount, 0);

    retainer.disposeAll();
  });
});

describe("ToastStore", () => {
  it("notifies subscribers, auto-dismisses, and supports manual dismissal", async () => {
    const store = new ToastStore();
    let notifications = 0;
    const unsub = store.subscribe(() => {
      notifications += 1;
    });

    const id1 = store.show("Saved", "success", 30);
    assert.equal(store.getSnapshot().length, 1);
    assert.equal(store.getSnapshot()[0].message, "Saved");
    assert.equal(notifications, 1);

    const id2 = store.show("Error", "error", 500);
    store.dismiss(id2);
    assert.equal(store.getSnapshot().length, 1);

    await new Promise((r) => setTimeout(r, 50));
    assert.equal(store.getSnapshot().length, 0);
    // Dismissing already-removed toast does not emit extra notifications.
    const before = notifications;
    store.dismiss(id1);
    assert.equal(notifications, before);

    unsub();
    store.show("After unsub", "info", 0);
    assert.equal(notifications, before);
    store.clear();
  });
});

describe("generateProfileId", () => {
  it("generates URL-safe unique IDs of the requested length", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 1000; i++) {
      const id = generateProfileId(8);
      assert.equal(id.length, 8);
      assert.match(id, /^[A-Za-z0-9_-]{8}$/);
      seen.add(id);
    }
    assert.equal(seen.size, 1000);
  });
});
