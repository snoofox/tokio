import { useState, useDeferredValue } from "react";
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
import { Plus, Pencil, Trash2, ChevronLeft, ChevronRight, X, Play } from "lucide-react";
import { toast } from "sonner";
import { AxiosError } from "axios";
import { formatDistanceToNow } from "date-fns";

interface ScraperStore {
  id: number;
  domain: string;
  config: any;
  last_crawled: string | null;
  status: string;
  crawl_interval: number;
  scraper_type: string;
}

interface PaginatedResponse<T> {
  scraper_stores: T[];
  total: number;
  pages: number;
  page: number;
}

const ScraperStoresPage = () => {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editItem, setEditItem] = useState<ScraperStore | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  
  type StoreForm = Partial<ScraperStore> & { configStr?: string };
  const [formData, setFormData] = useState<StoreForm>({});

  const { data, isLoading } = useQuery<PaginatedResponse<ScraperStore>>({
    queryKey: ["/admin/scraper-stores", { page, search: deferredSearch }],
  });

  const createMutation = useMutation({
    mutationFn: async (body: unknown) => await http.post("/admin/scraper-stores", body),
    onSuccess: () => {
      toast.success("Created successfully");
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/admin/scraper-stores"] });
    },
    onError: (err: AxiosError<{ error: string }>) => toast.error(err.response?.data?.error || "Creation failed"),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, body }: { id: number; body: unknown }) => await http.patch(`/admin/scraper-stores/${id}`, body),
    onSuccess: () => {
      toast.success("Updated successfully");
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/admin/scraper-stores"] });
    },
    onError: (err: AxiosError<{ error: string }>) => toast.error(err.response?.data?.error || "Update failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => await http.delete(`/admin/scraper-stores/${id}`),
    onSuccess: () => {
      toast.success("Deleted successfully");
      setDeleteId(null);
      queryClient.invalidateQueries({ queryKey: ["/admin/scraper-stores"] });
    },
    onError: (err: AxiosError<{ error: string }>) => {
      toast.error(err.response?.data?.error || "Delete failed");
      setDeleteId(null);
    },
  });

  const crawlMutation = useMutation({
    mutationFn: async (id: number) => await http.post(`/admin/scraper-stores/${id}/crawl`),
    onSuccess: () => {
      toast.success("Crawl triggered");
      queryClient.invalidateQueries({ queryKey: ["/admin/scraper-stores"] });
    },
    onError: (err: AxiosError<{ error: string }>) => toast.error(err.response?.data?.error || "Failed to trigger crawl"),
  });

  const openCreate = () => {
    setEditItem(null);
    setFormData({ configStr: "{}", status: "pending", scraper_type: "shopify", crawl_interval: 86400 });
    setDialogOpen(true);
  };

  const openEdit = (item: ScraperStore) => {
    setEditItem(item);
    setFormData({ ...item, configStr: JSON.stringify(item.config || {}, null, 2) });
    setDialogOpen(true);
  };

  const stores = data?.scraper_stores || [];
  const pagination = { page: data?.page || 1, pages: data?.pages || 1, total: data?.total || 0 };

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-serif font-semibold text-foreground">Scraper Stores</h1>
        <Button onClick={openCreate} size="sm" className="gap-1.5">
          <Plus className="h-3.5 w-3.5" /> Add
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-6 p-4 bg-card border border-border rounded-md">
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Search</Label>
          <Input type="text" placeholder="Search domain..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="h-8 w-40" />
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
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Domain</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Status</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Type</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Last Crawled</TableHead>
                <TableHead className="w-24 text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stores.map((s) => (
                <TableRow key={s.id} className="hover:bg-secondary/30">
                  <TableCell className="text-sm py-3">{s.id}</TableCell>
                  <TableCell className="text-sm py-3 font-medium">{s.domain}</TableCell>
                  <TableCell className="text-sm py-3">
                    <Badge variant="outline" className={`text-[10px] px-1.5 py-0 h-5 font-normal ${
                      s.status === 'crawling' ? 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-900/30 dark:text-blue-400 dark:border-blue-800' :
                      s.status === 'pending' ? 'bg-yellow-100 text-yellow-700 border-yellow-200 dark:bg-yellow-900/30 dark:text-yellow-400 dark:border-yellow-800' :
                      s.status === 'active' ? 'bg-green-100 text-green-700 border-green-200 dark:bg-green-900/30 dark:text-green-400 dark:border-green-800' :
                      'bg-secondary text-secondary-foreground border-transparent'
                    }`}>
                      {s.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm py-3 text-muted-foreground">{s.scraper_type}</TableCell>
                  <TableCell className="text-sm py-3 text-muted-foreground">
                    {s.last_crawled ? formatDistanceToNow(new Date(s.last_crawled), { addSuffix: true }) : 'Never'}
                  </TableCell>
                  <TableCell className="py-3">
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-blue-500" title="Crawl Now" onClick={() => crawlMutation.mutate(s.id)}>
                        <Play className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground" onClick={() => openEdit(s)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => setDeleteId(s.id)}>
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
            <DialogTitle className="font-serif">{editItem ? "Edit" : "Create"} Scraper Store</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => {
            e.preventDefault();
            let parsedConfig = {};
            try {
              parsedConfig = formData.configStr ? JSON.parse(formData.configStr as string) : {};
            } catch {
              toast.error("Invalid JSON in Config");
              return;
            }

            const body = {
              domain: formData.domain,
              config: parsedConfig,
              status: formData.status || "pending",
              crawl_interval: Number(formData.crawl_interval || 86400),
              scraper_type: formData.scraper_type || "shopify",
            };

            if (editItem) updateMutation.mutate({ id: editItem.id, body });
            else createMutation.mutate(body);
          }} className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Domain</Label>
              <Input required className="h-10 bg-card" value={formData.domain || ""} onChange={e => setFormData({ ...formData, domain: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Status</Label>
              <Input className="h-10 bg-card" value={formData.status || ""} onChange={e => setFormData({ ...formData, status: e.target.value })} placeholder="pending / active / crawling" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Scraper Type</Label>
              <Input className="h-10 bg-card" value={formData.scraper_type || ""} onChange={e => setFormData({ ...formData, scraper_type: e.target.value })} placeholder="shopify" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Crawl Interval (Seconds)</Label>
              <Input type="number" required className="h-10 bg-card" value={formData.crawl_interval || ""} onChange={e => setFormData({ ...formData, crawl_interval: e.target.value === '' ? undefined : parseInt(e.target.value, 10) })} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Config (JSON)</Label>
              <textarea className="flex min-h-[100px] w-full rounded-md border border-input bg-card px-3 py-2 text-sm font-mono" value={formData.configStr || ""} onChange={e => setFormData({ ...formData, configStr: e.target.value })} />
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

export default ScraperStoresPage;
