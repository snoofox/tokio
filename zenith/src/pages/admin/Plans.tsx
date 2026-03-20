import { useState } from "react";
import { useAdminResource, useAdminFilters } from "@/hooks/use-admin";
import { AdminCrudPage, FieldConfig } from "@/components/AdminCrudPage";
import useSWR from "swr";
import { fetcher } from "@/lib/api";

interface Plan {
  ID: number;
  Name: string;
  Price: number;
  Currency: string;
  Interval: string;
  Active: boolean;
  IsDefault: boolean;
  [key: string]: unknown;
}

interface Region {
  Code: string;
}

const Plans = () => {
  const [page, setPage] = useState(1);
  const { filters: filterValues, setFilter, clearFilters } = useAdminFilters();
  const { data, pagination, isLoading, create, update, remove } = useAdminResource<Plan>("subscription-plans", page, filterValues);

  const { data: regionsData } = useSWR<{ regions: Region[] }>("/admin/regions", fetcher);
  const regions = regionsData?.regions || [];

  const columns = [
    { key: "ID", label: "ID" },
    { key: "Name", label: "Name" },
    { key: "Price", label: "Price", render: (p: Plan) => `${p.Currency || 'USD'} ${p.Price ?? 0}` },
    { key: "Interval", label: "Interval" },
    { key: "IsDefault", label: "Default", render: (p: Plan) => (
      <span className={p.IsDefault ? "text-primary font-bold" : "text-muted-foreground"}>
        {p.IsDefault ? "Yes" : "No"}
      </span>
    )},
    { key: "Active", label: "Status", render: (p: Plan) => (
      <span className={p.Active ? "text-green-600" : "text-muted-foreground"}>
        {p.Active ? "Active" : "Inactive"}
      </span>
    )},
  ];

  const fields: FieldConfig[] = [
    { key: "name", label: "Name", dataKey: "Name" },
    { key: "price", label: "Price", dataKey: "Price", type: "number" },
    { 
      key: "currency", 
      label: "Currency", 
      dataKey: "Currency",
      type: "select",
      options: regions.length > 0 
        ? regions.map(r => ({ label: r.Code, value: r.Code }))
        : [{ label: "USD", value: "USD" }, { label: "INR", value: "INR" }]
    },
    { 
      key: "interval", 
      label: "Interval", 
      dataKey: "Interval",
      type: "select",
      options: [
        { label: "Monthly", value: "month" },
        { label: "Yearly", value: "year" }
      ]
    },
    { key: "description", label: "Description", dataKey: "Description", textarea: true, required: false },
    { key: "appleId", label: "Apple Product ID", dataKey: "AppleID", required: false },
    { key: "googleId", label: "Google Product ID", dataKey: "GoogleID", required: false },
    { key: "isDefault", label: "Set as Default", dataKey: "IsDefault", type: "boolean" },
    { key: "active", label: "Active", dataKey: "Active", type: "boolean" },
  ];

  const filters = [
    { key: "search", label: "Search", type: "text" as const },
    { key: "active", label: "Status", type: "select" as const, options: [
      { value: "true", label: "Active" },
      { value: "false", label: "Inactive" },
    ]},
  ];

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
