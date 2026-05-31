import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import http from "@/lib/http";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, Pencil, Trash2, ChevronLeft, ChevronRight, X } from "lucide-react";
import { toast } from "sonner";
import { AxiosError } from "axios";

interface Region {
  ID: number;
  Name: string;
  Code: string;
  CountryCode: string;
}

interface PaginatedResponse<T> {
  regions: T[];
  total: number;
  pages: number;
  page: number;
}

const Regions = () => {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editItem, setEditItem] = useState<Region | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  
  const [formData, setFormData] = useState<Partial<Region>>({});

  const { data, isLoading } = useQuery<PaginatedResponse<Region>>({
    queryKey: ["/admin/regions", { page, search }],
  });

  const createMutation = useMutation({
    mutationFn: async (body: unknown) => await http.post("/admin/regions", body),
    onSuccess: () => {
      toast.success("Created successfully");
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/admin/regions"] });
    },
    onError: (err: AxiosError<{ error: string }>) => toast.error(err.response?.data?.error || "Creation failed"),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, body }: { id: number; body: unknown }) => await http.patch(`/admin/regions/${id}`, body),
    onSuccess: () => {
      toast.success("Updated successfully");
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/admin/regions"] });
    },
    onError: (err: AxiosError<{ error: string }>) => toast.error(err.response?.data?.error || "Update failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => await http.delete(`/admin/regions/${id}`),
    onSuccess: () => {
      toast.success("Deleted successfully");
      setDeleteId(null);
      queryClient.invalidateQueries({ queryKey: ["/admin/regions"] });
    },
    onError: (err: AxiosError<{ error: string }>) => toast.error(err.response?.data?.error || "Delete failed"),
  });

  const openCreate = () => {
    setEditItem(null);
    setFormData({});
    setDialogOpen(true);
  };

  const openEdit = (item: Region) => {
    setEditItem(item);
    setFormData({ ...item });
    setDialogOpen(true);
  };

  const regions = data?.regions || [];
  const pagination = { page: data?.page || 1, pages: data?.pages || 1, total: data?.total || 0 };

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-serif font-semibold text-foreground">Regions</h1>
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
      ) : regions.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground text-sm">No records found</div>
      ) : (
        <div className="border border-border rounded-md overflow-hidden zen-shadow overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-card hover:bg-card">
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">ID</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Name</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Code</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Country</TableHead>
                <TableHead className="w-20 text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {regions.map((r) => (
                <TableRow key={r.ID} className="hover:bg-secondary/30">
                  <TableCell className="text-sm py-3">{r.ID}</TableCell>
                  <TableCell className="text-sm py-3">{r.Name}</TableCell>
                  <TableCell className="text-sm py-3">{r.Code}</TableCell>
                  <TableCell className="text-sm py-3">{r.CountryCode}</TableCell>
                  <TableCell className="py-3">
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground" onClick={() => openEdit(r)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => setDeleteId(r.ID)}>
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
            <Button variant="outline" size="icon" className="h-8 w-8" disabled={pagination.page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <div className="flex items-center gap-1 mx-2"><span className="text-sm">{pagination.page}</span><span className="text-sm text-muted-foreground">of</span><span className="text-sm">{pagination.pages}</span></div>
            <Button variant="outline" size="icon" className="h-8 w-8" disabled={pagination.page >= pagination.pages} onClick={() => setPage(p => p + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif">{editItem ? "Edit" : "Create"} Region</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => {
            e.preventDefault();
            const body = {
              code: formData.Code,
              name: formData.Name,
              countryCode: formData.CountryCode,
            };
            if (editItem) updateMutation.mutate({ id: editItem.ID, body });
            else createMutation.mutate(body);
          }} className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Code</Label>
              <Input required className="h-10 bg-card" value={formData.Code || ""} onChange={e => setFormData({ ...formData, Code: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Name</Label>
              <Input required className="h-10 bg-card" value={formData.Name || ""} onChange={e => setFormData({ ...formData, Name: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Country Code</Label>
              <Input required className="h-10 bg-card" value={formData.CountryCode || ""} onChange={e => setFormData({ ...formData, CountryCode: e.target.value })} />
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
            <AlertDialogAction onClick={() => deleteId && deleteMutation.mutate(deleteId)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Regions;
