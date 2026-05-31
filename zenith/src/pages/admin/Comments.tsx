import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import http from "@/lib/http";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Trash2, ChevronLeft, ChevronRight, X } from "lucide-react";
import { toast } from "sonner";
import { AxiosError } from "axios";

interface Comment {
  ID: number;
  UserID: number;
  ProductID: string;
  Text: string;
  CreatedAt: string;
  User: { ID: number; Name: string; Avatar?: string };
}

interface PaginatedResponse<T> {
  comments: T[];
  total: number;
  pages: number;
  page: number;
}

const Comments = () => {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [userIdFilter, setUserIdFilter] = useState("");
  const [productIdFilter, setProductIdFilter] = useState("");
  const [deleteId, setDeleteId] = useState<number | null>(null);

  const { data, isLoading } = useQuery<PaginatedResponse<Comment>>({
    queryKey: ["/admin/comments", { page, userId: userIdFilter, productId: productIdFilter }],
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => await http.delete(`/admin/comments/${id}`),
    onSuccess: () => {
      toast.success("Comment deleted");
      setDeleteId(null);
      queryClient.invalidateQueries({ queryKey: ["/admin/comments"] });
    },
    onError: (err: AxiosError<{ error: string }>) => toast.error(err.response?.data?.error || "Delete failed"),
  });

  const comments = data?.comments || [];
  const pagination = { page: data?.page || 1, pages: data?.pages || 1, total: data?.total || 0 };
  const hasFilters = userIdFilter || productIdFilter;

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
          <Input type="text" placeholder="Search..." value={userIdFilter} onChange={(e) => { setUserIdFilter(e.target.value); setPage(1); }} className="h-8 w-32" />
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Product ID</Label>
          <Input type="text" placeholder="Search..." value={productIdFilter} onChange={(e) => { setProductIdFilter(e.target.value); setPage(1); }} className="h-8 w-32" />
        </div>
        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={() => { setUserIdFilter(""); setProductIdFilter(""); setPage(1); }} className="h-8 gap-1">
            <X className="h-3 w-3" /> Clear
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="text-center py-20 text-muted-foreground text-sm">Loading…</div>
      ) : comments.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground text-sm">No comments found</div>
      ) : (
        <div className="border border-border rounded-md overflow-hidden zen-shadow overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-card hover:bg-card">
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10 w-16">ID</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">User</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Product</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Text</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10 w-28">Date</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10 w-16">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {comments.map((c) => (
                <TableRow key={c.ID} className="hover:bg-secondary/30">
                  <TableCell className="text-sm py-3 font-mono text-xs">{c.ID}</TableCell>
                  <TableCell className="text-sm py-3">
                    <div>
                      <div className="font-medium">{c.User?.Name || `User ${c.UserID}`}</div>
                      <div className="text-xs text-muted-foreground">ID: {c.UserID}</div>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm py-3"><span className="font-mono text-xs">{c.ProductID}</span></TableCell>
                  <TableCell className="text-sm py-3"><span className="line-clamp-2 max-w-xs">{c.Text || "—"}</span></TableCell>
                  <TableCell className="text-sm py-3 text-muted-foreground">{new Date(c.CreatedAt).toLocaleDateString()}</TableCell>
                  <TableCell className="text-sm py-3">
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => setDeleteId(c.ID)} title="Delete">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {pagination.pages > 1 && (
        <div className="flex items-center justify-between mt-4 px-2">
          <p className="text-sm text-muted-foreground">{pagination.total} total comments</p>
          <div className="flex items-center gap-1">
            <Button variant="outline" size="icon" className="h-8 w-8" disabled={pagination.page <= 1} onClick={() => setPage(p => p - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <div className="flex items-center gap-1 mx-2"><span className="text-sm">{pagination.page}</span><span className="text-sm text-muted-foreground">of</span><span className="text-sm">{pagination.pages}</span></div>
            <Button variant="outline" size="icon" className="h-8 w-8" disabled={pagination.page >= pagination.pages} onClick={() => setPage(p => p + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
      )}

      <AlertDialog open={deleteId !== null} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-serif">Delete comment?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently remove the comment.</AlertDialogDescription>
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

export default Comments;
