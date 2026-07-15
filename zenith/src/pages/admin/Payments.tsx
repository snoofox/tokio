import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
import { ChevronLeft, ChevronRight, X } from "lucide-react";

interface Payment {
  ID: number;
  UserID: number;
  PackID: number;
  Amount: number;
  Currency: string;
  Status: string;
  Platform: string;
  TransactionID: string;
  CreatedAt: string;
}

interface PaginatedResponse<T> {
  payments: T[];
  total: number;
  pages: number;
  page: number;
}

const Payments = () => {
  const [page, setPage] = useState(1);
  const [userIdFilter, setUserIdFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const { data, isLoading } = useQuery<PaginatedResponse<Payment>>({
    queryKey: [
      "/admin/payment-history",
      { page, userId: userIdFilter, status: statusFilter },
    ],
  });

  const payments = data?.payments || [];
  const pagination = {
    page: data?.page || 1,
    pages: data?.pages || 1,
    total: data?.total || 0,
  };
  const hasFilters = userIdFilter || statusFilter;

  return (
    <div className="animate-fade-in">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-serif font-semibold text-foreground">
          Payment History
        </h1>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-6 p-4 bg-card border border-border rounded-md">
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">User ID</Label>
          <Input
            type="text"
            placeholder="Search..."
            value={userIdFilter}
            onChange={(e) => {
              setUserIdFilter(e.target.value);
              setPage(1);
            }}
            className="h-8 w-40"
          />
        </div>
        <div className="flex items-center gap-2">
          <Label className="text-xs text-muted-foreground">Status</Label>
          <Select
            value={statusFilter || undefined}
            onValueChange={(val) => {
              setStatusFilter(val);
              setPage(1);
            }}
          >
            <SelectTrigger className="h-8 w-32">
              <SelectValue placeholder="All" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="succeeded">Succeeded</SelectItem>
              <SelectItem value="failed">Failed</SelectItem>
              <SelectItem value="refunded">Refunded</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setUserIdFilter("");
              setStatusFilter("");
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
      ) : payments.length === 0 ? (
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
                  User
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Pack ID
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Amount
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Status
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Platform
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Transaction ID
                </TableHead>
                <TableHead className="text-xs uppercase tracking-wider text-muted-foreground font-medium h-10">
                  Date
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {payments.map((p) => (
                <TableRow key={p.ID} className="hover:bg-secondary/30">
                  <TableCell className="text-sm py-3">{p.ID}</TableCell>
                  <TableCell className="text-sm py-3">{p.UserID}</TableCell>
                  <TableCell className="text-sm py-3">{p.PackID}</TableCell>
                  <TableCell className="text-sm py-3">
                    {p.Currency || "USD"} {p.Amount ?? 0}
                  </TableCell>
                  <TableCell className="text-sm py-3">
                    <span
                      className={
                        p.Status === "succeeded"
                          ? "text-green-600"
                          : p.Status === "failed"
                            ? "text-red-600"
                            : "text-yellow-600"
                      }
                    >
                      {p.Status}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm py-3">{p.Platform}</TableCell>
                  <TableCell className="text-sm py-3 text-muted-foreground font-mono">
                    {p.TransactionID || "—"}
                  </TableCell>
                  <TableCell className="text-sm py-3">
                    {p.CreatedAt
                      ? new Date(p.CreatedAt).toLocaleDateString()
                      : "—"}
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
    </div>
  );
};

export default Payments;
