import { useState } from "react";
import { useSWRConfig } from "swr";
import { useAdminResource, useAdminFilters } from "@/hooks/use-admin";
import { apiFetch } from "@/lib/api";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Check, X, Trash2, ChevronLeft, ChevronRight, Star, ImageIcon } from "lucide-react";
import { toast } from "sonner";

interface ReviewImage {
  ID: number;
  URL: string;
}

interface Review {
  ID: number;
  UserID: number;
  ProductID: string;
  Rating: number;
  Text: string;
  Status: string;
  CreatedAt: string;
  User: { ID: number; Name: string; Avatar?: string };
  Images?: ReviewImage[];
  [key: string]: unknown;
}

const statusOptions = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

const ratingOptions = [
  { value: "5", label: "5 Stars" },
  { value: "4", label: "4 Stars" },
  { value: "3", label: "3 Stars" },
  { value: "2", label: "2 Stars" },
  { value: "1", label: "1 Star" },
];

const Stars = ({ rating }: { rating: number }) => (
  <div className="flex gap-0.5">
    {[1, 2, 3, 4, 5].map((s) => (
      <Star
        key={s}
        className={`h-3.5 w-3.5 ${s <= rating ? "fill-amber-400 text-amber-400" : "text-muted-foreground"}`}
      />
    ))}
  </div>
);

const StatusBadge = ({ status }: { status: string }) => {
  const variants: Record<string, string> = {
    pending: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200",
    approved: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
    rejected: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
  };
  return (
    <Badge variant="outline" className={`text-xs ${variants[status] || ""}`}>
      {status}
    </Badge>
  );
};

const Reviews = () => {
  const { mutate: globalMutate } = useSWRConfig();
  const [page, setPage] = useState(1);
  const { filters, setFilter, clearFilters } = useAdminFilters();
  const { data, pagination, isLoading, refresh } = useAdminResource<Review>("reviews", page, filters);

  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<number | null>(null);

  const handleFilterChange = (key: string, value: string) => {
    setFilter(key, value);
    setPage(1);
  };

  const handleStatusChange = async (id: number, status: string) => {
    setActionLoading(id);
    try {
      await apiFetch(`/admin/reviews/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      toast.success(`Review ${status}`);
      refresh();
      globalMutate((key: string) => key.startsWith("/admin/reviews"));
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Action failed");
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await apiFetch(`/admin/reviews/${deleteId}`, { method: "DELETE" });
      toast.success("Review deleted");
      refresh();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Delete failed");
    }
    setDeleteId(null);
  };

  const hasActiveFilters = Object.values(filters).some((v) => v);

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-serif font-semibold text-foreground">Reviews</h1>
        <div className="flex gap-2 text-sm text-muted-foreground">
          <span>{pagination.total} total</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-6 p-4 bg-card border border-border rounded-md">
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">User ID</Label>
          <Input
            type="text"
            placeholder="Search..."
            value={filters.userId || ""}
            onChange={(e) => handleFilterChange("userId", e.target.value)}
            className="h-8 w-32"
          />
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Product ID</Label>
          <Input
            type="text"
            placeholder="Search..."
            value={filters.productId || ""}
            onChange={(e) => handleFilterChange("productId", e.target.value)}
            className="h-8 w-32"
          />
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Status</Label>
          <Select
            value={filters.status || undefined}
            onValueChange={(v) => handleFilterChange("status", v)}
          >
            <SelectTrigger className="h-8 w-32">
              <SelectValue placeholder="All" />
            </SelectTrigger>
            <SelectContent>
              {statusOptions.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Rating</Label>
          <Select
            value={filters.rating || undefined}
            onValueChange={(v) => handleFilterChange("rating", v)}
          >
            <SelectTrigger className="h-8 w-28">
              <SelectValue placeholder="All" />
            </SelectTrigger>
            <SelectContent>
              {ratingOptions.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {hasActiveFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters} className="h-8 gap-1">
            <X className="h-3 w-3" />
            Clear
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="text-center py-20 text-muted-foreground text-sm">Loading…</div>
      ) : data.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground text-sm">No reviews found</div>
      ) : (
        <div className="border border-border rounded-md overflow-hidden zen-shadow overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-card hover:bg-card">
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10 w-16">
                  ID
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  User
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Product
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10 w-28">
                  Rating
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Text
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10 w-20">
                  Photos
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10 w-24">
                  Status
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10 w-40">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((r) => (
                <TableRow key={r.ID} className="hover:bg-secondary/30">
                  <TableCell className="text-sm py-3 font-mono text-xs">{r.ID}</TableCell>
                  <TableCell className="text-sm py-3">
                    <div>
                      <div className="font-medium">{r.User?.Name || `User ${r.UserID}`}</div>
                      <div className="text-xs text-muted-foreground">ID: {r.UserID}</div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm py-3">
                    <span className="font-mono text-xs">{r.ProductID}</span>
                  </TableCell>
                  <TableCell className="text-sm py-3">
                    <Stars rating={r.Rating} />
                  </TableCell>
                  <TableCell className="text-sm py-3">
                    <span className="line-clamp-2 max-w-xs">{r.Text || "—"}</span>
                  </TableCell>
                  <TableCell className="text-sm py-3">
                    {r.Images && r.Images.length > 0 ? (
                      <button
                        onClick={() => setImagePreview(r.Images![0].URL)}
                        className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                      >
                        <ImageIcon className="h-3.5 w-3.5" />
                        {r.Images.length}
                      </button>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm py-3">
                    <StatusBadge status={r.Status} />
                  </TableCell>
                  <TableCell className="text-sm py-3">
                    <div className="flex gap-1">
                      {r.Status !== "approved" && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-green-600 hover:text-green-700 hover:bg-green-50"
                          onClick={() => handleStatusChange(r.ID, "approved")}
                          disabled={actionLoading === r.ID}
                          title="Approve"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {r.Status !== "rejected" && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-amber-600 hover:text-amber-700 hover:bg-amber-50"
                          onClick={() => handleStatusChange(r.ID, "rejected")}
                          disabled={actionLoading === r.ID}
                          title="Reject"
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => setDeleteId(r.ID)}
                        title="Delete"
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

      {pagination && pagination.pages > 1 && (
        <div className="flex items-center justify-between mt-4 px-2">
          <p className="text-sm text-muted-foreground">{pagination.total} total reviews</p>
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              disabled={pagination.page <= 1}
              onClick={() => setPage(pagination.page - 1)}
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
              onClick={() => setPage(pagination.page + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Image Preview */}
      <Dialog open={!!imagePreview} onOpenChange={() => setImagePreview(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif">Review Photo</DialogTitle>
          </DialogHeader>
          {imagePreview && (
            <img
              src={imagePreview}
              alt="Review"
              className="w-full rounded-md border border-border"
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-serif">Delete review?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the review and its photos.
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
};

export default Reviews;
