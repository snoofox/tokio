import { useState } from "react";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Trash2, ChevronLeft, ChevronRight, X } from "lucide-react";
import { toast } from "sonner";

interface Comment {
  ID: number;
  UserID: number;
  ProductID: string;
  Text: string;
  CreatedAt: string;
  User: { ID: number; Name: string; Avatar?: string };
  [key: string]: unknown;
}

const Comments = () => {
  const [page, setPage] = useState(1);
  const { filters, setFilter, clearFilters } = useAdminFilters();
  const { data, pagination, isLoading, refresh } = useAdminResource<Comment>("comments", page, filters);

  const [deleteId, setDeleteId] = useState<number | null>(null);

  const handleFilterChange = (key: string, value: string) => {
    setFilter(key, value);
    setPage(1);
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    try {
      await apiFetch(`/admin/comments/${deleteId}`, { method: "DELETE" });
      toast.success("Comment deleted");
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
        <h1 className="text-2xl font-serif font-semibold text-foreground">Comments</h1>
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
        <div className="text-center py-20 text-muted-foreground text-sm">No comments found</div>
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
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Text
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10 w-28">
                  Date
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10 w-16">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((c) => (
                <TableRow key={c.ID} className="hover:bg-secondary/30">
                  <TableCell className="text-sm py-3 font-mono text-xs">{c.ID}</TableCell>
                  <TableCell className="text-sm py-3">
                    <div>
                      <div className="font-medium">{c.User?.Name || `User ${c.UserID}`}</div>
                      <div className="text-xs text-muted-foreground">ID: {c.UserID}</div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm py-3">
                    <span className="font-mono text-xs">{c.ProductID}</span>
                  </TableCell>
                  <TableCell className="text-sm py-3">
                    <span className="line-clamp-2 max-w-xs">{c.Text || "—"}</span>
                  </TableCell>
                  <TableCell className="text-sm py-3 text-muted-foreground">
                    {new Date(c.CreatedAt).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-sm py-3">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-destructive"
                      onClick={() => setDeleteId(c.ID)}
                      title="Delete"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {pagination && pagination.pages > 1 && (
        <div className="flex items-center justify-between mt-4 px-2">
          <p className="text-sm text-muted-foreground">{pagination.total} total comments</p>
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

      <AlertDialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-serif">Delete comment?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the comment.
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

export default Comments;
