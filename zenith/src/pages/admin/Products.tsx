import { useState } from "react";
import { useAdminResource, useAdminFilters } from "@/hooks/use-admin";
import { AdminCrudPage } from "@/components/AdminCrudPage";

interface Product {
  ID: number;
  URL: string;
  Title: string;
  Brand: string;
  Price: number;
  CompareAtPrice: number | null;
  Currency: string;
  Color: string;
  Fabric: string;
  Fit: string;
  Gender: string;
  Category: string;
  Desc: string;
  Caption: string;
  Tags: string[];
  Images: string[];
  Available: boolean;
  Store?: {
    Name: string;
    Domain: string;
  };
  [key: string]: unknown;
}

const fashionCategories = [
  "Tops",
  "Bottoms",
  "Dresses",
  "Outerwear",
  "Footwear",
  "Bags",
  "Jewellery",
  "Headwear",
  "Activewear",
  "Ethnicwear",
  "Innerwear",
  "Accessories",
];

const categoryOptions = fashionCategories.map(c => ({ value: c, label: c }));

const columns = [
  { key: "Title", label: "Title" },
  { key: "Store", label: "Store", render: (p: Product) => (
    <div className="text-xs">
      <div className="font-medium">{p.Store?.Name || "Unnamed"}</div>
      <div className="text-muted-foreground">{p.Store?.Domain || "—"}</div>
    </div>
  )},
  { key: "Brand", label: "Brand" },
  { key: "Price", label: "Price", render: (p: Product) => `${p.Currency || 'USD'} ${p.Price ?? 0}` },
  { key: "Category", label: "Category" },
  {
    key: "Caption", label: "Caption", render: (p: Product) => (
      <span className="max-w-[200px] truncate block" title={p.Caption || undefined}>
        {p.Caption || "—"}
      </span>
    )
  },
  { key: "Gender", label: "Gender" },
  {
    key: "Available", label: "Status", render: (p: Product) => (
      <span className={p.Available ? "text-green-600" : "text-muted-foreground"}>
        {p.Available ? "Available" : "Unavailable"}
      </span>
    )
  },
];

const fields = [
  { key: "url", label: "URL", dataKey: "URL", type: "url" },
  { key: "title", label: "Title", dataKey: "Title" },
  { key: "brand", label: "Brand", dataKey: "Brand" },
  { key: "price", label: "Price", dataKey: "Price", type: "number" },
  { key: "compare_at_price", label: "Compare-at Price", dataKey: "CompareAtPrice", type: "number", required: false },
  { key: "currency", label: "Currency", dataKey: "Currency" },
  { key: "color", label: "Color", dataKey: "Color", required: false },
  { key: "fabric", label: "Fabric", dataKey: "Fabric", required: false },
  { key: "fit", label: "Fit", dataKey: "Fit", required: false },
  {
    key: "gender", label: "Gender", dataKey: "Gender", required: false, type: "select" as const, options: [
      { value: "men", label: "Men" },
      { value: "women", label: "Women" },
      { value: "unisex", label: "Unisex" },
    ]
  },
  { key: "category", label: "Category", dataKey: "Category", required: false, type: "select" as const, options: categoryOptions },
  { key: "desc", label: "Description", dataKey: "Desc", textarea: true, required: false },
  { key: "caption", label: "Caption", dataKey: "Caption", textarea: true, required: false },
  { key: "tags", label: "Tags (JSON array)", dataKey: "Tags", textarea: true, required: false, json: true },
  { key: "images", label: "Images (JSON array)", dataKey: "Images", textarea: true, required: false, json: true },
  { key: "available", label: "Available", dataKey: "Available", type: "boolean" },
];

const filters = [
  { key: "search", label: "Search", type: "text" as const },
  {
    key: "gender", label: "Gender", type: "select" as const, options: [
      { value: "men", label: "Men" },
      { value: "women", label: "Women" },
      { value: "unisex", label: "Unisex" },
    ]
  },
  { key: "category", label: "Category", type: "select" as const, options: categoryOptions },
  {
    key: "available", label: "Status", type: "select" as const, options: [
      { value: "true", label: "Available" },
      { value: "false", label: "Unavailable" },
    ]
  },
  {
    key: "has_caption", label: "Caption", type: "select" as const, options: [
      { value: "true", label: "Has caption" },
      { value: "false", label: "No caption" },
    ]
  },
];

const Products = () => {
  const [page, setPage] = useState(1);
  const { filters: filterValues, setFilter, clearFilters } = useAdminFilters();
  const { data, pagination, isLoading, create, update, remove } = useAdminResource<Product>("products", page, filterValues);

  const handleFilterChange = (key: string, value: string) => {
    setFilter(key, value);
    setPage(1);
  };

  return (
    <AdminCrudPage
      title="Products"
      data={data}
      columns={columns}
      fields={fields}
      filters={filters}
      filterValues={filterValues}
      onFilterChange={handleFilterChange}
      onClearFilters={clearFilters}
      pagination={pagination}
      onPageChange={setPage}
      isLoading={isLoading}
      onCreate={create}
      onUpdate={update}
      onDelete={remove}
    />
  );
};

export default Products;
