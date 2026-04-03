import { useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Plus,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  X,
  Copy,
} from "lucide-react";
import { toast } from "sonner";
import type { FilterConfig } from "@/hooks/use-admin";

export interface Column<T> {
  key: keyof T | string;
  label: string;
  render?: (item: T) => React.ReactNode;
}

export interface FieldConfig {
  key: string;
  label: string;
  type?: string;
  required?: boolean;
  textarea?: boolean;
  dataKey?: string;
  json?: boolean;
  options?: { label: string; value: string | number }[];
}

interface HasId {
  id?: number | string;
  ID?: number | string;
}

interface Pagination {
  page: number;
  pages: number;
  total: number;
}

interface Props<T extends HasId> {
  title: string;
  data: T[];
  columns: Column<T>[];
  fields?: FieldConfig[];
  filters?: FilterConfig[];
  filterValues?: Record<string, string>;
  onFilterChange?: (key: string, value: string) => void;
  onClearFilters?: () => void;
  isLoading: boolean;
  pagination?: Pagination;
  onPageChange?: (page: number) => void;
  onCreate?: (body: Record<string, unknown>) => Promise<void>;
  onUpdate?: (
    id: number | string,
    body: Record<string, unknown>,
  ) => Promise<void>;
  onDelete?: (id: number | string) => Promise<void>;
}

function getId(item: HasId): number | string {
  return item.ID ?? item.id ?? 0;
}

