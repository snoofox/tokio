import { useState } from "react";
import { useAdminResource, useAdminFilters } from "@/hooks/use-admin";
import { AdminCrudPage } from "@/components/AdminCrudPage";

interface Payment {
  ID: number;
  UserID: number;
  Amount: number;
  Currency: string;
  Status: string;
  Platform: string;
  CreatedAt: string;
  [key: string]: unknown;
}

const columns = [
  { key: "ID", label: "ID" },
  { key: "UserID", label: "User" },
  { key: "Amount", label: "Amount", render: (p: Payment) => `${p.Currency || 'USD'} ${p.Amount ?? 0}` },
  { key: "Status", label: "Status", render: (p: Payment) => (
    <span className={
      p.Status === "succeeded" ? "text-green-600" :
      p.Status === "failed" ? "text-red-600" : "text-yellow-600"
    }>
      {p.Status}
    </span>
  )},
  { key: "Platform", label: "Platform" },
  { key: "CreatedAt", label: "Date", render: (p: Payment) => 
    p.CreatedAt ? new Date(p.CreatedAt).toLocaleDateString() : "—"
  },
];

const filters = [
  { key: "userId", label: "User ID", type: "text" as const },
  { key: "status", label: "Status", type: "select" as const, options: [
    { value: "succeeded", label: "Succeeded" },
    { value: "failed", label: "Failed" },
    { value: "refunded", label: "Refunded" },
  ]},
];

const Payments = () => {
  const [page, setPage] = useState(1);
  const { filters: filterValues, setFilter, clearFilters } = useAdminFilters();
  const { data, pagination, isLoading } = useAdminResource<Payment>("payment-history", page, filterValues);

  const handleFilterChange = (key: string, value: string) => {
    setFilter(key, value);
    setPage(1);
  };

  return (
    <AdminCrudPage
      title="Payment History"
      data={data}
      columns={columns}
      filters={filters}
      filterValues={filterValues}
      onFilterChange={handleFilterChange}
      onClearFilters={clearFilters}
      pagination={pagination}
      onPageChange={setPage}
      isLoading={isLoading}
    />
  );
};

export default Payments;
