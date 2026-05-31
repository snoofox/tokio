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
import { Badge } from "@/components/ui/badge";
import { Plus, Pencil, Trash2, ChevronLeft, ChevronRight, X } from "lucide-react";
import { toast } from "sonner";
import { AxiosError } from "axios";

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
}

interface PaginatedResponse<T> {
  stores: T[];
  total: number;
  pages: number;
  page: number;
}

const StoresPage = () => {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editItem, setEditItem] = useState<Store | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  
  type StoreForm = Partial<Omit<Store, 'Reputation' | 'Flags'>> & { 
    Reputation?: string | number; 
    Flags?: string; 
  };
  const [formData, setFormData] = useState<StoreForm>({});

  const { data, isLoading } = useQuery<PaginatedResponse<Store>>({
    queryKey: ["/admin/stores", { page, search }],
  });

  const createMutation = useMutation({
    mutationFn: async (body: unknown) => await http.post("/admin/stores", body),
    onSuccess: () => {
      toast.success("Created successfully");
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/admin/stores"] });
    },
    onError: (err: AxiosError<{ error: string }>) => toast.error(err.response?.data?.error || "Creation failed"),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, body }: { id: number; body: unknown }) => await http.patch(`/admin/stores/${id}`, body),
    onSuccess: () => {
      toast.success("Updated successfully");
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/admin/stores"] });
    },
    onError: (err: AxiosError<{ error: string }>) => toast.error(err.response?.data?.error || "Update failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => await http.delete(`/admin/stores/${id}`),
    onSuccess: () => {
      toast.success("Deleted successfully");
      setDeleteId(null);
      queryClient.invalidateQueries({ queryKey: ["/admin/stores"] });
    },
    onError: (err: AxiosError<{ error: string }>) => toast.error(err.response?.data?.error || "Delete failed"),
  });

  const openCreate = () => {
    setEditItem(null);
    setFormData({ Flags: "[]" });
    setDialogOpen(true);
  };

  const openEdit = (item: Store) => {
    setEditItem(item);
    setFormData({ ...item, Flags: JSON.stringify(item.Flags || []) });
    setDialogOpen(true);
  };

  const stores = data?.stores || [];
  const pagination = { page: data?.page || 1, pages: data?.pages || 1, total: data?.total || 0 };

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-serif font-semibold text-foreground">Stores</h1>
        <Button onClick={openCreate} size="sm" className="gap-1.5">
          <Plus className="h-3.5 w-3.5" /> Add
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-6 p-4 bg-card border border-border rounded-md">
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Search</Label>
          <Input type="text" placeholder="Search..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="h-8 w-40" />
        </div>
        {search && (
          <Button variant="ghost" size="sm" onClick={() => { setSearch(""); setPage(1); }} className="h-8 gap-1">
            <X className="h-3 w-3" /> Clear
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="text-center py-20 text-muted-foreground text-sm">Loading…</div>
      ) : stores.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground text-sm">No records found</div>
      ) : (
        <div className="border border-border rounded-md overflow-hidden zen-shadow overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-card hover:bg-card">
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">ID</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Logo</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Name</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Reputation</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Flags</TableHead>
                <TableHead className="w-20 text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stores.map((s) => (
                <TableRow key={s.ID} className="hover:bg-secondary/30">
                  <TableCell className="text-sm py-3">{s.ID}</TableCell>
                  <TableCell className="text-sm py-3">
                    {s.Logo ? <img src={s.Logo} alt={s.Name} className="h-8 w-8 rounded object-contain bg-secondary" /> : <div className="h-8 w-8 rounded bg-secondary flex items-center justify-center text-[10px] text-muted-foreground">No Logo</div>}
                  </TableCell>
                  <TableCell className="text-sm py-3">
                    <div>
                      <div className="font-medium">{s.Name || "Unnamed Store"}</div>
                      <a href={`https://${s.Domain}`} target="_blank" rel="noopener noreferrer" className="text-xs text-muted-foreground hover:text-primary flex items-center gap-1">
                        {s.Domain} <span className="text-[10px] opacity-50">↗</span>
                      </a>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 bg-secondary rounded-full overflow-hidden">
                        <div className="h-full bg-primary" style={{ width: `${Math.min(100, (s.Reputation || 0) * 20)}%` }} />
                      </div>
                      <span className="text-xs font-medium tabular-nums">{s.Reputation || 0}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm py-3">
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
                        return <Badge key={i} variant="outline" className={`text-[10px] px-1.5 py-0 h-5 font-normal ${colorClass}`}>{f.text}</Badge>;
                      }) : <span className="text-muted-foreground text-xs">—</span>}
                    </div>
                  </TableCell>
                  <TableCell className="py-3">
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground" onClick={() => openEdit(s)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => setDeleteId(s.ID)}>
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
          <p className="text-sm text-muted-foreground">{pagination.total} total records</p>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-8 w-8" disabled={pagination.page <= 1} onClick={() => setPage(p => p - 1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <div className="flex items-center gap-1 mx-2">
              <span className="text-sm">{pagination.page}</span>
              <span className="text-sm text-muted-foreground">of</span>
              <span className="text-sm">{pagination.pages}</span>
            </div>
            <Button variant="outline" size="icon" className="h-8 w-8" disabled={pagination.page >= pagination.pages} onClick={() => setPage(p => p + 1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif">{editItem ? "Edit" : "Create"} Store</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => {
            e.preventDefault();
            let parsedFlags = [];
            try {
              parsedFlags = formData.Flags ? JSON.parse(formData.Flags as string) : [];
            } catch {
              toast.error("Invalid JSON in Flags");
              return;
            }

            const body = {
              domain: formData.Domain,
              name: formData.Name,
              logo: formData.Logo,
              description: formData.Description || "",
              reputation: Number(formData.Reputation),
              flags: parsedFlags,
            };

            if (editItem) updateMutation.mutate({ id: editItem.ID, body });
            else createMutation.mutate(body);
          }} className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Domain</Label>
              <Input required className="h-10 bg-card" value={formData.Domain || ""} onChange={e => setFormData({ ...formData, Domain: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Name</Label>
              <Input className="h-10 bg-card" value={formData.Name || ""} onChange={e => setFormData({ ...formData, Name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Logo URL</Label>
              <Input className="h-10 bg-card" value={formData.Logo || ""} onChange={e => setFormData({ ...formData, Logo: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Reputation (0-5)</Label>
              <Input type="number" step="any" className="h-10 bg-card" value={formData.Reputation || ""} onChange={e => setFormData({ ...formData, Reputation: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Description</Label>
              <textarea className="flex min-h-[60px] w-full rounded-md border border-input bg-card px-3 py-2 text-sm" value={formData.Description || ""} onChange={e => setFormData({ ...formData, Description: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Flags (JSON)</Label>
              <textarea className="flex min-h-[60px] w-full rounded-md border border-input bg-card px-3 py-2 text-sm font-mono" value={formData.Flags || ""} onChange={e => setFormData({ ...formData, Flags: e.target.value })} />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="ghost" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                {createMutation.isPending || updateMutation.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-serif">Delete record?</AlertDialogTitle>
            <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default StoresPage;
