import { useState } from "react";
import { useAdminResource, useAdminFilters } from "@/hooks/use-admin";
import { AdminCrudPage } from "@/components/AdminCrudPage";

interface PlanLimit {
  ID: number;
  PlanID: number;
  FeatureID: number;
  Limit: number;
  [key: string]: unknown;
}

const columns = [
  { key: "ID", label: "ID" },
  { key: "PlanID", label: "Plan" },
  { key: "FeatureID", label: "Feature" },
  { key: "Limit", label: "Limit" },
];

const fields = [
  { key: "planId", label: "Plan ID", type: "number" },
  { key: "featureId", label: "Feature ID", type: "number" },
  { key: "limit", label: "Limit", type: "number" },
];

const filters = [
  { key: "planId", label: "Plan ID", type: "text" as const },
];

const PlanLimits = () => {
  const [page, setPage] = useState(1);
  const { filters: filterValues, setFilter, clearFilters } = useAdminFilters();
  const { data, pagination, isLoading, create, update, remove } = useAdminResource<PlanLimit>("plan-feature-limits", page, filterValues);

  const handleFilterChange = (key: string, value: string) => {
    setFilter(key, value);
    setPage(1);
  };

  return (
    <AdminCrudPage
      title="Plan Feature Limits"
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

export default PlanLimits;
