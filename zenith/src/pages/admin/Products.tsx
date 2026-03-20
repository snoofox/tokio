import { useState } from "react";
import { useAdminResource, useAdminFilters } from "@/hooks/use-admin";
import { AdminCrudPage } from "@/components/AdminCrudPage";

interface Product {
  ID: number;
  URL: string;
  Title: string;
  Brand: string;
  Price: number;
  Currency: string;
  Color: string;
  Fabric: string;
  Fit: string;
  Gender: string;
  Category: string;
  Desc: string;
  Available: boolean;
  [key: string]: unknown;
}

const columns = [
  { key: "ID", label: "ID" },
  { key: "Title", label: "Title" },
  { key: "Brand", label: "Brand" },
  { key: "Price", label: "Price", render: (p: Product) => `${p.Currency || 'USD'} ${p.Price ?? 0}` },
  { key: "Category", label: "Category" },
  { key: "Gender", label: "Gender" },
  { key: "Available", label: "Status", render: (p: Product) => (
    <span className={p.Available ? "text-green-600" : "text-muted-foreground"}>
      {p.Available ? "Available" : "Unavailable"}
    </span>
  )},
];

const fields = [
  { key: "url", label: "URL", dataKey: "URL", type: "url" },
  { key: "title", label: "Title", dataKey: "Title" },
  { key: "brand", label: "Brand", dataKey: "Brand" },
  { key: "price", label: "Price", dataKey: "Price", type: "number" },
  { key: "currency", label: "Currency", dataKey: "Currency" },
  { key: "color", label: "Color", dataKey: "Color" },
  { key: "fabric", label: "Fabric", dataKey: "Fabric" },
  { key: "fit", label: "Fit", dataKey: "Fit" },
  { key: "gender", label: "Gender", dataKey: "Gender" },
  { key: "category", label: "Category", dataKey: "Category" },
  { key: "desc", label: "Description", dataKey: "Desc", textarea: true, required: false },
];

const filters = [
  { key: "search", label: "Search", type: "text" as const },
  { key: "gender", label: "Gender", type: "select" as const, options: [
    { value: "men", label: "Men" },
    { value: "women", label: "Women" },
    { value: "unisex", label: "Unisex" },
  ]},
  { key: "available", label: "Status", type: "select" as const, options: [
    { value: "true", label: "Available" },
    { value: "false", label: "Unavailable" },
  ]},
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
