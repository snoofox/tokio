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
import { Switch } from "@/components/ui/switch";
import { Plus, Pencil, Trash2, ChevronLeft, ChevronRight, X } from "lucide-react";
import { toast } from "sonner";
import { AxiosError } from "axios";

interface PlanLimit {
  ID: number;
  PlanID: number;
  FeatureID: number;
  Limit: number;
  IsEnabled: boolean;
}

interface Plan {
  ID: number;
  Name: string;
}

interface Feature {
  ID: number;
  Name: string;
  ResetInterval: string;
}

interface PaginatedResponse<T> {
  limits: T[];
  total: number;
  pages: number;
  page: number;
}

const PlanLimits = () => {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [planFilter, setPlanFilter] = useState<string>("");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editItem, setEditItem] = useState<PlanLimit | null>(null);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  
  type PlanLimitForm = { planId: string; featureId: string; limit: string; isEnabled: boolean };
  const [formData, setFormData] = useState<PlanLimitForm>({
    planId: "", featureId: "", limit: "", isEnabled: false
  });
  
  const { data, isLoading } = useQuery<PaginatedResponse<PlanLimit>>({
    queryKey: ["/admin/plan-limits", { page, planId: planFilter }],
  });

  const { data: plansData } = useQuery<{ plans: Plan[] }>({
    queryKey: ["/admin/plans"],
  });
  
  const { data: featuresData } = useQuery<{ features: Feature[] }>({
    queryKey: ["/admin/features"],
  });

  const plans = plansData?.plans || [];
  const features = featuresData?.features || [];

  const createMutation = useMutation({
    mutationFn: async (body: unknown) => await http.post("/admin/plan-limits", body),
    onSuccess: () => {
      toast.success("Created successfully");
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/admin/plan-limits"] });
    },
    onError: (err: AxiosError<{ error: string }>) => toast.error(err.response?.data?.error || "Creation failed"),
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, body }: { id: number; body: unknown }) => await http.patch(`/admin/plan-limits/${id}`, body),
    onSuccess: () => {
      toast.success("Updated successfully");
      setDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/admin/plan-limits"] });
    },
    onError: (err: AxiosError<{ error: string }>) => toast.error(err.response?.data?.error || "Update failed"),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => await http.delete(`/admin/plan-limits/${id}`),
    onSuccess: () => {
      toast.success("Deleted successfully");
      setDeleteId(null);
      queryClient.invalidateQueries({ queryKey: ["/admin/plan-limits"] });
    },
    onError: (err: AxiosError<{ error: string }>) => toast.error(err.response?.data?.error || "Delete failed"),
  });

  const openCreate = () => {
    setEditItem(null);
    setFormData({ planId: plans[0]?.ID.toString() || "", featureId: features[0]?.ID.toString() || "", limit: "0", isEnabled: false });
    setDialogOpen(true);
  };

  const openEdit = (item: PlanLimit) => {
    setEditItem(item);
    setFormData({ planId: item.PlanID.toString(), featureId: item.FeatureID.toString(), limit: item.Limit.toString(), isEnabled: item.IsEnabled });
    setDialogOpen(true);
  };

  const limits = data?.limits || [];
  const pagination = { page: data?.page || 1, pages: data?.pages || 1, total: data?.total || 0 };

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-serif font-semibold text-foreground">Plan Limits</h1>
        <Button onClick={openCreate} size="sm" className="gap-1.5">
          <Plus className="h-3.5 w-3.5" /> Add
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-6 p-4 bg-card border border-border rounded-md">
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Plan</Label>
          <Select value={planFilter || undefined} onValueChange={(val) => { setPlanFilter(val); setPage(1); }}>
            <SelectTrigger className="h-8 w-40"><SelectValue placeholder="All Plans" /></SelectTrigger>
            <SelectContent>
              {plans.map((p) => (
                <SelectItem key={p.ID} value={String(p.ID)}>{p.Name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {planFilter && (
          <Button variant="ghost" size="sm" onClick={() => { setPlanFilter(""); setPage(1); }} className="h-8 gap-1">
            <X className="h-3 w-3" /> Clear
          </Button>
        )}
      </div>

      {isLoading ? (
        <div className="text-center py-20 text-muted-foreground text-sm">Loading…</div>
      ) : limits.length === 0 ? (
        <div className="text-center py-20 text-muted-foreground text-sm">No records found</div>
      ) : (
        <div className="border border-border rounded-md overflow-hidden zen-shadow overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-card hover:bg-card">
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">ID</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Plan</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Feature</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Limit</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Enabled</TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Reset Interval</TableHead>
                <TableHead className="w-20 text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {limits.map((item) => {
                const plan = plans.find((p) => p.ID === item.PlanID);
                const feature = features.find((f) => f.ID === item.FeatureID);
                return (
                  <TableRow key={item.ID} className="hover:bg-secondary/30">
                    <TableCell className="text-sm py-3">{item.ID}</TableCell>
                    <TableCell className="text-sm py-3">{plan ? plan.Name : `Plan ${item.PlanID}`}</TableCell>
                    <TableCell className="text-sm py-3">{feature ? feature.Name : `Feature ${item.FeatureID}`}</TableCell>
                    <TableCell className="text-sm py-3">{item.Limit}</TableCell>
                    <TableCell className="text-sm py-3">{item.IsEnabled ? "Yes" : "No"}</TableCell>
                    <TableCell className="text-sm py-3">{feature ? feature.ResetInterval : "—"}</TableCell>
                    <TableCell className="py-3">
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground" onClick={() => openEdit(item)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-destructive" onClick={() => setDeleteId(item.ID)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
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
            <DialogTitle className="font-serif">{editItem ? "Edit" : "Create"} Plan Limit</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => {
            e.preventDefault();
            const body = {
              planId: Number(formData.planId),
              featureId: Number(formData.featureId),
              limit: Number(formData.limit),
              isEnabled: formData.isEnabled,
            };
            if (editItem) updateMutation.mutate({ id: editItem.ID, body });
            else createMutation.mutate(body);
          }} className="space-y-4 mt-2">
            <div className="space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Plan</Label>
              <Select value={formData.planId} onValueChange={v => setFormData({ ...formData, planId: v })}>
                <SelectTrigger className="h-10 bg-card"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {plans.map(p => <SelectItem key={p.ID} value={String(p.ID)}>{p.Name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Feature</Label>
              <Select value={formData.featureId} onValueChange={v => setFormData({ ...formData, featureId: v })}>
                <SelectTrigger className="h-10 bg-card"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {features.map(f => <SelectItem key={f.ID} value={String(f.ID)}>{f.Name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Limit</Label>
              <Input required type="number" className="h-10 bg-card" value={formData.limit} onChange={e => setFormData({ ...formData, limit: e.target.value })} />
            </div>

            <div className="flex items-center justify-between pt-2">
              <Label className="text-xs uppercase tracking-wider text-muted-foreground">Enabled</Label>
              <Switch checked={formData.isEnabled} onCheckedChange={checked => setFormData({ ...formData, isEnabled: checked })} />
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

export default PlanLimits;
