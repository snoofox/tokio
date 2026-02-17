import { useState } from "react";
import { useAdminResource, useAdminFilters } from "@/hooks/use-admin";
import { AdminCrudPage } from "@/components/AdminCrudPage";

interface Comment {
  ID: number;
  UserID: number;
  ProductID: number;
  Text: string;
  [key: string]: unknown;
}

const columns = [
  { key: "ID", label: "ID" },
  { key: "UserID", label: "User" },
  { key: "ProductID", label: "Product" },
  { key: "Text", label: "Text", render: (c: Comment) => (
    <span className="line-clamp-2 max-w-xs">{c.Text}</span>
  )},
];

const filters = [
  { key: "userId", label: "User ID", type: "text" as const },
];

const Comments = () => {
  const [page, setPage] = useState(1);
  const { filters: filterValues, setFilter, clearFilters } = useAdminFilters();
  const { data, pagination, isLoading, remove } = useAdminResource<Comment>("comments", page, filterValues);

  const handleFilterChange = (key: string, value: string) => {
    setFilter(key, value);
    setPage(1);
  };

  return (
    <AdminCrudPage
      title="Comments"
      data={data}
      columns={columns}
      filters={filters}
      filterValues={filterValues}
      onFilterChange={handleFilterChange}
      onClearFilters={clearFilters}
      pagination={pagination}
      onPageChange={setPage}
      isLoading={isLoading}
      onDelete={remove}
    />
  );
};

export default Comments;
