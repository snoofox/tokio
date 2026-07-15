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
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ChevronLeft, ChevronRight, Gift } from "lucide-react";
import { toast } from "sonner";

interface CreditStats {
  total_users: number;
  users_with_credits: number;
  total_purchasers: number;
  total_revenue: number;
  total_credits_issued: number;
  total_credits_spent: number;
}

interface SpendBreakdown {
  kind: string;
  total: number;
  count: number;
}

interface TopUser {
  user_id: number;
  email: string;
  name: string;
  balance?: number;
  spent?: number;
}

interface Transaction {
  ID: number;
  UserID: number;
  Delta: number;
  Kind: string;
  Ref: string;
  CreatedAt: string;
  Email: string;
  Name: string;
}

interface AnalyticsResponse {
  stats: CreditStats;
  spend_breakdown: SpendBreakdown[];
  top_spenders: TopUser[];
  top_balances: TopUser[];
}

interface TransactionsResponse {
  transactions: Transaction[];
  page: number;
  total: number;
  pages: number;
}

const StatCard = ({ label, value, sub }: { label: string; value: string | number; sub?: string }) => (
  <div className="bg-card border border-border rounded-md p-4 flex flex-col gap-1">
    <p className="text-xs uppercase tracking-wider text-muted-foreground font-medium">{label}</p>
    <p className="text-2xl font-serif font-semibold text-foreground">{value}</p>
    {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
  </div>
);

const Credits = () => {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const [grantOpen, setGrantOpen] = useState(false);
  const [grantForm, setGrantForm] = useState({ user_id: "", amount: "", note: "" });

  const { data: analytics, isLoading: analyticsLoading } = useQuery<AnalyticsResponse>({
    queryKey: ["/admin/credits/analytics"],
  });

  const { data: txData, isLoading: txLoading } = useQuery<TransactionsResponse>({
    queryKey: ["/admin/credits/transactions", { page }],
  });

  const stats = analytics?.stats;
  const breakdown = analytics?.spend_breakdown || [];
  const topSpenders = analytics?.top_spenders || [];
  const topBalances = analytics?.top_balances || [];
  const txs = txData?.transactions || [];
  const pagination = { page: txData?.page || 1, pages: txData?.pages || 1, total: txData?.total || 0 };

  const grantMutation = useMutation({
    mutationFn: (body: { user_id: number; amount: number; note: string }) =>
      http.post("/admin/credits/grant", body),
    onSuccess: () => {
      toast.success("Credits granted successfully");
      setGrantOpen(false);
      setGrantForm({ user_id: "", amount: "", note: "" });
      qc.invalidateQueries({ queryKey: ["/admin/credits/analytics"] });
      qc.invalidateQueries({ queryKey: ["/admin/credits/transactions"] });
    },
    onError: () => toast.error("Failed to grant credits"),
  });

  return (
    <div className="animate-fade-in space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-serif font-semibold text-foreground">Credits</h1>
        <Button size="sm" className="gap-2" onClick={() => setGrantOpen(true)}>
          <Gift className="h-4 w-4" />
          Grant Credits
        </Button>
      </div>

      {/* Stats */}
      {analyticsLoading ? (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bg-card border border-border rounded-md p-4 h-20 animate-pulse" />
          ))}
        </div>
      ) : stats && (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <StatCard label="Total Users" value={stats.total_users.toLocaleString()} />
          <StatCard label="Users with Credits" value={stats.users_with_credits.toLocaleString()} sub={`${((stats.users_with_credits / (stats.total_users || 1)) * 100).toFixed(1)}% of users`} />
          <StatCard label="Total Purchasers" value={stats.total_purchasers.toLocaleString()} sub={`${((stats.total_purchasers / (stats.total_users || 1)) * 100).toFixed(1)}% of users`} />
          <StatCard label="Total Revenue" value={`$${stats.total_revenue.toFixed(2)}`} />
          <StatCard label="Credits Issued" value={stats.total_credits_issued.toLocaleString()} />
          <StatCard label="Credits Spent" value={stats.total_credits_spent.toLocaleString()} sub={`${((stats.total_credits_spent / (stats.total_credits_issued || 1)) * 100).toFixed(1)}% utilisation`} />
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Spend Breakdown */}
        <div className="bg-card border border-border rounded-md overflow-hidden">
          <div className="px-4 py-3 border-b border-border">
            <p className="text-sm font-semibold">Spend Breakdown</p>
          </div>
          {breakdown.length === 0 ? (
            <p className="text-sm text-muted-foreground p-4">No data</p>
          ) : (
            <div className="divide-y divide-border">
              {breakdown.map((b) => (
                <div key={b.kind} className="flex items-center justify-between px-4 py-3">
                  <div>
                    <p className="text-sm font-medium capitalize">{b.kind}</p>
                    <p className="text-xs text-muted-foreground">{b.count} transactions</p>
                  </div>
                  <p className="text-sm font-semibold">{b.total.toLocaleString()} CR</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Spenders */}
        <div className="bg-card border border-border rounded-md overflow-hidden">
          <div className="px-4 py-3 border-b border-border">
            <p className="text-sm font-semibold">Top Spenders</p>
          </div>
          {topSpenders.length === 0 ? (
            <p className="text-sm text-muted-foreground p-4">No data</p>
          ) : (
            <div className="divide-y divide-border">
              {topSpenders.map((u, i) => (
                <div key={u.user_id} className="flex items-center justify-between px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground w-4">{i + 1}</span>
                    <div>
                      <p className="text-sm font-medium">{u.name || "—"}</p>
                      <p className="text-xs text-muted-foreground">{u.email}</p>
                    </div>
                  </div>
                  <p className="text-sm font-semibold">{(u.spent ?? 0).toLocaleString()} CR</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Balances */}
        <div className="bg-card border border-border rounded-md overflow-hidden">
          <div className="px-4 py-3 border-b border-border">
            <p className="text-sm font-semibold">Top Balances</p>
          </div>
          {topBalances.length === 0 ? (
            <p className="text-sm text-muted-foreground p-4">No data</p>
          ) : (
            <div className="divide-y divide-border">
              {topBalances.map((u, i) => (
                <div key={u.user_id} className="flex items-center justify-between px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground w-4">{i + 1}</span>
                    <div>
                      <p className="text-sm font-medium">{u.name || "—"}</p>
                      <p className="text-xs text-muted-foreground">{u.email}</p>
                    </div>
                  </div>
                  <p className="text-sm font-semibold">{(u.balance ?? 0).toLocaleString()} CR</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Transaction Log */}
      <div>
        <p className="text-sm font-semibold mb-3">Recent Transactions</p>
        {txLoading ? (
          <div className="text-center py-20 text-muted-foreground text-sm">Loading…</div>
        ) : txs.length === 0 ? (
          <div className="text-center py-20 text-muted-foreground text-sm">No transactions</div>
        ) : (
          <div className="border border-border rounded-md overflow-hidden overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-card hover:bg-card">
                  {["ID", "User", "Delta", "Kind", "Ref", "Date"].map((h) => (
                    <TableHead key={h} className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                      {h}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {txs.map((tx) => (
                  <TableRow key={tx.ID} className="hover:bg-secondary/30">
                    <TableCell className="text-sm py-3">{tx.ID}</TableCell>
                    <TableCell className="text-sm py-3">
                      <div>
                        <p className="font-medium">{tx.Name || "—"}</p>
                        <p className="text-xs text-muted-foreground">{tx.Email || "deleted user"}</p>
                      </div>
                    </TableCell>
                    <TableCell className={`text-sm py-3 font-semibold ${tx.Delta > 0 ? "text-green-600" : "text-red-500"}`}>
                      {tx.Delta > 0 ? "+" : ""}{tx.Delta}
                    </TableCell>
                    <TableCell className="text-sm py-3 capitalize">{tx.Kind}</TableCell>
                    <TableCell className="text-sm py-3 text-muted-foreground">{tx.Ref || "—"}</TableCell>
                    <TableCell className="text-sm py-3">
                      {tx.CreatedAt ? new Date(tx.CreatedAt).toLocaleDateString() : "—"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {pagination.pages > 1 && (
          <div className="flex items-center justify-between mt-4 px-2">
            <p className="text-sm text-muted-foreground">{pagination.total} total transactions</p>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="h-8 w-8" disabled={pagination.page <= 1} onClick={() => setPage((p) => p - 1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <div className="flex items-center gap-1 mx-2">
                <span className="text-sm">{pagination.page}</span>
                <span className="text-sm text-muted-foreground">of</span>
                <span className="text-sm">{pagination.pages}</span>
              </div>
              <Button variant="outline" size="icon" className="h-8 w-8" disabled={pagination.page >= pagination.pages} onClick={() => setPage((p) => p + 1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Grant Credits Dialog */}
      <Dialog open={grantOpen} onOpenChange={setGrantOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Grant Credits</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <Label>User ID</Label>
              <Input
                type="number"
                step={1}
                min={1}
                placeholder="e.g. 42"
                value={grantForm.user_id}
                onChange={(e) => setGrantForm((f) => ({ ...f, user_id: e.target.value }))}
              />
            </div>
            <div className="space-y-1">
              <Label>Amount</Label>
              <Input
                type="number"
                step={1}
                placeholder="e.g. 100"
                value={grantForm.amount}
                onChange={(e) => setGrantForm((f) => ({ ...f, amount: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground">Use a negative number to deduct credits.</p>
            </div>
            <div className="space-y-1">
              <Label>Note (optional)</Label>
              <Input
                placeholder="e.g. Compensation for issue"
                value={grantForm.note}
                onChange={(e) => setGrantForm((f) => ({ ...f, note: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGrantOpen(false)}>Cancel</Button>
            <Button
              onClick={() => {
                const uid = Math.trunc(Number(grantForm.user_id));
                const amt = Math.trunc(Number(grantForm.amount));
                if (!uid || !amt) return toast.error("User ID and amount are required");
                grantMutation.mutate({ user_id: uid, amount: amt, note: grantForm.note });
              }}
              disabled={grantMutation.isPending}
            >
              {grantMutation.isPending ? "Granting…" : "Grant"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Credits;