export function AdminCrudPage<T extends HasId>({
  title,
  data,
  columns,
  fields = [],
  filters = [],
  filterValues = {},
  onFilterChange,
  onClearFilters,
  isLoading,
  pagination,
  onPageChange,
  onCreate,
  onUpdate,
  onDelete,
}: Props<T>) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editItem, setEditItem] = useState<T | null>(null);
  const [deleteId, setDeleteId] = useState<number | string | null>(null);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const openCreate = () => {
    setEditItem(null);
    setFormData({});
    setDialogOpen(true);
  };

  const openEdit = (item: T) => {
    setEditItem(item);
    const fd: Record<string, string> = {};
    fields.forEach((f) => {
      const srcKey = f.dataKey ?? f.key;
      const val = (item as Record<string, unknown>)[srcKey];
      if (f.json && val !== null && val !== undefined) {
        fd[f.key] = JSON.stringify(val, null, 2);
      } else {
        fd[f.key] = String(val ?? "");
      }
    });
    setFormData(fd);
    setDialogOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const body: Record<string, unknown> = {};
      fields.forEach((f) => {
        const val = formData[f.key] ?? "";
        if (f.json) {
          try {
            body[f.key] = val ? JSON.parse(val) : null;
          } catch (e) {
            throw new Error(`Invalid JSON in ${f.label}`);
          }
        } else if (
          f.type === "number" ||
          (f.type === "select" &&
            f.options?.some((o) => typeof o.value === "number"))
        ) {
          body[f.key] = val === "" ? null : Number(val);
        } else if (f.type === "boolean" || f.type === "checkbox") {
          body[f.key] = val === "true";
        } else {
          body[f.key] = val;
        }
      });

      if (editItem && onUpdate) {
        await onUpdate(getId(editItem), body);
        toast.success("Updated successfully");
      } else if (onCreate) {
        await onCreate(body);
        toast.success("Created successfully");
      }
      setDialogOpen(false);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (deleteId === null || !onDelete) return;
    try {
      await onDelete(deleteId);
      toast.success("Deleted successfully");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
    setDeleteId(null);
  };

  const getValue = (item: T, key: string): unknown => {
    return (item as Record<string, unknown>)[key];
  };

  const hasActiveFilters = Object.values(filterValues).some((v) => v);

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-serif font-semibold text-foreground">
          {title}
        </h1>
        {fields.length > 0 && onCreate && (
          <Button onClick={openCreate} size="sm" className="gap-1.5">
            <Plus className="h-3.5 w-3.5" />
            Add
          </Button>
        )}
      </div>

      {filters.length > 0 && (
        <div className="flex flex-wrap items-center gap-3 mb-6 p-4 bg-card border border-border rounded-md">
          {filters.map((filter) => (
            <div key={filter.key} className="flex items-center gap-2">
              <Label className="text-xs text-muted-foreground">
                {filter.label}
              </Label>
              {filter.type === "select" ? (
                <Select
                  value={filterValues[filter.key] || undefined}
                  onValueChange={(value) => onFilterChange?.(filter.key, value)}
                >
                  <SelectTrigger className="h-8 w-32">
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent>
                    {filter.options?.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  type="text"
                  placeholder={`Search...`}
                  value={filterValues[filter.key] || ""}
                  onChange={(e) => onFilterChange?.(filter.key, e.target.value)}
                  className="h-8 w-40"
                />
              )}
            </div>
          ))}
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onClearFilters}
              className="h-8 gap-1"
            >
              <X className="h-3 w-3" />
              Clear
            </Button>
          )}
        </div>
      )}

      {isLoading ? (
        <div className="text-center py-20 text-muted-foreground text-sm">
          Loading…
        </div>
      ) : data.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground text-sm">
          No records found
        </div>
      ) : (
        <div className="border border-border rounded-md overflow-hidden zen-shadow overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-card hover:bg-card">
                {columns.map((col) => (
                  <TableHead
                    key={String(col.key)}
                    className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10"
                  >
                    {col.label}
                  </TableHead>
                ))}
                {(onUpdate || onDelete) && (
                  <TableHead className="w-20 text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                    Actions
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((item) => (
                <TableRow
                  key={String(getId(item))}
                  className="hover:bg-secondary/30"
                >
                  {columns.map((col) => (
                    <TableCell key={String(col.key)} className="text-sm py-3">
                      {col.render
                        ? col.render(item)
                        : String(getValue(item, String(col.key)) ?? "—")}
                    </TableCell>
                  ))}
                  {(onUpdate || onDelete) && (
                    <TableCell className="py-3">
                      <div className="flex gap-1">
                        {onUpdate && fields.length > 0 && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                            onClick={() => openEdit(item)}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {onDelete && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive"
                            onClick={() => setDeleteId(getId(item))}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {pagination && pagination.pages > 1 && (
        <div className="flex items-center justify-between mt-4 px-2">
          <p className="text-sm text-muted-foreground">
            {pagination.total} total records
          </p>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange?.(pagination.page - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="flex items-center gap-1 mx-2">
              <span className="text-sm">{pagination.page}</span>
              <span className="text-sm text-muted-foreground">of</span>
              <span className="text-sm">{pagination.pages}</span>
            </div>
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              disabled={pagination.page >= pagination.pages}
              onClick={() => onPageChange?.(pagination.page + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Create / Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif">
              {editItem ? "Edit" : "Create"} {title.replace(/s$/, "")}
            </DialogTitle>
            {editItem && (
              <button
                type="button"
                onClick={() =>
                  navigator.clipboard.writeText(String(getId(editItem)))
                }
                className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors mt-1"
                title="Copy ID"
              >
                <Copy className="h-3 w-3" />
                <span>ID: {String(getId(editItem)).slice(0, 8)}…</span>
              </button>
            )}
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 mt-2">
            {fields.map((field) => (
              <div key={field.key} className="space-y-1.5">
                <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                  {field.label}
                </Label>
                {field.textarea ? (
                  <textarea
                    value={formData[field.key] ?? ""}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }))
                    }
                    className="flex min-h-[80px] w-full rounded-md border border-input bg-card px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  />
                ) : field.type === "select" ? (
                  <Select
                    value={formData[field.key]}
                    onValueChange={(value) =>
                      setFormData((prev) => ({ ...prev, [field.key]: value }))
                    }
                  >
                    <SelectTrigger className="h-10 bg-card">
                      <SelectValue placeholder={`Select ${field.label}`} />
                    </SelectTrigger>
                    <SelectContent>
                      {field.options?.map((opt) => (
                        <SelectItem
                          key={String(opt.value)}
                          value={String(opt.value)}
                        >
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : field.type === "checkbox" || field.type === "boolean" ? (
                  <div className="flex items-center space-x-2 h-10">
                    <input
                      type="checkbox"
                      id={field.key}
                      checked={formData[field.key] === "true"}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          [field.key]: String(e.target.checked),
                        }))
                      }
                      className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
                    />
                    <Label
                      htmlFor={field.key}
                      className="text-sm font-normal cursor-pointer"
                    >
                      {field.label}
                    </Label>
                  </div>
                ) : (
                  <Input
                    type={field.type || "text"}
                    value={formData[field.key] ?? ""}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        [field.key]: e.target.value,
                      }))
                    }
                    required={field.required !== false}
                    className="h-10 bg-card"
                  />
                )}
              </div>
            ))}
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Saving…" : "Save"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog
        open={deleteId !== null}
        onOpenChange={() => setDeleteId(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-serif">
              Delete record?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
