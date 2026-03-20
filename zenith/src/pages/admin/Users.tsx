import { useState } from "react";
import { useAdminResource, useAdminFilters } from "@/hooks/use-admin";
import { AdminCrudPage } from "@/components/AdminCrudPage";

interface User {
  ID: number;
  Email: string;
  Name: string;
  Role: string;
  Region: string;
  Age: number;
  Gender: string;
  [key: string]: unknown;
}

const columns = [
  { key: "ID", label: "ID" },
  { key: "Name", label: "Name" },
  { key: "Email", label: "Email" },
  { key: "Role", label: "Role", render: (u: User) => (
    <span className={u.Role === "admin" ? "text-blue-600 font-medium" : ""}>{u.Role}</span>
  )},
  { key: "Region", label: "Region" },
  { key: "Gender", label: "Gender" },
  { key: "Age", label: "Age" },
];

const fields = [
  { key: "name", label: "Name", dataKey: "Name" },
  { key: "role", label: "Role", dataKey: "Role", type: "select", options: [
    { value: "admin", label: "Admin" },
    { value: "user", label: "User" },
  ]},
  { key: "region", label: "Region", dataKey: "Region", required: false },
  { key: "age", label: "Age", dataKey: "Age", type: "number", required: false },
  { key: "gender", label: "Gender", dataKey: "Gender", type: "select", required: false, options: [
    { value: "male", label: "Male" },
    { value: "female", label: "Female" },
    { value: "other", label: "Other" },
  ]},
];

const filters = [
  { key: "search", label: "Search", type: "text" as const },
  { key: "role", label: "Role", type: "select" as const, options: [
    { value: "admin", label: "Admin" },
    { value: "user", label: "User" },
  ]},
];

const UsersPage = () => {
  const [page, setPage] = useState(1);
  const { filters: filterValues, setFilter, clearFilters } = useAdminFilters();
  const { data, pagination, isLoading, update, remove } = useAdminResource<User>("users", page, filterValues);

  const handleFilterChange = (key: string, value: string) => {
    setFilter(key, value);
    setPage(1);
  };

  return (
    <AdminCrudPage
      title="Users"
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
      onUpdate={update}
      onDelete={remove}
    />
  );
};

export default UsersPage;
