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
import { Plus, Pencil, Trash2, ChevronLeft, ChevronRight, X, LineChart as LineChartIcon } from "lucide-react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer } from "recharts";
import { toast } from "sonner";
import { AxiosError } from "axios";

interface Product {
  ID: string;
  URL: string;
  Title: string;
  Brand: string;
  Price: number;
  CompareAtPrice: number | null;
  Currency: string;
  Color: string;
  Fabric: string;
  Fit: string;
  Gender: string;
  Category: string;
  Desc: string;
  Caption: string;
  Tags: string[];
  Images: string[];
  Available: boolean;
  Store?: {
    Name: string;
    Domain: string;
  };
}

const fashionCategories = [
  "Tops", "Bottoms", "Dresses", "Outerwear", "Footwear", "Bags",
  "Jewellery", "Headwear", "Activewear", "Ethnicwear", "Innerwear", "Accessories"
];

interface PaginatedResponse<T> {
  products: T[];
  total: number;
  pages: number;
  page: number;
}

const Products = () => {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [genderFilter, setGenderFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [availableFilter, setAvailableFilter] = useState("");
  const [captionFilter, setCaptionFilter] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editItem, setEditItem] = useState<Product | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [historyId, setHistoryId] = useState<string | null>(null);

  type ProductForm = Partial<Omit<Product, 'Price' | 'CompareAtPrice' | 'Tags' | 'Images'>> & { 
    Price?: string | number; 
    CompareAtPrice?: string | number | null; 
    Tags?: string | string[]; 
    Images?: string | string[]; 
  };
  const [formData, setFormData] = useState<ProductForm>({});

  const { data, isLoading } = useQuery<PaginatedResponse<Product>>({
    queryKey: ["/admin/products", {
      page,
      search,
      gender: genderFilter,
      category: categoryFilter,
      available: availableFilter,
      has_caption: captionFilter
    }],
  });

  const { data: priceHistory, isLoading: isLoadingHistory } = useQuery<{ Price: number; CompareAtPrice: number | null; SeenAt: string }[]>({
    queryKey: [`/product/${historyId}/price-history`],
    enabled: !!historyId,
  });

  const createMutation = useMutation({
    mutationFn: async (body: unknown) => await http.post("/admin/products", body),
    onSuccess: () => {
      toast.success("Created successfully");
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/admin/products"] });
    },
    onError: (err: AxiosError<{ error: string }>) => toast.error(err.response?.data?.error || "Creation failed"),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, body }: { id: string; body: unknown }) => await http.patch(`/admin/products/${id}`, body),
    onSuccess: () => {
      toast.success("Updated successfully");
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/admin/products"] });
    },
    onError: (err: AxiosError<{ error: string }>) => toast.error(err.response?.data?.error || "Update failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => await http.delete(`/admin/products/${id}`),
    onSuccess: () => {
      toast.success("Deleted successfully");
      setDeleteId(null);
      queryClient.invalidateQueries({ queryKey: ["/admin/products"] });
    },
    onError: (err: AxiosError<{ error: string }>) => toast.error(err.response?.data?.error || "Delete failed"),
  });

  const openCreate = () => {
    setEditItem(null);
    setFormData({ Available: true, Currency: "USD", Tags: "[]", Images: "[]" });
    setDialogOpen(true);
  };

  const openEdit = (item: Product) => {
    setEditItem(item);
    setFormData({
      ...item,
      Tags: JSON.stringify(item.Tags || []),
      Images: JSON.stringify(item.Images || []),
    });
    setDialogOpen(true);
  };

  const products = data?.products || [];
  const pagination = { page: data?.page || 1, pages: data?.pages || 1, total: data?.total || 0 };
  const hasFilters = search || genderFilter || categoryFilter || availableFilter || captionFilter;

  const clearFilters = () => {
    setSearch(""); setGenderFilter(""); setCategoryFilter(""); setAvailableFilter(""); setCaptionFilter(""); setPage(1);
  };

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-serif font-semibold text-foreground">Products</h1>
          <p className="text-sm text-muted-foreground mt-1">Total tracking: {pagination.total} products</p>
        </div>
        <Button onClick={openCreate} size="sm" className="gap-1.5">
          <Plus className="h-3.5 w-3.5" /> Add
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-6 p-4 bg-card border border-border rounded-md">
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Search</Label>
          <Input type="text" placeholder="Search..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} className="h-8 w-40" />
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Gender</Label>
          <Select value={genderFilter || undefined} onValueChange={(val) => { setGenderFilter(val); setPage(1); }}>
            <SelectTrigger className="h-8 w-28"><SelectValue placeholder="All" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="male">Male</SelectItem>
              <SelectItem value="female">Female</SelectItem>
              <SelectItem value="unisex">Unisex</SelectItem>
              <SelectItem value="kids">Kids</SelectItem>
              <SelectItem value="unknown">Unknown</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Category</Label>
          <Select value={categoryFilter || undefined} onValueChange={(val) => { setCategoryFilter(val); setPage(1); }}>
            <SelectTrigger className="h-8 w-32"><SelectValue placeholder="All" /></SelectTrigger>
            <SelectContent>
              {fashionCategories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Status</Label>
          <Select value={availableFilter || undefined} onValueChange={(val) => { setAvailableFilter(val); setPage(1); }}>
            <SelectTrigger className="h-8 w-32"><SelectValue placeholder="All" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="true">Available</SelectItem>
              <SelectItem value="false">Unavailable</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Caption</Label>
          <Select value={captionFilter || undefined} onValueChange={(val) => { setCaptionFilter(val); setPage(1); }}>
            <SelectTrigger className="h-8 w-32"><SelectValue placeholder="All" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="true">Has caption</SelectItem>
              <SelectItem value="false">No caption</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters} className="h-8 gap-1">
            <X className="h-3 w-3" /> Clear
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="text-center py-20 text-muted-foreground text-sm">Loading…</div>
      ) : products.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground text-sm">No records found</div>
      ) : (
        <div className="border border-border rounded-md overflow-hidden zen-shadow overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-card hover:bg-card">
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Title</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Store</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Brand</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Price</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Category</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Caption</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Gender</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Status</TableHead>
                <TableHead className="w-20 text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((p) => (
                <TableRow key={p.ID} className="hover:bg-secondary/30">
                  <TableCell className="text-sm py-3">{p.Title}</TableCell>
                  <TableCell className="text-sm py-3">
                    <div className="text-xs">
                      <div className="font-medium">{p.Store?.Name || "Unnamed"}</div>
                      <div className="text-muted-foreground">{p.Store?.Domain || "—"}</div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm py-3">{p.Brand}</TableCell>
                  <TableCell className="text-sm py-3">{p.Currency || "USD"} {p.Price ?? 0}</TableCell>
                  <TableCell className="text-sm py-3">{p.Category}</TableCell>
                  <TableCell className="text-sm py-3">
                    <span className="max-w-[150px] truncate block" title={p.Caption || undefined}>{p.Caption || "—"}</span>
                  </TableCell>
                  <TableCell className="text-sm py-3">{p.Gender}</TableCell>
                  <TableCell className="text-sm py-3">
                    <span className={p.Available ? "text-green-600" : "text-muted-foreground"}>{p.Available ? "Available" : "Unavailable"}</span>
                  </TableCell>
                  <TableCell className="py-3">
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground" onClick={() => setHistoryId(p.ID)} title="Price History">
                        <LineChartIcon className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground" onClick={() => openEdit(p)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => setDeleteId(p.ID)}>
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
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif">{editItem ? "Edit" : "Create"} Product</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => {
            e.preventDefault();
            let parsedTags = [];
            let parsedImages = [];
            try {
              parsedTags = formData.Tags ? JSON.parse(formData.Tags as string) : [];
              parsedImages = formData.Images ? JSON.parse(formData.Images as string) : [];
            } catch {
              toast.error("Invalid JSON in Tags or Images");
              return;
            }

            const body = {
              url: formData.URL,
              title: formData.Title,
              brand: formData.Brand,
              price: Number(formData.Price),
              compare_at_price: formData.CompareAtPrice ? Number(formData.CompareAtPrice) : null,
              currency: formData.Currency,
              color: formData.Color,
              fabric: formData.Fabric,
              fit: formData.Fit,
              gender: formData.Gender,
              category: formData.Category,
              desc: formData.Desc,
              caption: formData.Caption,
              tags: parsedTags,
              images: parsedImages,
              available: formData.Available,
            };

            if (editItem) updateMutation.mutate({ id: editItem.ID, body });
            else createMutation.mutate(body);
          }} className="space-y-4 mt-2">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs uppercase text-muted-foreground">URL</Label>
                <Input required type="url" className="h-10 bg-card" value={formData.URL || ""} onChange={e => setFormData({ ...formData, URL: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs uppercase text-muted-foreground">Title</Label>
                <Input required className="h-10 bg-card" value={formData.Title || ""} onChange={e => setFormData({ ...formData, Title: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs uppercase text-muted-foreground">Brand</Label>
                <Input className="h-10 bg-card" value={formData.Brand || ""} onChange={e => setFormData({ ...formData, Brand: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs uppercase text-muted-foreground">Price</Label>
                <Input required type="number" step="any" className="h-10 bg-card" value={formData.Price || ""} onChange={e => setFormData({ ...formData, Price: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs uppercase text-muted-foreground">Compare-at Price</Label>
                <Input type="number" step="any" className="h-10 bg-card" value={formData.CompareAtPrice || ""} onChange={e => setFormData({ ...formData, CompareAtPrice: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs uppercase text-muted-foreground">Currency</Label>
                <Input className="h-10 bg-card" value={formData.Currency || ""} onChange={e => setFormData({ ...formData, Currency: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs uppercase text-muted-foreground">Color</Label>
                <Input className="h-10 bg-card" value={formData.Color || ""} onChange={e => setFormData({ ...formData, Color: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs uppercase text-muted-foreground">Fabric</Label>
                <Input className="h-10 bg-card" value={formData.Fabric || ""} onChange={e => setFormData({ ...formData, Fabric: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs uppercase text-muted-foreground">Fit</Label>
                <Input className="h-10 bg-card" value={formData.Fit || ""} onChange={e => setFormData({ ...formData, Fit: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs uppercase text-muted-foreground">Gender</Label>
                <Select value={formData.Gender || undefined} onValueChange={v => setFormData({ ...formData, Gender: v })}>
                  <SelectTrigger className="h-10 bg-card"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="male">Male</SelectItem>
                    <SelectItem value="female">Female</SelectItem>
                    <SelectItem value="unisex">Unisex</SelectItem>
                    <SelectItem value="kids">Kids</SelectItem>
                    <SelectItem value="unknown">Unknown</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs uppercase text-muted-foreground">Category</Label>
                <Select value={formData.Category || undefined} onValueChange={v => setFormData({ ...formData, Category: v })}>
                  <SelectTrigger className="h-10 bg-card"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {fashionCategories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Description</Label>
              <textarea className="flex min-h-[60px] w-full rounded-md border border-input bg-card px-3 py-2 text-sm" value={formData.Desc || ""} onChange={e => setFormData({ ...formData, Desc: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Caption</Label>
              <textarea className="flex min-h-[60px] w-full rounded-md border border-input bg-card px-3 py-2 text-sm" value={formData.Caption || ""} onChange={e => setFormData({ ...formData, Caption: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Tags (JSON)</Label>
              <textarea className="flex min-h-[60px] w-full rounded-md border border-input bg-card px-3 py-2 text-sm font-mono" value={formData.Tags || ""} onChange={e => setFormData({ ...formData, Tags: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Images (JSON)</Label>
              <textarea className="flex min-h-[60px] w-full rounded-md border border-input bg-card px-3 py-2 text-sm font-mono" value={formData.Images || ""} onChange={e => setFormData({ ...formData, Images: e.target.value })} />
            </div>

            <div className="flex items-center space-x-2 h-10">
              <input type="checkbox" id="available" checked={!!formData.Available} onChange={e => setFormData({ ...formData, Available: e.target.checked })} className="h-4 w-4 rounded" />
              <Label htmlFor="available" className="text-sm font-normal cursor-pointer">Available</Label>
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

      <Dialog open={historyId !== null} onOpenChange={(open) => !open && setHistoryId(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="font-serif">Price History</DialogTitle>
          </DialogHeader>
          <div className="h-[300px] w-full pt-4">
            {isLoadingHistory ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">Loading history...</div>
            ) : !priceHistory || priceHistory.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-muted-foreground">No price history available</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={priceHistory.map(p => ({
                  ...p,
                  date: new Date(p.SeenAt).toLocaleDateString()
                }))}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" fontSize={12} />
                  <YAxis fontSize={12} />
                  <RechartsTooltip />
                  <Line type="stepAfter" dataKey="Price" stroke="#2563eb" strokeWidth={2} dot={false} />
                  <Line type="stepAfter" dataKey="CompareAtPrice" stroke="#93c5fd" strokeWidth={2} dot={false} strokeDasharray="5 5" />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Products;
