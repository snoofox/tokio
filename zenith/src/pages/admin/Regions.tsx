import { useState } from "react";
import { useAdminResource, useAdminFilters } from "@/hooks/use-admin";
import { AdminCrudPage } from "@/components/AdminCrudPage";

interface Region {
  ID: number;
  Name: string;
  Code: string;
  CountryCode: string;
  [key: string]: unknown;
}

const columns = [
  { key: "ID", label: "ID" },
  { key: "Name", label: "Name" },
  { key: "Code", label: "Code" },
  { key: "CountryCode", label: "Country" },
];

const fields = [
  { key: "code", label: "Code", dataKey: "Code" },
  { key: "name", label: "Name", dataKey: "Name" },
  { key: "countryCode", label: "Country Code", dataKey: "CountryCode" },
];

const filters = [
  { key: "search", label: "Search", type: "text" as const },
];

const Regions = () => {
  const [page, setPage] = useState(1);
  const { filters: filterValues, setFilter, clearFilters } = useAdminFilters();
  const { data, pagination, isLoading, create, update, remove } = useAdminResource<Region>("regions", page, filterValues);

  const handleFilterChange = (key: string, value: string) => {
    setFilter(key, value);
    setPage(1);
  };

  return (
    <AdminCrudPage
      title="Regions"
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

export default Regions;
