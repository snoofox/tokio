import { useState } from "react";
import { useAdminResource, useAdminFilters } from "@/hooks/use-admin";
import { AdminCrudPage } from "@/components/AdminCrudPage";

interface Plan {
  ID: number;
  Name: string;
  Price: number;
  Currency: string;
  Interval: string;
  Active: boolean;
  [key: string]: unknown;
}

const columns = [
  { key: "ID", label: "ID" },
  { key: "Name", label: "Name" },
  { key: "Price", label: "Price", render: (p: Plan) => `${p.Currency || 'USD'} ${p.Price ?? 0}` },
  { key: "Interval", label: "Interval" },
  { key: "Active", label: "Status", render: (p: Plan) => (
    <span className={p.Active ? "text-green-600" : "text-muted-foreground"}>
      {p.Active ? "Active" : "Inactive"}
    </span>
  )},
];

const fields = [
  { key: "name", label: "Name" },
  { key: "price", label: "Price", type: "number" },
  { key: "currency", label: "Currency" },
  { key: "interval", label: "Interval" },
];

const filters = [
  { key: "search", label: "Search", type: "text" as const },
  { key: "active", label: "Status", type: "select" as const, options: [
    { value: "true", label: "Active" },
    { value: "false", label: "Inactive" },
  ]},
];

const Plans = () => {
  const [page, setPage] = useState(1);
  const { filters: filterValues, setFilter, clearFilters } = useAdminFilters();
  const { data, pagination, isLoading, create, update, remove } = useAdminResource<Plan>("subscription-plans", page, filterValues);

  const handleFilterChange = (key: string, value: string) => {
    setFilter(key, value);
    setPage(1);
  };

  return (
    <AdminCrudPage
      title="Subscription Plans"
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

export default Plans;
