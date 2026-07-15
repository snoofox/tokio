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
import { Plus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AxiosError } from "axios";

interface Setting {
  Key: string;
  Value: string;
}

const Settings = () => {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editItem, setEditItem] = useState<Setting | null>(null);
  const [deleteKey, setDeleteKey] = useState<string | null>(null);

  const [formData, setFormData] = useState<Partial<Setting>>({});

  const { data, isLoading } = useQuery<{ settings: Setting[] }>({
    queryKey: ["/admin/settings"],
  });

  const upsertMutation = useMutation({
    mutationFn: async (body: unknown) =>
      await http.put("/admin/settings", body),
    onSuccess: () => {
      toast.success("Saved successfully");
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/admin/settings"] });
    },
    onError: (err: AxiosError<{ error: string }>) =>
      toast.error(err.response?.data?.error || "Save failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (key: string) =>
      await http.delete(`/admin/settings/${key}`),
    onSuccess: () => {
      toast.success("Deleted successfully");
      setDeleteKey(null);
      queryClient.invalidateQueries({ queryKey: ["/admin/settings"] });
    },
    onError: (err: AxiosError<{ error: string }>) =>
      toast.error(err.response?.data?.error || "Delete failed"),
  });

  const openCreate = () => {
    setEditItem(null);
    setFormData({});
    setDialogOpen(true);
  };

  const openEdit = (item: Setting) => {
    setEditItem(item);
    setFormData({ ...item });
    setDialogOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.Key || !formData.Value)
      return toast.error("Key and Value are required");
    upsertMutation.mutate({ key: formData.Key, value: formData.Value });
  };

  const settings = data?.settings || [];

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-serif font-semibold text-foreground">
          Global Settings
        </h1>
        <Button onClick={openCreate} size="sm" className="gap-1.5">
          <Plus className="h-3.5 w-3.5" />
          Add Setting
        </Button>
      </div>

      <div className="mb-6 p-4 bg-card border border-border rounded-md text-sm text-muted-foreground">
        Use this page to manage dynamic configuration keys like{" "}
        <code className="text-foreground">signup_credits</code>.
      </div>

      {isLoading ? (
        <div className="text-center py-20 text-muted-foreground text-sm">
          Loading…
        </div>
      ) : settings.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground text-sm">
          No settings found
        </div>
      ) : (
        <div className="border border-border rounded-md overflow-hidden zen-shadow overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-card hover:bg-card">
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10 w-1/3">
                  Key
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10 w-1/2">
                  Value
                </TableHead>
                <TableHead className="w-20 text-xs uppercase tracking-wider text-muted-foreground font-medium h-10 text-right">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {settings.map((s) => (
                <TableRow key={s.Key} className="hover:bg-secondary/30">
                  <TableCell className="text-sm py-3 font-mono text-muted-foreground">
                    {s.Key}
                  </TableCell>
                  <TableCell className="text-sm py-3">{s.Value}</TableCell>
                  <TableCell className="py-3">
                    <div className="flex gap-1 justify-end">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-foreground"
                        onClick={() => openEdit(s)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => setDeleteKey(s.Key)}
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

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-serif">
              {editItem ? "Edit" : "Create"} Setting
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Key
              </Label>
              <Input
                required
                className="h-10 bg-card font-mono"
                value={formData.Key || ""}
                onChange={(e) =>
                  setFormData({ ...formData, Key: e.target.value })
                }
                disabled={!!editItem}
                placeholder="e.g. signup_credits"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                Value
              </Label>
              <Input
                required
                className="h-10 bg-card"
                value={formData.Value || ""}
                onChange={(e) =>
                  setFormData({ ...formData, Value: e.target.value })
                }
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={upsertMutation.isPending}>
                {upsertMutation.isPending ? "Saving…" : "Save"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={deleteKey !== null}
        onOpenChange={() => setDeleteKey(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="font-serif">
              Delete setting?
            </AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteKey && deleteMutation.mutate(deleteKey)}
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

export default Settings;
