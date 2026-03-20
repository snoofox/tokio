import { useState } from "react";
import { useAdminResource, useAdminFilters } from "@/hooks/use-admin";
import { AdminCrudPage, Column, FieldConfig } from "@/components/AdminCrudPage";
import useSWR from "swr";
import { fetcher } from "@/lib/api";

interface PlanLimit {
  ID: number;
  PlanID: number;
  FeatureID: number;
  Limit: number;
  PlanName?: string;
  FeatureName?: string;
  [key: string]: unknown;
}

interface Plan {
  ID: number;
  Name: string;
}

interface Feature {
  ID: number;
  Name: string;
  ResetInterval: string;
}

const PlanLimits = () => {
  const [page, setPage] = useState(1);
  const { filters: filterValues, setFilter, clearFilters } = useAdminFilters();
  const { data, pagination, isLoading, create, update, remove } = useAdminResource<PlanLimit>("plan-feature-limits", page, filterValues);

  // Fetch plans and features for dropdowns
  const { data: plansData } = useSWR<{ plans: Plan[] }>("/admin/subscription-plans", fetcher);
  const { data: featuresData } = useSWR<{ features: Feature[] }>("/admin/features", fetcher);

  const plans = plansData?.plans || [];
  const features = featuresData?.features || [];

  const columns: Column<PlanLimit>[] = [
    { key: "ID", label: "ID" },
    { 
      key: "PlanID", 
      label: "Plan",
      render: (item) => {
        const plan = plans.find(p => p.ID === item.PlanID);
        return plan ? plan.Name : `Plan ${item.PlanID}`;
      }
    },
    { 
      key: "FeatureID", 
      label: "Feature",
      render: (item) => {
        const feature = features.find(f => f.ID === item.FeatureID);
        return feature ? feature.Name : `Feature ${item.FeatureID}`;
      }
    },
    { key: "Limit", label: "Limit" },
    { 
      key: "FeatureID", 
      label: "Reset Interval",
      render: (item) => {
        const feature = features.find(f => f.ID === item.FeatureID);
        return feature ? feature.ResetInterval : "—";
      }
    },
  ];

  const fields: FieldConfig[] = [
    { 
      key: "planId", 
      label: "Plan", 
      dataKey: "PlanID",
      type: "select",
      options: plans.map(p => ({ label: p.Name, value: p.ID }))
    },
    { 
      key: "featureId", 
      label: "Feature", 
      dataKey: "FeatureID",
      type: "select",
      options: features.map(f => ({ label: f.Name, value: f.ID }))
    },
    { key: "limit", label: "Limit", dataKey: "Limit", type: "number" },
  ];

  const filterConfigs = [
    { 
      key: "planId", 
      label: "Plan", 
      type: "select" as const,
      options: plans.map(p => ({ label: p.Name, value: String(p.ID) }))
    },
  ];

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
      filters={filterConfigs}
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
