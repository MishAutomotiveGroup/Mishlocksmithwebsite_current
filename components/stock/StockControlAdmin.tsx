"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, X } from "lucide-react";
import AdminHeader from "@/components/key-database/AdminHeader";
import VehicleCompatibilityPicker from "@/components/stock/VehicleCompatibilityPicker";
import type { VehicleCatalogueOption } from "@/lib/vehicle-catalogue";

type Supplier = {
  id: string;
  name: string;
  category: "equipment" | "pin";
  url: string;
  deliveryDays: number;
  deliveryTime: string;
  cutoffTime: string;
  active: boolean;
};
type ShippingMethod = {
  id: string;
  name: string;
  deliveryBusinessDays: number;
  arrivalTime: string;
  active: boolean;
};
type SupplierShipping = {
  supplierId: string;
  shippingMethodId: string;
  cutoffTime: string;
  active: boolean;
};
type ItemSupplier = { stockItemId: string; supplierId: string };
type ItemCompatibility = { stockItemId: string; vehicleGenerationId: string };
type Item = {
  id: string;
  category: string;
  name: string;
  sku: string;
  purchaseUrl: string;
  quantityOnHand: number;
  supplierId: string | null;
  deductOnBooking: boolean;
  batteryRequirement: string;
  batteryStockItemId: string | null;
  active: boolean;
  notes: string;
};
type RestockLine = {
  category: string;
  itemId: string;
  name: string;
  quantity: number;
};
type StockData = {
  items: Item[];
  suppliers: Supplier[];
  shippingMethods: ShippingMethod[];
  supplierShippingMethods: SupplierShipping[];
  stockItemSuppliers: ItemSupplier[];
  stockItemVehicleCompatibilities: ItemCompatibility[];
  categories: string[];
};
type View = "home" | "restock" | "stock" | "suppliers";
type StockStage = "categories" | "subcategories" | "list";
type NewShippingMethod = {
  key: string;
  name: string;
  deliveryBusinessDays: number;
  arrivalTime: string;
  cutoffTime: string;
};

const labels: Record<string, string> = {
  key_blank: "Key blanks",
  key_remote_universal: "Universal keys",
  key_remote_aftermarket: "Aftermarket keys",
  key_remote_oem: "OEM keys",
  battery: "Batteries",
  transponder: "Transponders",
  lishi: "Lishis",
  programmer_diagnostic: "Programmers & diagnostic equipment",
  programming_accessory: "Programming accessories",
  power_supply: "Power supplies",
  tool: "Tools",
  equipment: "Equipment",
  consumable: "Consumables",
  other: "Other",
};
const categoryGroups = [
  { id: "key-blanks", label: "Key blanks", categories: ["key_blank"] },
  {
    id: "key-remotes",
    label: "Key remotes",
    categories: [
      "key_remote_universal",
      "key_remote_aftermarket",
      "key_remote_oem",
    ],
  },
  { id: "batteries", label: "Batteries", categories: ["battery"] },
  { id: "transponders", label: "Transponders", categories: ["transponder"] },
  {
    id: "programming",
    label: "Programming equipment",
    categories: [
      "programmer_diagnostic",
      "programming_accessory",
      "power_supply",
    ],
  },
  {
    id: "equipment",
    label: "Tools & equipment",
    categories: ["tool", "equipment"],
  },
  { id: "consumables", label: "Consumables", categories: ["consumable"] },
  { id: "other", label: "Other", categories: ["other"] },
];
const stockUpdateChannel = "mish-stock-updates";
const remoteCategories = new Set(["key_remote_universal", "key_remote_aftermarket", "key_remote_oem"]);

function announceStockItem(item: Item) {
  const update = { type: "stock-item-created", item, createdAt: Date.now() };
  if ("BroadcastChannel" in window) {
    const channel = new BroadcastChannel(stockUpdateChannel);
    channel.postMessage(update);
    channel.close();
  }
  localStorage.setItem(stockUpdateChannel, JSON.stringify(update));
}

