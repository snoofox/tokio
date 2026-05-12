import { useState } from "react";
import { useAdminResource, useAdminFilters } from "@/hooks/use-admin";
import { AdminCrudPage } from "@/components/AdminCrudPage";
import { Badge } from "@/components/ui/badge";

interface Flag {
  text: string;
  color: string;
}

interface Store {
  ID: number;
  Domain: string;
  Name: string;
  Logo: string;
  Description: string;
  Reputation: number;
  Flags: Flag[] | null;
  [key: string]: unknown;
}

const columns = [
  { key: "ID", label: "ID" },
  { key: "Logo", label: "Logo", render: (s: Store) => (
    s.Logo ? <img src={s.Logo} alt={s.Name} className="h-8 w-8 rounded object-contain bg-secondary" /> : <div className="h-8 w-8 rounded bg-secondary flex items-center justify-center text-[10px] text-muted-foreground">No Logo</div>
  )},
  { key: "Name", label: "Name", render: (s: Store) => (
    <div>
      <div className="font-medium">{s.Name || "Unnamed Store"}</div>
      <a 
        href={`https://${s.Domain}`} 
        target="_blank" 
        rel="noopener noreferrer" 
        className="text-xs text-muted-foreground hover:text-primary transition-colors flex items-center gap-1"
      >
        {s.Domain}
        <span className="text-[10px] opacity-50">↗</span>
      </a>
    </div>
  )},
  { key: "Reputation", label: "Reputation", render: (s: Store) => (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 bg-secondary rounded-full overflow-hidden">
        <div 
          className="h-full bg-primary" 
          style={{ width: `${Math.min(100, (s.Reputation || 0) * 20)}%` }}
        />
      </div>
      <span className="text-xs font-medium tabular-nums">{s.Reputation || 0}</span>
    </div>
  )},
  { key: "Flags", label: "Flags", render: (s: Store) => (
    <div className="flex flex-wrap gap-1.5">
      {s.Flags && Array.isArray(s.Flags) ? s.Flags.map((f, i) => {
        const colors: Record<string, string> = {
          red: "bg-red-100 text-red-700 border-red-200 dark:bg-red-900/30 dark:text-red-400 dark:border-red-800",
          green: "bg-green-100 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-800",
          blue: "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800",
          yellow: "bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-900/30 dark:text-yellow-400 dark:border-yellow-800",
          purple: "bg-purple-100 text-purple-700 border-purple-200 dark:bg-purple-900/30 dark:text-purple-400 dark:border-purple-800",
        };
        const colorClass = colors[f.color.toLowerCase()] || "bg-secondary text-secondary-foreground border-transparent";
        return (
          <Badge 
            key={i} 
            variant="outline" 
            className={`text-[10px] px-1.5 py-0 h-5 font-normal ${colorClass}`}
          >
            {f.text}
          </Badge>
        );
      }) : <span className="text-muted-foreground text-xs">—</span>}
    </div>
  )},
];

const fields = [
  { key: "domain", label: "Domain (identifier)", dataKey: "Domain", required: true },
  { key: "name", label: "Name", dataKey: "Name" },
  { key: "logo", label: "Logo URL", dataKey: "Logo" },
  { key: "description", label: "Description", dataKey: "Description", textarea: true },
  { key: "reputation", label: "Reputation (0-5)", dataKey: "Reputation", type: "number" },
  { key: "flags", label: "Flags (JSON)", dataKey: "Flags", json: true, textarea: true },
];

const filters = [
  { key: "search", label: "Search", type: "text" as const },
];

const StoresPage = () => {
  const [page, setPage] = useState(1);
  const { filters: filterValues, setFilter, clearFilters } = useAdminFilters();
  const { data, pagination, isLoading, create, update, remove } = useAdminResource<Store>("stores", page, filterValues);

  const handleFilterChange = (key: string, value: string) => {
    setFilter(key, value);
    setPage(1);
  };

  return (
    <AdminCrudPage
      title="Stores"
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

export default StoresPage;
