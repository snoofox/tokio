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
import { Pencil, Trash2, ChevronLeft, ChevronRight, X } from "lucide-react";
import { toast } from "sonner";
import { AxiosError } from "axios";

interface User {
  ID: number;
  Email: string;
  Name: string;
  Role: string;
  Currency: string;
  Age: number;
  Gender: string;
  Caption: string;
  Verified: boolean;
  Notify: boolean;
}

interface PaginatedResponse<T> {
  users: T[];
  total: number;
  pages: number;
  page: number;
}

const UsersPage = () => {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editItem, setEditItem] = useState<User | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);

  type UserForm = Partial<Omit<User, "Age">> & { Age?: string | number };
  const [formData, setFormData] = useState<UserForm>({});

  const { data, isLoading } = useQuery<PaginatedResponse<User>>({
    queryKey: ["/admin/users", { page, search, role: roleFilter }],
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, body }: { id: number; body: unknown }) =>
      await http.patch(`/admin/users/${id}`, body),
    onSuccess: () => {
      toast.success("Updated successfully");
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/admin/users"] });
    },
    onError: (err: AxiosError<{ error: string }>) =>
      toast.error(err.response?.data?.error || "Update failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => await http.delete(`/admin/users/${id}`),
    onSuccess: () => {
      toast.success("Deleted successfully");
      setDeleteId(null);
      queryClient.invalidateQueries({ queryKey: ["/admin/users"] });
    },
    onError: (err: AxiosError<{ error: string }>) =>
      toast.error(err.response?.data?.error || "Delete failed"),
  });

  const openEdit = (item: User) => {
    setEditItem(item);
    setFormData({ ...item });
    setDialogOpen(true);
  };

  const users = data?.users || [];
  const pagination = {
    page: data?.page || 1,
    pages: data?.pages || 1,
    total: data?.total || 0,
  };

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-serif font-semibold text-foreground">
          Users
        </h1>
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
          <Label className="text-xs text-muted-foreground">Role</Label>
          <Select
            value={roleFilter || undefined}
            onValueChange={(val) => {
              setRoleFilter(val);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-8 w-32">
              <SelectValue placeholder="All" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="admin">Admin</SelectItem>
              <SelectItem value="user">User</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {(search || roleFilter) && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearch("");
              setRoleFilter("");
              setPage(1);
            }}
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
      ) : users.length === 0 ? (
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
                  Email
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Role
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Currency
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Gender
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Age
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Verified
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Notify
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Caption
                </TableHead>
                <TableHead className="w-20 text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.ID} className="hover:bg-secondary/30">
                  <TableCell className="text-sm py-3">{u.ID}</TableCell>
                  <TableCell className="text-sm py-3">{u.Name}</TableCell>
                  <TableCell className="text-sm py-3">{u.Email}</TableCell>
                  <TableCell className="text-sm py-3">
                    <span
                      className={
                        u.Role === "admin" ? "text-blue-600 font-medium" : ""
                      }
                    >
                      {u.Role}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm py-3">{u.Currency}</TableCell>
                  <TableCell className="text-sm py-3">{u.Gender}</TableCell>
                  <TableCell className="text-sm py-3">{u.Age}</TableCell>
                  <TableCell className="text-sm py-3">
                    <span className={u.Verified ? "text-green-600 font-medium" : ""}>
                      {u.Verified ? "Yes" : "No"}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm py-3">{u.Notify ? "Yes" : "No"}</TableCell>
                  <TableCell className="text-sm py-3 max-w-[150px] truncate" title={u.Caption}>{u.Caption || "-"}</TableCell>
                  <TableCell className="py-3">
                    <div className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-foreground"
                        onClick={() => openEdit(u)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => setDeleteId(u.ID)}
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
            <DialogTitle className="font-serif">Edit User</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const body: Record<string, string | number | boolean | undefined> = {
                name: formData.Name,
                role: formData.Role,
                currency: formData.Currency,
                gender: formData.Gender,
                caption: formData.Caption,
              };
              if (formData.Age !== undefined && formData.Age !== "") {
                body.age = parseInt(formData.Age as string, 10);
              }
              if (formData.Verified !== undefined) {
                body.verified = String(formData.Verified) === "true";
              }
              if (formData.Notify !== undefined) {
                body.notify = String(formData.Notify) === "true";
              }
              if (editItem) updateMutation.mutate({ id: editItem.ID, body });
            }}
            className="space-y-4 mt-2"
          >
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">
                Name
              </Label>
              <Input
                className="h-10 bg-card"
                value={formData.Name || ""}
                onChange={(e) =>
                  setFormData({ ...formData, Name: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">
                Role
              </Label>
              <Select
                value={formData.Role || undefined}
                onValueChange={(v) => setFormData({ ...formData, Role: v })}
              >
                <SelectTrigger className="h-10 bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="user">User</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
                <Label htmlFor="currency" className="text-sm font-medium">
                  Currency
                </Label>
                <Input
                  id="currency"
                  value={formData.Currency || ""}
                  onChange={(e) =>
                    setFormData({ ...formData, Currency: e.target.value })
                  }
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">
                Age
              </Label>
              <Input
                type="number"
                className="h-10 bg-card"
                value={formData.Age || ""}
                onChange={(e) =>
                  setFormData({ ...formData, Age: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">
                Gender
              </Label>
              <Select
                value={formData.Gender || undefined}
                onValueChange={(v) => setFormData({ ...formData, Gender: v })}
              >
                <SelectTrigger className="h-10 bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="male">Male</SelectItem>
                  <SelectItem value="female">Female</SelectItem>
                  <SelectItem value="unisex">Unisex</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">
                Caption
              </Label>
              <Input
                className="h-10 bg-card"
                value={formData.Caption || ""}
                onChange={(e) =>
                  setFormData({ ...formData, Caption: e.target.value })
                }
              />
            </div>
            <div className="flex gap-4">
              <div className="space-y-1.5 flex-1">
                <Label className="text-xs uppercase text-muted-foreground">
                  Verified
                </Label>
                <Select
                  value={
                    formData.Verified !== undefined
                      ? String(formData.Verified)
                      : undefined
                  }
                  onValueChange={(v) =>
                    setFormData({ ...formData, Verified: v === "true" })
                  }
                >
                  <SelectTrigger className="h-10 bg-card">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="true">Yes</SelectItem>
                    <SelectItem value="false">No</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 flex-1">
                <Label className="text-xs uppercase text-muted-foreground">
                  Notify
                </Label>
                <Select
                  value={
                    formData.Notify !== undefined
                      ? String(formData.Notify)
                      : undefined
                  }
                  onValueChange={(v) =>
                    setFormData({ ...formData, Notify: v === "true" })
                  }
                >
                  <SelectTrigger className="h-10 bg-card">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="true">Yes</SelectItem>
                    <SelectItem value="false">No</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={updateMutation.isPending}>
                {updateMutation.isPending ? "Saving…" : "Save"}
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

export default UsersPage;
