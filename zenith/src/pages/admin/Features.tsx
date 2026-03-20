import { useState } from "react";
import { useAdminResource, useAdminFilters } from "@/hooks/use-admin";
import { AdminCrudPage } from "@/components/AdminCrudPage";

interface Feature {
  ID: number;
  Name: string;
  Key: string;
  Description: string;
  Active: boolean;
  ResetInterval: string;
  [key: string]: unknown;
}

const columns = [
  { key: "ID", label: "ID" },
  { key: "Name", label: "Name" },
  { key: "Key", label: "Key" },
  { key: "Description", label: "Description" },
  {
    key: "Active",
    label: "Status",
    render: (f: Feature) => {
      return (
        <span className={f.Active ? "text-green-600" : "text-muted-foreground"}>
          {f.Active ? "Active" : "Inactive"}
        </span>
      );
    },
  },
  { key: "ResetInterval", label: "Reset Interval" },
];

const fields = [
  { key: "key", label: "Key", dataKey: "Key" },
  { key: "name", label: "Name", dataKey: "Name" },
  { key: "description", label: "Description", dataKey: "Description", required: false },
  {
    key: "resetInterval",
    label: "Reset Interval",
    dataKey: "ResetInterval",
    type: "select",
    options: [
      { value: "daily", label: "Daily" },
      { value: "weekly", label: "Weekly" },
      { value: "monthly", label: "Monthly" },
      { value: "never", label: "Never" },
    ],
  },
  { key: "active", label: "Active", dataKey: "Active", type: "boolean" },
];

const filters = [
  { key: "search", label: "Search", type: "text" as const },
  {
    key: "active",
    label: "Status",
    type: "select" as const,
    options: [
      { value: "true", label: "Active" },
      { value: "false", label: "Inactive" },
    ],
  },
];

const Features = () => {
  const [page, setPage] = useState(1);
  const { filters: filterValues, setFilter, clearFilters } = useAdminFilters();
  const { data, pagination, isLoading, create, update, remove } =
    useAdminResource<Feature>("features", page, filterValues);

  const handleFilterChange = (key: string, value: string) => {
    setFilter(key, value);
    setPage(1);
  };

  return (
    <AdminCrudPage
      title="Features"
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

export default Features;
