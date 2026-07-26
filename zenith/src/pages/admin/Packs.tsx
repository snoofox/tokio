import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import http from "@/lib/http";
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
} from "lucide-react";
import { toast } from "sonner";
import { AxiosError } from "axios";

interface Pack {
  ID: number;
  Name: string;
  Price: number;
  Credits: number;
  Tokens: number;
  Currency: string;
  Active: boolean;
  AppleID?: string;
  GoogleID?: string;
}

interface Region {
  Code: string;
}

interface PaginatedResponse<T> {
  packs: T[];
  total: number;
  pages: number;
  page: number;
}

const Packs = () => {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editItem, setEditItem] = useState<Pack | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  type PackForm = Partial<Omit<Pack, "Price">> & { Price?: string | number };
  const [formData, setFormData] = useState<PackForm>({});

  const { data, isLoading } = useQuery<PaginatedResponse<Pack>>({
    queryKey: ["/admin/packs", { page, search, active: activeFilter }],
  });

  const { data: regionsData } = useQuery<{ regions: Region[] }>({
    queryKey: ["/admin/regions"],
  });
  const regions = regionsData?.regions || [];

  const createMutation = useMutation({
    mutationFn: async (body: unknown) => await http.post("/admin/packs", body),
    onSuccess: () => {
      toast.success("Created successfully");
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/admin/packs"] });
    },
    onError: (err: AxiosError<{ error: string }>) =>
      toast.error(err.response?.data?.error || "Creation failed"),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, body }: { id: number; body: unknown }) =>
      await http.patch(`/admin/packs/${id}`, body),
    onSuccess: () => {
      toast.success("Updated successfully");
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/admin/packs"] });
    },
    onError: (err: AxiosError<{ error: string }>) =>
      toast.error(err.response?.data?.error || "Update failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => await http.delete(`/admin/packs/${id}`),
    onSuccess: () => {
      toast.success("Deleted successfully");
      setDeleteId(null);
      queryClient.invalidateQueries({ queryKey: ["/admin/packs"] });
    },
    onError: (err: AxiosError<{ error: string }>) =>
      toast.error(err.response?.data?.error || "Delete failed"),
  });

  const openCreate = () => {
    setEditItem(null);
    setFormData({ Active: true, Currency: "USD", Credits: 10, Tokens: 0 });
    setDialogOpen(true);
  };

  const openEdit = (item: Pack) => {
    setEditItem(item);
    setFormData({ ...item });
    setDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const body = {
      name: formData.Name,
      price: Number(formData.Price),
      credits: Number(formData.Credits),
      tokens: Number(formData.Tokens || 0),
      currency: formData.Currency,
      appleId: formData.AppleID || "",
      googleId: formData.GoogleID || "",
      active: formData.Active,
    };

    if (editItem) {
      updateMutation.mutate({ id: editItem.ID, body });
    } else {
      createMutation.mutate(body);
    }
  };

  const packs = data?.packs || [];
  const pagination = {
    page: data?.page || 1,
    pages: data?.pages || 1,
    total: data?.total || 0,
  };
  const hasActiveFilters = search || activeFilter;

  const clearFilters = () => {
    setSearch("");
    setActiveFilter("");
    setPage(1);
  };

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-serif font-semibold text-foreground">
          Credit Packs
        </h1>
        <Button onClick={openCreate} size="sm" className="gap-1.5">
          <Plus className="h-3.5 w-3.5" />
          Add
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-6 p-4 bg-card border border-border rounded-md">
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Search</Label>
          <Input
            type="text"
            placeholder="Search..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="h-8 w-40"
          />
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Status</Label>
          <Select
            value={activeFilter || undefined}
            onValueChange={(val) => {
              setActiveFilter(val);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-8 w-32">
              <SelectValue placeholder="All" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="true">Active</SelectItem>
              <SelectItem value="false">Inactive</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={clearFilters}
            className="h-8 gap-1"
          >
            <X className="h-3 w-3" /> Clear
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="text-center py-20 text-muted-foreground text-sm">
          Loading…
        </div>
      ) : packs.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground text-sm">
          No records found
        </div>
      ) : (
        <div className="border border-border rounded-md overflow-hidden zen-shadow overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-card hover:bg-card">
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  ID
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Name
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Price
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Credits
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Tokens
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Status
                </TableHead>
                <TableHead className="w-20 text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {packs.map((p) => (
                <TableRow key={p.ID} className="hover:bg-secondary/30">
                  <TableCell className="text-sm py-3">{p.ID}</TableCell>
                  <TableCell className="text-sm py-3">{p.Name}</TableCell>
                  <TableCell className="text-sm py-3">
                    {p.Currency || "USD"} {p.Price ?? 0}
                  </TableCell>
                  <TableCell className="text-sm py-3">{p.Credits}</TableCell>
                  <TableCell className="text-sm py-3">
                    {p.Tokens ? p.Tokens.toLocaleString() : 0}
                  </TableCell>
                  <TableCell className="text-sm py-3">
                    <span
                      className={
                        p.Active ? "text-green-600" : "text-muted-foreground"
                      }
                    >
                      {p.Active ? "Active" : "Inactive"}
                    </span>
                  </TableCell>
                  <TableCell className="py-3">
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-foreground"
                        onClick={() => openEdit(p)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => setDeleteId(p.ID)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {pagination.pages > 1 && (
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
              onClick={() => setPage((p) => p - 1)}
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
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif">
              {editItem ? "Edit" : "Create"} Pack
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Name
              </Label>
              <Input
                required
                className="h-10 bg-card"
                value={formData.Name || ""}
                onChange={(e) =>
                  setFormData({ ...formData, Name: e.target.value })
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Price
              </Label>
              <Input
                required
                type="number"
                step="any"
                className="h-10 bg-card"
                value={formData.Price || ""}
                onChange={(e) =>
                  setFormData({ ...formData, Price: e.target.value })
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Credits
              </Label>
              <Input
                required
                type="number"
                step="any"
                className="h-10 bg-card"
                value={formData.Credits || ""}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    Credits: Number(e.target.value),
                  })
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Tokens
              </Label>
              <Input
                required
                type="number"
                step="1"
                className="h-10 bg-card"
                value={formData.Tokens || ""}
                onChange={(e) =>
                  setFormData({ ...formData, Tokens: Number(e.target.value) })
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Currency
              </Label>
              <Select
                value={formData.Currency || "USD"}
                onValueChange={(v) => setFormData({ ...formData, Currency: v })}
              >
                <SelectTrigger className="h-10 bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {regions.length > 0 ? (
                    regions.map((r) => (
                      <SelectItem key={r.Code} value={r.Code}>
                        {r.Code}
                      </SelectItem>
                    ))
                  ) : (
                    <>
                      <SelectItem value="USD">USD</SelectItem>
                      <SelectItem value="INR">INR</SelectItem>
                    </>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Apple Product ID
              </Label>
              <Input
                className="h-10 bg-card"
                value={formData.AppleID || ""}
                onChange={(e) =>
                  setFormData({ ...formData, AppleID: e.target.value })
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Google Product ID
              </Label>
              <Input
                className="h-10 bg-card"
                value={formData.GoogleID || ""}
                onChange={(e) =>
                  setFormData({ ...formData, GoogleID: e.target.value })
                }
              />
            </div>

            <div className="flex items-center space-x-2 h-10">
              <input
                type="checkbox"
                id="active"
                checked={!!formData.Active}
                onChange={(e) =>
                  setFormData({ ...formData, Active: e.target.checked })
                }
                className="h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary"
              />
              <Label
                htmlFor="active"
                className="text-sm font-normal cursor-pointer"
              >
                Active
              </Label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={createMutation.isPending || updateMutation.isPending}
              >
                {createMutation.isPending || updateMutation.isPending
                  ? "Saving…"
                  : "Save"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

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
              onClick={() => deleteId && deleteMutation.mutate(deleteId)}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Packs;
