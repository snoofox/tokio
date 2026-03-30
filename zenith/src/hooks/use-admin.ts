import useSWR, { mutate } from "swr";
import { fetcher, apiFetch } from "@/lib/api";
import { useState, useMemo } from "react";

interface PaginatedResponse<T> {
  [key: string]: T[] | number;
  total: number;
  pages: number;
  page: number;
}

const resourceKeyMap: Record<string, string> = {
  "subscription-plans": "plans",
  "plan-feature-limits": "limits",
  "payment-history": "payments",
};

function getResponseKey(resource: string): string {
  return resourceKeyMap[resource] || resource;
}

function extractData<T>(response: PaginatedResponse<T>, resource: string): T[] {
  const key = getResponseKey(resource);
  const items = response[key];
  return Array.isArray(items) ? items : [];
}

export interface FilterConfig {
  key: string;
  label: string;
  type?: "text" | "select";
  options?: { value: string; label: string }[];
}

export function useAdminResource<T = unknown>(
  resource: string,
  page: number = 1,
  filters: Record<string, string> = {}
) {
  const queryParams = useMemo(() => {
    const params = new URLSearchParams();
    params.set("page", String(page));
    Object.entries(filters).forEach(([key, value]) => {
      if (value) params.set(key, value);
    });
    return params.toString();
  }, [page, filters]);

  const path = `/admin/${resource}?${queryParams}`;
  const { data, error, isLoading } = useSWR<PaginatedResponse<T>>(path, fetcher, {
    revalidateOnFocus: false,
    revalidateIfStale: false,
  });

  const items = data ? extractData<T>(data, resource) : [];
  const pagination = {
    page: data?.page ?? 1,
    pages: data?.pages ?? 1,
    total: data?.total ?? 0,
  };

  const basePath = `/admin/${resource}`;

  const create = async (body: Record<string, unknown>) => {
    await apiFetch(basePath, { method: "POST", body: JSON.stringify(body) });
    mutate(path);
  };

  const update = async (id: number | string, body: Record<string, unknown>) => {
    await apiFetch(`${basePath}/${id}`, { method: "PATCH", body: JSON.stringify(body) });
    mutate(path);
  };

  const remove = async (id: number | string) => {
    await apiFetch(`${basePath}/${id}`, { method: "DELETE" });
    mutate(path);
  };

  return {
    data: items,
    pagination,
    error,
    isLoading,
    create,
    update,
    remove,
    refresh: () => mutate(path),
  };
}

export function useAdminFilters(defaultFilters: Record<string, string> = {}) {
  const [filters, setFilters] = useState<Record<string, string>>(defaultFilters);

  const setFilter = (key: string, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const clearFilters = () => {
    setFilters(defaultFilters);
  };

  return { filters, setFilter, clearFilters };
}