export default function StockControlAdmin({
  adminName,
}: {
  adminName: string;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [shippingMethods, setShippingMethods] = useState<ShippingMethod[]>([]);
  const [supplierShipping, setSupplierShipping] = useState<SupplierShipping[]>(
    [],
  );
  const [itemSuppliers, setItemSuppliers] = useState<ItemSupplier[]>([]);
  const [itemCompatibilities, setItemCompatibilities] = useState<
    ItemCompatibility[]
  >([]);
  const [catalogue, setCatalogue] = useState<VehicleCatalogueOption[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [lines, setLines] = useState<RestockLine[]>([]);
  const [view, setView] = useState<View>("home");
  const [stockStage, setStockStage] = useState<StockStage>("categories");
  const [search, setSearch] = useState("");
  const [selectedGroup, setSelectedGroup] = useState("");
  const [selectedSubcategory, setSelectedSubcategory] = useState("");
  const [editingStock, setEditingStock] = useState(false);
  const [editingSuppliers, setEditingSuppliers] = useState(false);
  const [addingProduct, setAddingProduct] = useState(false);
  const [productTargetLine, setProductTargetLine] = useState<number | null>(
    null,
  );
  const [newProduct, setNewProduct] = useState({
    category: "programmer_diagnostic",
    name: "",
    purchaseUrl: "",
    supplierIds: [] as string[],
    batterySelection: "",
  });
  const [newProductVehicleIds, setNewProductVehicleIds] = useState<string[]>(
    [],
  );
  const [addingSupplier, setAddingSupplier] = useState<
    "equipment" | "pin" | null
  >(null);
  const [newSupplier, setNewSupplier] = useState({ name: "", url: "" });
  const [selectedSupplierMethods, setSelectedSupplierMethods] = useState<
    Record<string, string>
  >({});
  const [newShippingMethods, setNewShippingMethods] = useState<
    NewShippingMethod[]
  >([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const hasUnsavedEditsRef = useRef(false);

  useEffect(() => {
    hasUnsavedEditsRef.current = editingStock || editingSuppliers || addingProduct || addingSupplier !== null;
  }, [addingProduct, addingSupplier, editingStock, editingSuppliers]);

  const load = useCallback(async () => {
    const [response, catalogueResponse] = await Promise.all([
      fetch("/api/admin/stock", { cache: "no-store" }),
      fetch("/api/key-search-options", { cache: "no-store" }),
    ]);
    const data = (await response.json()) as StockData;
    const catalogueData = (await catalogueResponse.json()) as {
      records?: VehicleCatalogueOption[];
    };
    if (!response.ok) return;
    setItems(data.items ?? []);
    setSuppliers(data.suppliers ?? []);
    setShippingMethods(data.shippingMethods ?? []);
    setSupplierShipping(data.supplierShippingMethods ?? []);
    const savedLinks = data.stockItemSuppliers ?? [];
    const legacyLinks = (data.items ?? [])
      .filter(
        (item) =>
          item.supplierId &&
          !savedLinks.some((link) => link.stockItemId === item.id),
      )
      .map((item) => ({ stockItemId: item.id, supplierId: item.supplierId! }));
    setItemSuppliers([...savedLinks, ...legacyLinks]);
    setItemCompatibilities(data.stockItemVehicleCompatibilities ?? []);
    setCatalogue(catalogueData.records ?? []);
    setCategories(data.categories ?? []);
    setLines((current) =>
      current.length
        ? current
        : (data.categories ?? []).map((category) => ({
            category,
            itemId: "",
            name: "",
            quantity: 1,
          })),
    );
  }, []);

  useEffect(() => {
    function syncNavigation() {
      const params = new URLSearchParams(window.location.search);
      const requestedCategory = params.get("addCategory");
      if (requestedCategory && Object.hasOwn(labels, requestedCategory)) {
        const group = categoryGroups.find((entry) =>
          entry.categories.includes(requestedCategory),
        );
        setView("stock");
        setStockStage("list");
        setSelectedGroup(group?.id ?? "all");
        setSelectedSubcategory(
          group && group.categories.length > 1 ? requestedCategory : "",
        );
        setNewProduct({
          category: requestedCategory,
          name: "",
          purchaseUrl: "",
          supplierIds: [],
          batterySelection: "",
        });
        setAddingProduct(true);
        return;
      }
      const requestedView = params.get("view");
      if (
        window.location.hash === "#suppliers" ||
        requestedView === "suppliers"
      ) {
        setView("suppliers");
        return;
      }
      if (requestedView === "restock") {
        setView("restock");
        return;
      }
      if (requestedView === "stock") {
        const step = params.get("step");
        setView("stock");
        setStockStage(
          step === "subcategories" || step === "list" ? step : "categories",
        );
        setSelectedGroup(params.get("group") ?? "");
        setSelectedSubcategory(params.get("category") ?? "");
        return;
      }
      setView("home");
      setStockStage("categories");
      setSelectedGroup("");
      setSelectedSubcategory("");
    }
    syncNavigation();
    window.addEventListener("popstate", syncNavigation);
    const refreshAfterProductTab = () => {
      if (!hasUnsavedEditsRef.current) void load();
    };
    window.addEventListener("focus", refreshAfterProductTab);
    const timer = window.setTimeout(() => void load(), 0);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("popstate", syncNavigation);
      window.removeEventListener("focus", refreshAfterProductTab);
    };
  }, [load]);

  const visible = useMemo(() => {
    const group = categoryGroups.find((entry) => entry.id === selectedGroup);
    const allowed = selectedSubcategory
      ? [selectedSubcategory]
      : (group?.categories ?? categories);
    return items
      .filter((item) => allowed.includes(item.category))
      .filter((item) => {
        const supplierNames = itemSuppliers
          .filter((link) => link.stockItemId === item.id)
          .map(
            (link) =>
              suppliers.find((supplier) => supplier.id === link.supplierId)
                ?.name ?? "",
          )
          .join(" ");
        return `${item.name} ${item.sku} ${labels[item.category] ?? item.category} ${supplierNames}`
          .toLowerCase()
          .includes(search.toLowerCase());
      });
  }, [
    categories,
    itemSuppliers,
    items,
    search,
    selectedGroup,
    selectedSubcategory,
    suppliers,
  ]);

  async function post(body: Record<string, unknown>) {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.error ?? "Unable to save.");
        return null;
      }
      setMessage("Saved.");
      return data;
    } catch {
      setMessage("Unable to save.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  function updateItem(id: string, patch: Partial<Item>) {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }
  function updateSupplier(id: string, patch: Partial<Supplier>) {
    setSuppliers((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }
  function toggleItemSupplier(
    stockItemId: string,
    supplierId: string,
    checked: boolean,
  ) {
    setItemSuppliers((current) =>
      checked
        ? [
            ...current.filter(
              (link) =>
                !(
                  link.stockItemId === stockItemId &&
                  link.supplierId === supplierId
                ),
            ),
            { stockItemId, supplierId },
          ]
        : current.filter(
            (link) =>
              !(
                link.stockItemId === stockItemId &&
                link.supplierId === supplierId
              ),
          ),
    );
  }
  function updateItemCompatibilities(
    stockItemId: string,
    vehicleGenerationIds: string[],
  ) {
    setItemCompatibilities((current) => [
      ...current.filter((link) => link.stockItemId !== stockItemId),
      ...vehicleGenerationIds.map((vehicleGenerationId) => ({
        stockItemId,
        vehicleGenerationId,
      })),
    ]);
  }
  function toggleSupplierMethod(
    supplierId: string,
    shippingMethodId: string,
    checked: boolean,
  ) {
    setSupplierShipping((current) =>
      checked
        ? [
            ...current.filter(
              (link) =>
                !(
                  link.supplierId === supplierId &&
                  link.shippingMethodId === shippingMethodId
                ),
            ),
            { supplierId, shippingMethodId, cutoffTime: "15:30", active: true },
          ]
        : current.filter(
            (link) =>
              !(
                link.supplierId === supplierId &&
                link.shippingMethodId === shippingMethodId
              ),
          ),
    );
  }
  function updateSupplierMethod(
    supplierId: string,
    shippingMethodId: string,
    patch: Partial<SupplierShipping>,
  ) {
    setSupplierShipping((current) =>
      current.map((link) =>
        link.supplierId === supplierId &&
        link.shippingMethodId === shippingMethodId
          ? { ...link, ...patch }
          : link,
      ),
    );
  }

  function openProductDialog(
    category: string,
    targetLine: number | null = null,
  ) {
    setNewProduct({ category, name: "", purchaseUrl: "", supplierIds: [], batterySelection: "" });
    setNewProductVehicleIds([]);
    setProductTargetLine(targetLine);
    setAddingProduct(true);
  }
  async function createProduct() {
    const data = await post({
      action: "create_item",
      category: newProduct.category,
      name: newProduct.name,
      purchaseUrl: newProduct.purchaseUrl,
      quantityOnHand: 0,
      supplierIds: newProduct.supplierIds,
      compatibleVehicleIds: newProductVehicleIds,
      batterySelection: newProduct.batterySelection,
    });
    if (!data?.item) return;
    const item = data.item as Item;
    announceStockItem(item);
    await load();
    if (productTargetLine !== null)
      setLines((current) =>
        current.map((line, index) =>
          index === productTargetLine
            ? { ...line, itemId: item.id, name: item.name }
            : line,
        ),
      );
    setAddingProduct(false);
    setProductTargetLine(null);
    setNewProduct({
      category: "programmer_diagnostic",
      name: "",
      purchaseUrl: "",
      supplierIds: [],
      batterySelection: "",
    });
    setNewProductVehicleIds([]);
  }

  function openSupplierDialog(category: "equipment" | "pin") {
    setAddingSupplier(category);
    setNewSupplier({ name: "", url: "" });
    setSelectedSupplierMethods({});
    setNewShippingMethods([]);
  }
  async function createSupplier() {
    const existingMethods = Object.entries(selectedSupplierMethods).map(
      ([shippingMethodId, cutoffTime]) => ({ shippingMethodId, cutoffTime }),
    );
    const addedMethods = newShippingMethods
      .filter((method) => method.name.trim())
      .map(({ name, deliveryBusinessDays, arrivalTime, cutoffTime }) => ({
        name,
        deliveryBusinessDays,
        arrivalTime,
        cutoffTime,
      }));
    const data = await post({
      action: "create_supplier",
      category: addingSupplier,
      name: newSupplier.name,
      url: newSupplier.url,
      shippingMethods: [...existingMethods, ...addedMethods],
    });
    if (!data?.supplier) return;
    setAddingSupplier(null);
    await load();
  }

  async function saveStock() {
    const data = await post({
      action: "save_items",
      items,
      stockItemSuppliers: itemSuppliers,
      stockItemVehicleCompatibilities: itemCompatibilities,
    });
    if (data) {
      setEditingStock(false);
      await load();
    }
  }
  async function saveSuppliers() {
    const data = await post({
      action: "save_items",
      suppliers,
      supplierShippingMethods: supplierShipping,
    });
    if (data) {
      setEditingSuppliers(false);
      await load();
    }
  }
  async function addShippingMethodToSupplier(
    supplierId: string,
    method: Omit<NewShippingMethod, "key">,
  ) {
    const data = await post({
      action: "create_supplier_shipping_method",
      supplierId,
      ...method,
    });
    if (!data?.shippingMethod || !data?.supplierShippingMethod) return false;
    const shippingMethod = data.shippingMethod as ShippingMethod;
    const supplierMethod = data.supplierShippingMethod as SupplierShipping;
    setShippingMethods((current) => [
      ...current.filter((entry) => entry.id !== shippingMethod.id),
      shippingMethod,
    ]);
    setSupplierShipping((current) => [
      ...current.filter(
        (entry) =>
          !(
            entry.supplierId === supplierMethod.supplierId &&
            entry.shippingMethodId === supplierMethod.shippingMethodId
          ),
      ),
      supplierMethod,
    ]);
    return true;
  }

  function navigate(
    nextView: View,
    nextStage: StockStage = "categories",
    group = "",
    subcategory = "",
    replace = false,
  ) {
    setView(nextView);
    setStockStage(nextStage);
    setSelectedGroup(group);
    setSelectedSubcategory(subcategory);
    setSearch("");
    const url = new URL("/stock-control", window.location.origin);
    if (nextView !== "home") url.searchParams.set("view", nextView);
    if (nextView === "stock") {
      url.searchParams.set("step", nextStage);
      if (group) url.searchParams.set("group", group);
      if (subcategory) url.searchParams.set("category", subcategory);
    }
    if (nextView === "suppliers") url.hash = "suppliers";
    window.history[replace ? "replaceState" : "pushState"](
      { stockControl: true },
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );
  }

  function goBack() {
    if (window.history.state?.stockControl) {
      window.history.back();
      return;
    }
    if (view === "stock" && stockStage === "list") {
      const group = categoryGroups.find((entry) => entry.id === selectedGroup);
      navigate(
        "stock",
        group && group.categories.length > 1 ? "subcategories" : "categories",
        group?.id ?? "",
        "",
        true,
      );
      return;
    }
    if (view === "stock" && stockStage === "subcategories") {
      navigate("stock", "categories", "", "", true);
      return;
    }
    navigate("home", "categories", "", "", true);
  }

  const activeGroup = categoryGroups.find(
    (group) => group.id === selectedGroup,
  );
  const stockTitle =
    selectedGroup === "all"
      ? "All stock"
      : selectedSubcategory
        ? (labels[selectedSubcategory] ?? selectedSubcategory)
        : (activeGroup?.label ?? "Stock");
  return (
    <main className="admin-shell">
      <AdminHeader adminName={adminName} sectionTitle="Stock and suppliers" />
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-[.15em] text-[#1677FF]">
              Inventory
            </p>
            <h1 className="mt-1 text-3xl font-extrabold">
              Stock and suppliers
            </h1>
          </div>
          {view !== "home" ? (
            <button
              type="button"
              onClick={goBack}
              className="inline-flex items-center gap-2 rounded-xl border bg-white px-4 py-3 font-bold"
            >
              Back
            </button>
          ) : null}
        </div>
        {message ? (
          <p className="mt-4 rounded-xl bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-800">
            {message}
          </p>
        ) : null}

        {view === "home" ? (
          <div className="mt-7 grid gap-3 md:grid-cols-3">
            <NavigationCard
              number="01"
              title="Log restock order"
              description="Record delivered stock"
              onClick={() => navigate("restock")}
            />
            <NavigationCard
              number="02"
              title="View stock"
              description="Browse and edit inventory"
              onClick={() => navigate("stock", "categories")}
            />
            <NavigationCard
              number="03"
              title="View suppliers"
              description="Manage suppliers and delivery"
              onClick={() => navigate("suppliers")}
            />
          </div>
        ) : null}

        {view === "restock" ? (
          <RestockPanel
            categories={categories}
            items={items}
            lines={lines}
            setLines={setLines}
            busy={busy}
            onAddProduct={openProductDialog}
            onSave={async () => {
              const data = await post({
                action: "restock",
                lines: lines.filter((line) => line.itemId),
              });
              if (data) {
                setLines(
                  categories.map((category) => ({
                    category,
                    itemId: "",
                    name: "",
                    quantity: 1,
                  })),
                );
                navigate("home");
                await load();
              }
            }}
          />
        ) : null}

        {view === "stock" && stockStage === "categories" ? (
          <SelectionMenu
            title="Select stock category"
            description="Choose a category to view its stock."
            options={[
              {
                id: "all",
                label: "All stock",
                count: items.length,
                onClick: () => navigate("stock", "list", "all"),
              },
              ...categoryGroups.map((group) => ({
                id: group.id,
                label: group.label,
                count: items.filter((item) =>
                  group.categories.includes(item.category),
                ).length,
                onClick: () =>
                  navigate(
                    "stock",
                    group.categories.length > 1 ? "subcategories" : "list",
                    group.id,
                  ),
              })),
            ]}
          />
        ) : null}

        {view === "stock" && stockStage === "subcategories" && activeGroup ? (
          <SelectionMenu
            title={activeGroup.label}
            description="Select a subcategory to open its stock spreadsheet."
            options={[
              {
                id: `all-${activeGroup.id}`,
                label: `All ${activeGroup.label.toLowerCase()}`,
                count: items.filter((item) =>
                  activeGroup.categories.includes(item.category),
                ).length,
                onClick: () => navigate("stock", "list", activeGroup.id),
              },
              ...activeGroup.categories.map((category) => ({
                id: category,
                label: labels[category] ?? category,
                count: items.filter((item) => item.category === category)
                  .length,
                onClick: () =>
                  navigate("stock", "list", activeGroup.id, category),
              })),
            ]}
          />
        ) : null}

        {view === "stock" && stockStage === "list" ? (
          <section className="mt-7 rounded-2xl border bg-white shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">
              <div>
                <h2 className="text-xl font-extrabold">{stockTitle}</h2>
                <p className="mt-1 text-sm text-slate-500">
                  {visible.length} product{visible.length === 1 ? "" : "s"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    openProductDialog(
                      selectedSubcategory ||
                        activeGroup?.categories[0] ||
                        categories[0] ||
                        "key_blank",
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl border px-4 py-3 font-bold"
                >
                  Add product
                </button>
                <button
                  type="button"
                  onClick={() =>
                    editingStock ? void saveStock() : setEditingStock(true)
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 font-bold text-white"
                >
                  {editingStock ? "Save changes" : "Edit stock"}
                </button>
              </div>
            </div>
            <div className="border-b bg-slate-100 px-4">
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search product, SKU or supplier"
                className="w-full bg-transparent py-3 outline-none"
              />
            </div>
            <div className="overflow-x-auto">
              <table className="admin-stock-table w-full min-w-[1250px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="p-3">Category</th>
                    <th className="p-3">Product / part number</th>
                    <th className="p-3">Buy product</th>
                    <th className="p-3">Compatible generations</th>
                    <th className="p-3">Battery</th>
                    <th className="p-3">SKU</th>
                    <th className="p-3">In stock</th>
                    <th className="p-3">Suppliers</th>
                    <th className="p-3">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((item) => (
                    <StockRow
                      key={item.id}
                      item={item}
                      editing={editingStock}
                      categories={categories}
                      suppliers={suppliers}
                      catalogue={catalogue}
                      batteries={items.filter((entry) => entry.category === "battery" && entry.active)}
                      links={itemSuppliers.filter(
                        (link) => link.stockItemId === item.id,
                      )}
                      compatibleVehicleIds={itemCompatibilities
                        .filter((link) => link.stockItemId === item.id)
                        .map((link) => link.vehicleGenerationId)}
                      onUpdate={(patch) => updateItem(item.id, patch)}
                      onCompatibilityChange={(vehicleIds) =>
                        updateItemCompatibilities(item.id, vehicleIds)
                      }
                      onToggleSupplier={(supplierId, checked) =>
                        toggleItemSupplier(item.id, supplierId, checked)
                      }
                    />
                  ))}
                </tbody>
              </table>
              {!visible.length ? (
                <p className="p-8 text-center text-sm text-slate-500">
                  No products in this category.
                </p>
              ) : null}
            </div>
          </section>
        ) : null}

        {view === "suppliers" ? (
          <section
            id="suppliers"
            className="mt-7 rounded-2xl border bg-white p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-extrabold">Suppliers</h2>
              <button
                type="button"
                onClick={() =>
                  editingSuppliers
                    ? void saveSuppliers()
                    : setEditingSuppliers(true)
                }
                className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 font-bold text-white"
              >
                  {editingSuppliers ? "Save changes" : "Edit suppliers"}
              </button>
            </div>
            <SupplierSection
              title="Stock suppliers"
              buttonLabel="Add stock supplier"
              suppliers={suppliers.filter(
                (supplier) => supplier.category === "equipment",
              )}
              methods={shippingMethods}
              supplierShipping={supplierShipping}
              editing={editingSuppliers}
              busy={busy}
              onAdd={() => openSupplierDialog("equipment")}
              onUpdate={updateSupplier}
              onToggleMethod={toggleSupplierMethod}
              onUpdateMethod={updateSupplierMethod}
              onAddShippingMethod={addShippingMethodToSupplier}
            />
            <SupplierSection
              title="PIN suppliers"
              buttonLabel="Add PIN supplier"
              suppliers={suppliers.filter(
                (supplier) => supplier.category === "pin",
              )}
              methods={shippingMethods}
              supplierShipping={supplierShipping}
              editing={editingSuppliers}
              busy={busy}
              onAdd={() => openSupplierDialog("pin")}
              onUpdate={updateSupplier}
              onToggleMethod={toggleSupplierMethod}
              onUpdateMethod={updateSupplierMethod}
              onAddShippingMethod={addShippingMethodToSupplier}
            />
          </section>
        ) : null}

        <ProductDialog
          open={addingProduct}
          onOpenChange={(open) => {
            setAddingProduct(open);
            if (!open) setProductTargetLine(null);
          }}
          product={newProduct}
          setProduct={setNewProduct}
          categories={categories}
          suppliers={suppliers}
          batteries={items.filter((item) => item.category === "battery" && item.active)}
          catalogue={catalogue}
          compatibleVehicleIds={newProductVehicleIds}
          setCompatibleVehicleIds={setNewProductVehicleIds}
          categoryLocked={productTargetLine !== null}
          busy={busy}
          onAdd={createProduct}
        />
        <SupplierDialog
          open={addingSupplier !== null}
          onOpenChange={(open) => {
            if (!open) setAddingSupplier(null);
          }}
          category={addingSupplier ?? "equipment"}
          supplier={newSupplier}
          setSupplier={setNewSupplier}
          methods={shippingMethods}
          selectedMethods={selectedSupplierMethods}
          setSelectedMethods={setSelectedSupplierMethods}
          newMethods={newShippingMethods}
          setNewMethods={setNewShippingMethods}
          busy={busy}
          onAdd={createSupplier}
        />
      </section>
    </main>
  );
}

function NavigationCard({
  number,
  title,
  description,
  onClick,
}: {
  number: string;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group grid min-h-28 grid-cols-[3rem_minmax(0,1fr)] overflow-hidden rounded-2xl border bg-white text-left shadow-sm transition hover:border-blue-400 hover:shadow-md"
    >
      <span className="flex items-center justify-center bg-[#111820] text-sm font-extrabold text-[#70adff]">{number}</span>
      <span className="flex min-w-0 flex-col justify-center p-4"><span className="block text-lg font-extrabold">{title}</span><span className="mt-1 block text-sm text-slate-600">{description}</span></span>
    </button>
  );
}
function SelectionMenu({
  title,
  description,
  options,
}: {
  title: string;
  description: string;
  options: Array<{
    id: string;
    label: string;
    count: number;
    onClick: () => void;
  }>;
}) {
  return (
    <section className="mt-7 overflow-hidden rounded-2xl border bg-white shadow-sm">
      <div className="border-b p-5">
        <h2 className="text-xl font-extrabold">{title}</h2>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>
      <div className="divide-y">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={option.onClick}
            className="flex min-h-16 w-full items-center justify-between gap-4 border-l-4 border-l-transparent px-4 py-4 text-left transition hover:border-l-[#1677FF] hover:bg-blue-50 focus-visible:border-l-[#1677FF] focus-visible:bg-blue-50 focus-visible:outline-none sm:px-5"
          >
            <span className="font-bold text-slate-900">{option.label}</span>
            <span className="flex items-center gap-3">
              <span className="text-sm font-semibold text-slate-500">
                {option.count} product{option.count === 1 ? "" : "s"}
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

function StockRow({
  item,
  editing,
  categories,
  suppliers,
  batteries,
  catalogue,
  links,
  compatibleVehicleIds,
  onUpdate,
  onCompatibilityChange,
  onToggleSupplier,
}: {
  item: Item;
  editing: boolean;
  categories: string[];
  suppliers: Supplier[];
  batteries: Item[];
  catalogue: VehicleCatalogueOption[];
  links: ItemSupplier[];
  compatibleVehicleIds: string[];
  onUpdate: (patch: Partial<Item>) => void;
  onCompatibilityChange: (vehicleIds: string[]) => void;
  onToggleSupplier: (supplierId: string, checked: boolean) => void;
}) {
  const [showCompatibilitySearch, setShowCompatibilitySearch] = useState(false);
  const compatibleVehicles = compatibleVehicleIds
    .map((id) => catalogue.find((vehicle) => vehicle.id === id))
    .filter((vehicle): vehicle is VehicleCatalogueOption => Boolean(vehicle));
  return (
    <tr className="border-t">
      {editing ? (
        <>
          <td className="p-2">
            <select
              value={item.category}
              onChange={(event) => onUpdate({ category: event.target.value })}
              className="w-full rounded border p-2"
            >
              {categories.map((category) => (
                <option key={category} value={category}>
                  {labels[category]}
                </option>
              ))}
            </select>
          </td>
          <td className="p-2">
            <input
              value={item.name}
              onChange={(event) => onUpdate({ name: event.target.value })}
              placeholder={
                item.category === "key_remote_aftermarket" || item.category === "key_remote_oem"
                  ? "Part number"
                  : "Product name"
              }
              className="w-full rounded border p-2"
            />
          </td>
          <td className="p-2">
            <input
              type="url"
              value={item.purchaseUrl}
              onChange={(event) => onUpdate({ purchaseUrl: event.target.value })}
              placeholder="https://supplier.com/product"
              className="w-full min-w-56 rounded border p-2"
            />
          </td>
          <td className="min-w-80 p-2">
            {item.category === "key_remote_aftermarket" || item.category === "key_remote_oem" ? (
              <div>
                <button type="button" onClick={() => setShowCompatibilitySearch((current) => !current)} className="rounded-lg border border-[#1677FF] px-3 py-2 text-sm font-bold text-[#1677FF] hover:bg-blue-50">
                  {showCompatibilitySearch ? "Close compatible car search" : "Add compatible car"}
                </button>
                {!showCompatibilitySearch && compatibleVehicles.length ? <p className="mt-2 text-xs font-semibold text-slate-500">{compatibleVehicles.length} compatible {compatibleVehicles.length === 1 ? "car" : "cars"} saved</p> : null}
                {showCompatibilitySearch ? <div className="mt-3"><VehicleCompatibilityPicker
                  catalogue={catalogue}
                  value={compatibleVehicleIds}
                  onChange={onCompatibilityChange}
                  compact
                /></div> : null}
              </div>
            ) : (
              <span className="text-slate-400">—</span>
            )}
          </td>
          <td className="min-w-56 p-2">
            {remoteCategories.has(item.category) ? (
              <div className="space-y-2">
                <select
                  value={item.batteryRequirement === "none" || item.batteryRequirement === "included" ? item.batteryRequirement : item.batteryStockItemId ?? ""}
                  onChange={(event) => { if(event.target.value==="__add_battery"){window.open("/stock-control?addCategory=battery","_blank","noopener,noreferrer");return;} onUpdate(event.target.value === "none" || event.target.value === "included" ? { batteryRequirement: event.target.value, batteryStockItemId: null } : { batteryRequirement: event.target.value ? "stock_item" : "unconfigured", batteryStockItemId: event.target.value || null }); }}
                  className="w-full rounded border p-2"
                >
                  <option value="">Select battery</option>
                  {batteries.map((battery) => <option key={battery.id} value={battery.id}>{battery.name}</option>)}
                  <option value="included">Battery included</option>
                  <option value="none">No battery required</option>
                  <option value="__add_battery">+ Add new battery</option>
                </select>
              </div>
            ) : <span className="text-slate-400">—</span>}
          </td>
          <td className="p-3 font-mono font-bold text-slate-600">{item.sku}</td>
          <td className="p-2">
            <input
              type="number"
              min="0"
              value={item.quantityOnHand}
              onChange={(event) =>
                onUpdate({ quantityOnHand: Math.max(0, Math.floor(Number(event.target.value) || 0)) })
              }
              className="w-24 rounded border p-2"
            />
          </td>
          <td className="p-2">
            <div className="max-h-28 space-y-1 overflow-y-auto rounded border p-2">
              {suppliers
                .filter(
                  (supplier) =>
                    supplier.active && supplier.category === "equipment",
                )
                .map((supplier) => (
                  <label key={supplier.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={links.some(
                        (link) => link.supplierId === supplier.id,
                      )}
                      onChange={(event) =>
                        onToggleSupplier(supplier.id, event.target.checked)
                      }
                    />
                    <span>{supplier.name}</span>
                  </label>
                ))}
            </div>
          </td>
          <td className="p-2">
            <input
              value={item.notes}
              onChange={(event) => onUpdate({ notes: event.target.value })}
              className="w-full rounded border p-2"
            />
          </td>
        </>
      ) : (
        <>
          <td className="p-3 font-semibold text-slate-500">
            {labels[item.category] ?? item.category}
          </td>
          <td className="p-3 font-bold">{item.name}</td>
          <td className="p-3">
            {item.purchaseUrl ? (
              <a href={item.purchaseUrl} target="_blank" rel="noreferrer" className="font-semibold text-blue-700 underline">View listing</a>
            ) : <span className="text-slate-400">Not added</span>}
          </td>
          <td className="p-3 text-xs text-slate-600">
            {item.category === "key_remote_aftermarket" || item.category === "key_remote_oem"
              ? compatibleVehicles.length
                ? `${compatibleVehicles.length} generation${compatibleVehicles.length === 1 ? "" : "s"}`
                : "None saved"
              : "—"}
          </td>
          <td className="p-3 text-sm">
            {remoteCategories.has(item.category)
              ? item.batteryRequirement === "none"
                ? "No battery required"
                : item.batteryRequirement === "included"
                  ? "Battery included"
                : batteries.find((battery) => battery.id === item.batteryStockItemId)?.name ?? <span className="font-bold text-red-600">Battery not set</span>
              : "—"}
          </td>
          <td className="p-3 font-mono font-bold text-slate-600">{item.sku}</td>
          <td
            className={`p-3 text-lg font-extrabold ${item.quantityOnHand <= 0 ? "text-red-600" : ""}`}
          >
            {item.quantityOnHand}
          </td>
          <td className="p-3">
            {links.length
              ? links
                  .map(
                    (link) =>
                      suppliers.find(
                        (supplier) => supplier.id === link.supplierId,
                      )?.name,
                  )
                  .filter(Boolean)
                  .join(", ")
              : "Not assigned"}
          </td>
          <td className="p-3 text-slate-500">{item.notes || "—"}</td>
        </>
      )}
    </tr>
  );
}

function SupplierSection({
  title,
  buttonLabel,
  suppliers,
  methods,
  supplierShipping,
  editing,
  busy,
  onAdd,
  onUpdate,
  onToggleMethod,
  onUpdateMethod,
  onAddShippingMethod,
}: {
  title: string;
  buttonLabel: string;
  suppliers: Supplier[];
  methods: ShippingMethod[];
  supplierShipping: SupplierShipping[];
  editing: boolean;
  busy: boolean;
  onAdd: () => void;
  onUpdate: (id: string, patch: Partial<Supplier>) => void;
  onToggleMethod: (
    supplierId: string,
    methodId: string,
    checked: boolean,
  ) => void;
  onUpdateMethod: (
    supplierId: string,
    methodId: string,
    patch: Partial<SupplierShipping>,
  ) => void;
  onAddShippingMethod: (
    supplierId: string,
    method: Omit<NewShippingMethod, "key">,
  ) => Promise<boolean>;
}) {
  return (
    <section className="mt-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-extrabold">{title}</h3>
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold text-blue-700"
        >
          {buttonLabel}
        </button>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {suppliers.map((supplier) => (
          <SupplierCard
            key={supplier.id}
            supplier={supplier}
            methods={methods}
            links={supplierShipping.filter(
              (link) => link.supplierId === supplier.id,
            )}
            editing={editing}
            busy={busy}
            onUpdate={(patch) => onUpdate(supplier.id, patch)}
            onToggleMethod={(methodId, checked) =>
              onToggleMethod(supplier.id, methodId, checked)
            }
            onUpdateMethod={(methodId, patch) =>
              onUpdateMethod(supplier.id, methodId, patch)
            }
            onAddShippingMethod={(method) =>
              onAddShippingMethod(supplier.id, method)
            }
          />
        ))}
      </div>
      {!suppliers.length ? (
        <p className="rounded-xl border border-dashed p-5 text-sm text-slate-500">
          No {title.toLowerCase()} added yet.
        </p>
      ) : null}
    </section>
  );
}

function SupplierCard({
  supplier,
  methods,
  links,
  editing,
  busy,
  onUpdate,
  onToggleMethod,
  onUpdateMethod,
  onAddShippingMethod,
}: {
  supplier: Supplier;
  methods: ShippingMethod[];
  links: SupplierShipping[];
  editing: boolean;
  busy: boolean;
  onUpdate: (patch: Partial<Supplier>) => void;
  onToggleMethod: (methodId: string, checked: boolean) => void;
  onUpdateMethod: (methodId: string, patch: Partial<SupplierShipping>) => void;
  onAddShippingMethod: (
    method: Omit<NewShippingMethod, "key">,
  ) => Promise<boolean>;
}) {
  const [addingMethod, setAddingMethod] = useState(false);
  const [method, setMethod] = useState<Omit<NewShippingMethod, "key">>({
    name: "",
    deliveryBusinessDays: 1,
    arrivalTime: "08:00",
    cutoffTime: "15:30",
  });
  const shownMethods = editing
    ? methods.filter((method) => method.active)
    : methods.filter((method) =>
        links.some((link) => link.shippingMethodId === method.id),
      );
  async function addMethod() {
    if (!method.name.trim()) return;
    if (await onAddShippingMethod({ ...method, name: method.name.trim() })) {
      setAddingMethod(false);
      setMethod({
        name: "",
        deliveryBusinessDays: 1,
        arrivalTime: "08:00",
        cutoffTime: "15:30",
      });
    }
  }
  return (
    <article className="rounded-2xl border p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <input
            disabled={!editing}
            value={supplier.name}
            onChange={(event) => onUpdate({ name: event.target.value })}
            className="w-full rounded-lg border px-3 py-2 font-extrabold disabled:border-transparent disabled:bg-white"
          />
          <div className="mt-2 flex items-center gap-2">
            <input
              disabled={!editing}
              type="url"
              value={supplier.url}
              onChange={(event) => onUpdate({ url: event.target.value })}
              className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm disabled:bg-slate-50"
            />
            {supplier.url ? (
              <a
                href={supplier.url}
                target="_blank"
                rel="noreferrer"
                aria-label={`Open ${supplier.name}`}
                className="rounded-lg border p-2 text-[#1677FF]"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            ) : null}
          </div>
        </div>
        {editing ? (
          <label className="text-xs font-bold">
            Active
            <input
              type="checkbox"
              checked={supplier.active}
              onChange={(event) => onUpdate({ active: event.target.checked })}
              className="ml-2"
            />
          </label>
        ) : null}
      </div>
      <div className="mt-4">
        <div className="flex items-center justify-between gap-3">
          <h4 className="text-sm font-extrabold">Shipping methods</h4>
          {editing && !addingMethod ? (
            <button
              type="button"
              onClick={() => setAddingMethod(true)}
              className="inline-flex items-center gap-1 text-sm font-bold text-blue-700"
            >
              Add new shipping method
            </button>
          ) : null}
        </div>
        <div className="mt-2 space-y-2">
          {shownMethods.map((method) => {
            const link = links.find(
              (row) => row.shippingMethodId === method.id,
            );
            return (
              <div
                key={method.id}
                className={`grid items-center gap-2 rounded-xl border p-3 ${editing ? "grid-cols-[auto_minmax(0,1fr)_7.5rem]" : "grid-cols-[minmax(0,1fr)_7.5rem]"}`}
              >
                {editing ? (
                  <input
                    type="checkbox"
                    checked={Boolean(link)}
                    onChange={(event) =>
                      onToggleMethod(method.id, event.target.checked)
                    }
                  />
                ) : null}
                <div>
                  <p className="text-sm font-bold">{method.name}</p>
                  <p className="text-xs text-slate-500">
                    {method.deliveryBusinessDays === 0
                      ? "Same business day"
                      : method.deliveryBusinessDays === 1
                        ? "Next business day"
                        : `${method.deliveryBusinessDays} business days`}{" "}
                    · arrives before {method.arrivalTime}
                  </p>
                </div>
                {link ? (
                  <label className="text-xs font-bold">
                    Order before
                    <input
                      disabled={!editing}
                      type="time"
                      value={link.cutoffTime}
                      onChange={(event) =>
                        onUpdateMethod(method.id, {
                          cutoffTime: event.target.value,
                        })
                      }
                      className="mt-1 h-9 w-full rounded-lg border px-2 text-sm disabled:bg-slate-50"
                    />
                  </label>
                ) : (
                  <span className="text-xs text-slate-400">Not selected</span>
                )}
              </div>
            );
          })}
          {!shownMethods.length ? (
            <p className="text-sm text-slate-500">
              No shipping methods assigned.
            </p>
          ) : null}
        </div>
        {editing && addingMethod ? (
          <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50/50 p-3">
            <div className="grid gap-2 sm:grid-cols-2">
              <label className="text-xs font-bold sm:col-span-2">
                Method name
                <input
                  value={method.name}
                  onChange={(event) =>
                    setMethod((current) => ({
                      ...current,
                      name: event.target.value,
                    }))
                  }
                  placeholder="e.g. Saturday before 12"
                  className="mt-1 h-10 w-full rounded-lg border bg-white px-3 text-sm"
                />
              </label>
              <label className="text-xs font-bold">
                Business days
                <input
                  type="number"
                  min="0"
                  max="30"
                  value={method.deliveryBusinessDays}
                  onChange={(event) =>
                    setMethod((current) => ({
                      ...current,
                      deliveryBusinessDays: Number(event.target.value),
                    }))
                  }
                  className="mt-1 h-10 w-full rounded-lg border bg-white px-3 text-sm"
                />
              </label>
              <label className="text-xs font-bold">
                Arrives before
                <input
                  type="time"
                  value={method.arrivalTime}
                  onChange={(event) =>
                    setMethod((current) => ({
                      ...current,
                      arrivalTime: event.target.value,
                    }))
                  }
                  className="mt-1 h-10 w-full rounded-lg border bg-white px-3 text-sm"
                />
              </label>
              <label className="text-xs font-bold">
                Order before
                <input
                  type="time"
                  value={method.cutoffTime}
                  onChange={(event) =>
                    setMethod((current) => ({
                      ...current,
                      cutoffTime: event.target.value,
                    }))
                  }
                  className="mt-1 h-10 w-full rounded-lg border bg-white px-3 text-sm"
                />
              </label>
            </div>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={busy || !method.name.trim()}
                onClick={() => void addMethod()}
                className="rounded-lg bg-[#1677FF] px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
              >
                Add method
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setAddingMethod(false)}
                className="rounded-lg border bg-white px-4 py-2 text-sm font-bold"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </article>
  );
}

function RestockPanel({
  categories,
  items,
  lines,
  setLines,
  busy,
  onAddProduct,
  onSave,
}: {
  categories: string[];
  items: Item[];
  lines: RestockLine[];
  setLines: React.Dispatch<React.SetStateAction<RestockLine[]>>;
  busy: boolean;
  onAddProduct: (category: string, targetLine: number) => void;
  onSave: () => void;
}) {
  return (
    <section className="mt-7 rounded-2xl border border-blue-200 bg-white p-5 shadow-sm">
      <h2 className="text-xl font-extrabold">Log restock order</h2>
      <div className="mt-5 grid gap-4 md:grid-cols-2">
        {categories.map((category) => (
          <div key={category} className="rounded-xl border p-4">
            <h3 className="font-extrabold">{labels[category] ?? category}</h3>
            {lines.map((line, index) =>
              line.category === category ? (
                <div key={index} className="mt-3 flex gap-2">
                  <select
                    value={line.itemId}
                    onChange={(event) => {
                      if (event.target.value === "__add") {
                        onAddProduct(category, index);
                        return;
                      }
                      const item = items.find(
                        (entry) => entry.id === event.target.value,
                      );
                      setLines((current) =>
                        current.map((entry, n) =>
                          n === index
                            ? {
                                ...entry,
                                itemId: event.target.value,
                                name: item?.name ?? "",
                              }
                            : entry,
                        ),
                      );
                    }}
                    className="min-w-0 flex-1 rounded-lg border px-3 py-2"
                  >
                    <option value="">Select product</option>
                    {items
                      .filter((item) => item.category === category)
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name}
                        </option>
                      ))}
                    <option value="__add">+ Add new product</option>
                  </select>
                  <input
                    aria-label="Quantity received"
                    type="number"
                    min="1"
                    value={line.quantity}
                    onChange={(event) =>
                      setLines((current) =>
                        current.map((entry, n) =>
                          n === index
                            ? { ...entry, quantity: Number(event.target.value) }
                            : entry,
                        ),
                      )
                    }
                    className="w-20 rounded-lg border px-3 py-2"
                  />
                </div>
              ) : null,
            )}
            <button
              type="button"
              onClick={() =>
                setLines((current) => [
                  ...current,
                  { category, itemId: "", name: "", quantity: 1 },
                ])
              }
              className="mt-3 inline-flex items-center gap-1 text-sm font-bold text-[#1677FF]"
            >
              Add another
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        disabled={busy}
        onClick={onSave}
        className="mt-5 rounded-xl bg-[#1677FF] px-5 py-3 font-bold text-white"
      >
        Save restock
      </button>
    </section>
  );
}

function ModalShell({
  open,
  onClose,
  title,
  description,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose, open]);
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
      >
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1 text-slate-500 hover:bg-slate-100"
        >
          <X className="h-5 w-5" />
        </button>
        <h2 className="pr-10 text-xl font-extrabold">{title}</h2>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
        <div className="mt-5">{children}</div>
      </section>
    </div>
  );
}

function ProductDialog({
  open,
  onOpenChange,
  product,
  setProduct,
  categories,
  suppliers,
  batteries,
  catalogue,
  compatibleVehicleIds,
  setCompatibleVehicleIds,
  categoryLocked,
  busy,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  product: { category: string; name: string; purchaseUrl: string; supplierIds: string[]; batterySelection: string };
  setProduct: React.Dispatch<
    React.SetStateAction<{
      category: string;
      name: string;
      purchaseUrl: string;
      supplierIds: string[];
      batterySelection: string;
    }>
  >;
  categories: string[];
  suppliers: Supplier[];
  batteries: Item[];
  catalogue: VehicleCatalogueOption[];
  compatibleVehicleIds: string[];
  setCompatibleVehicleIds: React.Dispatch<React.SetStateAction<string[]>>;
  categoryLocked: boolean;
  busy: boolean;
  onAdd: () => void;
}) {
  const stockSuppliers = suppliers.filter(
    (supplier) => supplier.active && supplier.category === "equipment",
  );
  return (
    <ModalShell
      open={open}
      onClose={() => onOpenChange(false)}
      title="Add product"
      description="Its SKU is assigned automatically and cannot be changed."
    >
      <div className="space-y-4">
        <label className="block text-sm font-bold">
          Category
          <select
            disabled={categoryLocked}
            value={product.category}
            onChange={(event) => {
              setProduct((current) => ({
                ...current,
                category: event.target.value,
              }));
              setCompatibleVehicleIds([]);
            }}
            className="mt-1 h-11 w-full rounded-xl border bg-white px-3 disabled:bg-slate-100"
          >
            {categories.map((category) => (
              <option key={category} value={category}>
                {labels[category] ?? category}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-bold">
          Product listing URL <span className="font-normal text-slate-500">(optional)</span>
          <input
            type="url"
            value={product.purchaseUrl}
            onChange={(event) => setProduct((current) => ({ ...current, purchaseUrl: event.target.value }))}
            placeholder="https://supplier.com/product"
            className="mt-1 h-11 w-full rounded-xl border px-3 font-normal"
          />
        </label>
        <label className="block text-sm font-bold">
          Product name or part number
          <input
            value={product.name}
            onChange={(event) =>
              setProduct((current) => ({
                ...current,
                name: event.target.value,
              }))
            }
            className="mt-1 h-11 w-full rounded-xl border px-3"
          />
        </label>
        {remoteCategories.has(product.category) ? (
          <label className="block text-sm font-bold">
            Battery <span className="text-red-600">*</span>
            <select value={product.batterySelection} onChange={(event) => { if(event.target.value==="__add_battery"){window.open("/stock-control?addCategory=battery","_blank","noopener,noreferrer");return;} setProduct((current) => ({ ...current, batterySelection: event.target.value })); }} className="mt-1 h-11 w-full rounded-xl border bg-white px-3">
              <option value="">Select battery</option>
              {batteries.map((battery) => <option key={battery.id} value={battery.id}>{battery.name} · {battery.quantityOnHand} in stock</option>)}
              <option value="included">Battery included</option>
              <option value="none">No battery required</option>
              <option value="__add_battery">+ Add new battery</option>
            </select>
          </label>
        ) : null}
        <div>
          <p className="text-sm font-bold">Possible suppliers</p>
          <div className="mt-2 max-h-32 space-y-1 overflow-y-auto rounded-xl border p-3">
            {stockSuppliers.map((supplier) => (
              <label
                key={supplier.id}
                className="flex items-center gap-2 text-sm"
              >
                <input
                  type="checkbox"
                  checked={product.supplierIds.includes(supplier.id)}
                  onChange={(event) =>
                    setProduct((current) => ({
                      ...current,
                      supplierIds: event.target.checked
                        ? [...current.supplierIds, supplier.id]
                        : current.supplierIds.filter(
                            (id) => id !== supplier.id,
                          ),
                    }))
                  }
                />
                {supplier.name}
              </label>
            ))}
            {!stockSuppliers.length ? (
              <p className="text-sm text-slate-500">
                No stock suppliers added yet.
              </p>
            ) : null}
          </div>
        </div>
        {product.category === "key_remote_aftermarket" || product.category === "key_remote_oem" ? (
          <div>
            <p className="mb-2 text-sm font-bold">
              Compatible vehicle generations
            </p>
            <VehicleCompatibilityPicker
              catalogue={catalogue}
              value={compatibleVehicleIds}
              onChange={setCompatibleVehicleIds}
            />
          </div>
        ) : null}
        <button
          type="button"
          disabled={
            busy ||
            !product.name.trim() ||
            (remoteCategories.has(product.category) && !product.batterySelection) ||
            ((product.category === "key_remote_aftermarket" || product.category === "key_remote_oem") &&
              !compatibleVehicleIds.length)
          }
          onClick={onAdd}
          className="w-full rounded-xl bg-[#1677FF] px-5 py-3 font-bold text-white disabled:opacity-40"
        >
          Add product
        </button>
      </div>
    </ModalShell>
  );
}

function SupplierDialog({
  open,
  onOpenChange,
  category,
  supplier,
  setSupplier,
  methods,
  selectedMethods,
  setSelectedMethods,
  newMethods,
  setNewMethods,
  busy,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category: "equipment" | "pin";
  supplier: { name: string; url: string };
  setSupplier: React.Dispatch<
    React.SetStateAction<{ name: string; url: string }>
  >;
  methods: ShippingMethod[];
  selectedMethods: Record<string, string>;
  setSelectedMethods: React.Dispatch<
    React.SetStateAction<Record<string, string>>
  >;
  newMethods: NewShippingMethod[];
  setNewMethods: React.Dispatch<React.SetStateAction<NewShippingMethod[]>>;
  busy: boolean;
  onAdd: () => void;
}) {
  return (
    <ModalShell
      open={open}
      onClose={() => onOpenChange(false)}
      title={`Add ${category === "equipment" ? "stock" : "PIN"} supplier`}
      description="Enter the supplier and assign every shipping method it offers."
    >
      <div className="space-y-4">
        <label className="block text-sm font-bold">
          Supplier name
          <input
            value={supplier.name}
            onChange={(event) =>
              setSupplier((current) => ({
                ...current,
                name: event.target.value,
              }))
            }
            className="mt-1 h-11 w-full rounded-xl border px-3"
          />
        </label>
        <label className="block text-sm font-bold">
          Website URL
          <input
            type="url"
            value={supplier.url}
            onChange={(event) =>
              setSupplier((current) => ({
                ...current,
                url: event.target.value,
              }))
            }
            placeholder="https://supplier.co.uk"
            className="mt-1 h-11 w-full rounded-xl border px-3"
          />
        </label>
        <div>
          <p className="text-sm font-bold">Existing shipping methods</p>
          <div className="mt-2 space-y-2">
            {methods
              .filter((method) => method.active)
              .map((method) => {
                const selected = Object.hasOwn(selectedMethods, method.id);
                return (
                  <div
                    key={method.id}
                    className="grid grid-cols-[auto_1fr_130px] items-center gap-2 rounded-xl border p-3"
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={(event) =>
                        setSelectedMethods((current) => {
                          const next = { ...current };
                          if (event.target.checked) next[method.id] = "15:30";
                          else delete next[method.id];
                          return next;
                        })
                      }
                    />
                    <div>
                      <p className="text-sm font-bold">{method.name}</p>
                      <p className="text-xs text-slate-500">
                        {method.deliveryBusinessDays} business day
                        {method.deliveryBusinessDays === 1 ? "" : "s"} · by{" "}
                        {method.arrivalTime}
                      </p>
                    </div>
                    {selected ? (
                      <label className="text-xs font-bold">
                        Order before
                        <input
                          type="time"
                          value={selectedMethods[method.id]}
                          onChange={(event) =>
                            setSelectedMethods((current) => ({
                              ...current,
                              [method.id]: event.target.value,
                            }))
                          }
                          className="mt-1 h-9 w-full rounded-lg border px-2"
                        />
                      </label>
                    ) : null}
                  </div>
                );
              })}
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold">New shipping methods</p>
            <button
              type="button"
              onClick={() =>
                setNewMethods((current) => [
                  ...current,
                  {
                    key: crypto.randomUUID(),
                    name: "",
                    deliveryBusinessDays: 1,
                    arrivalTime: "08:00",
                    cutoffTime: "15:30",
                  },
                ])
              }
              className="inline-flex items-center gap-1 text-sm font-bold text-blue-700"
            >
              Add new option
            </button>
          </div>
          <div className="mt-2 space-y-3">
            {newMethods.map((method) => (
              <div key={method.key} className="rounded-xl border p-3">
                <div className="flex justify-end">
                  <button
                    type="button"
                    aria-label="Remove shipping method"
                    onClick={() =>
                      setNewMethods((current) =>
                        current.filter((entry) => entry.key !== method.key),
                      )
                    }
                    className="text-red-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className="text-xs font-bold sm:col-span-2">
                    Method name
                    <input
                      value={method.name}
                      onChange={(event) =>
                        setNewMethods((current) =>
                          current.map((entry) =>
                            entry.key === method.key
                              ? { ...entry, name: event.target.value }
                              : entry,
                          ),
                        )
                      }
                      className="mt-1 h-10 w-full rounded-lg border px-3 text-sm"
                    />
                  </label>
                  <label className="text-xs font-bold">
                    Business days
                    <input
                      type="number"
                      min="0"
                      max="30"
                      value={method.deliveryBusinessDays}
                      onChange={(event) =>
                        setNewMethods((current) =>
                          current.map((entry) =>
                            entry.key === method.key
                              ? {
                                  ...entry,
                                  deliveryBusinessDays: Number(
                                    event.target.value,
                                  ),
                                }
                              : entry,
                          ),
                        )
                      }
                      className="mt-1 h-10 w-full rounded-lg border px-3 text-sm"
                    />
                  </label>
                  <label className="text-xs font-bold">
                    Arrives before
                    <input
                      type="time"
                      value={method.arrivalTime}
                      onChange={(event) =>
                        setNewMethods((current) =>
                          current.map((entry) =>
                            entry.key === method.key
                              ? { ...entry, arrivalTime: event.target.value }
                              : entry,
                          ),
                        )
                      }
                      className="mt-1 h-10 w-full rounded-lg border px-3 text-sm"
                    />
                  </label>
                  <label className="text-xs font-bold">
                    Order before
                    <input
                      type="time"
                      value={method.cutoffTime}
                      onChange={(event) =>
                        setNewMethods((current) =>
                          current.map((entry) =>
                            entry.key === method.key
                              ? { ...entry, cutoffTime: event.target.value }
                              : entry,
                          ),
                        )
                      }
                      className="mt-1 h-10 w-full rounded-lg border px-3 text-sm"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>
        <button
          type="button"
          disabled={busy || !supplier.name.trim() || !supplier.url.trim()}
          onClick={onAdd}
          className="w-full rounded-xl bg-[#1677FF] px-5 py-3 font-bold text-white disabled:opacity-40"
        >
          Add supplier
        </button>
      </div>
    </ModalShell>
  );
}
