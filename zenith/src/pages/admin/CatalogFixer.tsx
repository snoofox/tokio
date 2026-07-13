import { useState, useEffect, useRef, useCallback } from "react";
import { useInfiniteQuery, useMutation, useQueryClient, InfiniteData } from "@tanstack/react-query";
import http from "@/lib/http";
import { Loader2 } from "lucide-react";

import { AxiosError } from "axios";

interface Product {
  ID: string;
  URL: string;
  Title: string;
  Brand: string;
  Price: number;
  Currency: string;
  Category: string;
  Images: string[];
}

const categoryShortcuts: Record<string, string> = {
  "1": "Tops", "2": "Bottoms", "3": "Dresses", "4": "Sets", "5": "Outerwear",
  "6": "Footwear", "7": "Bags", "8": "Jewellery", "9": "Headwear",
  "0": "Activewear", "q": "Ethnicwear", "w": "Innerwear", "e": "Accessories"
};

interface PageData {
  products: Product[];
  total: number;
  pages: number;
  page: number;
}

type InfiniteProducts = InfiniteData<PageData>;

type HistoryAction = {
  product: Product;
  newCategory?: string;
  newStatus?: string;
  wasRestored: boolean;
};

const QUERY_KEY = ["admin", "products", "fixer"];

const fetchPage = async (page: number): Promise<PageData> => {
  const res = await http.get("/admin/products", {
    params: { status: "NeedsReview", page, limit: 12 },
  });
  return res.data;
};

export default function CatalogFixer() {
  const queryClient = useQueryClient();

  const {
    data,
    isLoading,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteQuery<PageData, Error, InfiniteProducts, typeof QUERY_KEY, number>({
    queryKey: QUERY_KEY,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    initialPageParam: 1,
    getNextPageParam: (last, allPages) => last.products.length > 0 ? allPages.length + 1 : undefined,
  });

  const products = Array.from(new Map(data?.pages.flatMap(p => p.products).map(p => [p.ID, p])).values());
  const pendingCount = data?.pages[0]?.total ?? 0;

  const activeIndexRef = useRef(0);
  const [activeIndex, _setActiveIndex] = useState(0);
  const updateActiveIndex = useCallback((next: number) => {
    activeIndexRef.current = next;
    _setActiveIndex(next);
  }, []);
  const historyRef = useRef<{ past: HistoryAction[], future: HistoryAction[] }>({ past: [], future: [] });
  const [feedback, setFeedback] = useState<{ msg: string, isError: boolean } | null>(null);
  const feedbackTimeout = useRef<NodeJS.Timeout>();

  const showFeedback = useCallback((msg: string, isError = false) => {
    setFeedback({ msg, isError });
    if (feedbackTimeout.current) clearTimeout(feedbackTimeout.current);
    feedbackTimeout.current = setTimeout(() => setFeedback(null), isError ? 3000 : 1500);
  }, []);

  const recordAction = useCallback((product: Product, newCategory: string | undefined, newStatus: string | undefined, wasRestored: boolean) => {
    historyRef.current.past.push({ product, newCategory, newStatus, wasRestored });
    historyRef.current.future = [];
  }, []);

  const updateProductMutation = useMutation({
    mutationFn: async ({ id, category, status, restore }: { id: string; category?: string; status?: string; restore?: boolean }) => {
      const res = await http.patch(`/admin/products/${id}`, { category, status, restore });
      return res.data;
    },
    onMutate: async ({ id }) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEY });
      const previousData = queryClient.getQueryData<InfiniteProducts>(QUERY_KEY);

      if (previousData) {
        const updated: InfiniteProducts = {
          ...previousData,
          pages: previousData.pages.map((page, i) => ({
            ...page,
            products: page.products.filter(p => p.ID !== id),
            // Only decrement on pages[0] — it's the single source of truth for pendingCount
            total: i === 0 ? Math.max(0, page.total - 1) : page.total,
          })),
        };
        queryClient.setQueryData<InfiniteProducts>(QUERY_KEY, updated);

        const remaining = updated.pages.flatMap(p => p.products);
        updateActiveIndex(Math.max(0, Math.min(activeIndexRef.current, remaining.length - 1)));

        if (remaining.length < 8 && hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
      }
      return { previousData };
    },
    onError: (err: AxiosError<{ error: string }>, _vars, context) => {
      if (context?.previousData) {
        queryClient.setQueryData<InfiniteProducts>(QUERY_KEY, context.previousData);
      }
      showFeedback(err.response?.data?.error || "Failed to update product", true);
    },
  });

  const undoProductMutation = useMutation({
    mutationFn: async ({ product }: { product: Product }) => {
      const res = await http.patch(`/admin/products/${product.ID}`, { category: "Uncategorized", status: "NeedsReview", restore: true });
      return res.data;
    },
    onMutate: async ({ product }) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEY });
      const previousData = queryClient.getQueryData<InfiniteProducts>(QUERY_KEY);

      if (previousData && previousData.pages.length > 0) {
        const alreadyPresent = previousData.pages.some(page => page.products.some(p => p.ID === product.ID));
        if (!alreadyPresent) {
          queryClient.setQueryData<InfiniteProducts>(QUERY_KEY, {
            ...previousData,
            pages: [
              { ...previousData.pages[0], total: previousData.pages[0].total + 1, products: [product, ...previousData.pages[0].products] },
              ...previousData.pages.slice(1),
            ],
          });
        }
        updateActiveIndex(0);
      }
      return { previousData };
    },
    onError: (err: AxiosError<{ error: string }>, _vars, context) => {
      if (context?.previousData) {
        queryClient.setQueryData<InfiniteProducts>(QUERY_KEY, context.previousData);
      }
      showFeedback(err.response?.data?.error || "Failed to undo", true);
    },
  });

  const handleFixCategory = useCallback((p: Product, category: string) => {
    recordAction(p, category, "Published", true);
    updateProductMutation.mutate({ id: p.ID, category, status: "Published", restore: true });
    showFeedback(`Categorized as ${category}`);
  }, [recordAction, showFeedback, updateProductMutation.mutate]);

  const handleMarkRejected = useCallback((p: Product) => {
    recordAction(p, undefined, "Rejected", false);
    updateProductMutation.mutate({ id: p.ID, status: "Rejected", restore: false });
    showFeedback("Marked as Rejected");
  }, [recordAction, showFeedback, updateProductMutation.mutate]);

  const handleMarkBroken = useCallback((p: Product) => {
    recordAction(p, undefined, undefined, false);
    updateProductMutation.mutate({ id: p.ID, restore: false });
    showFeedback("Deleted");
  }, [recordAction, showFeedback, updateProductMutation.mutate]);

  const handleUndo = useCallback(() => {
    const { past, future } = historyRef.current;
    if (past.length === 0) return;
    const action = past.pop()!;
    future.push(action);
    undoProductMutation.mutate({ product: action.product }, {
      onSuccess: () => showFeedback("Undo successful")
    });
  }, [showFeedback, undoProductMutation.mutate]);

  const handleRedo = useCallback(() => {
    const { past, future } = historyRef.current;
    if (future.length === 0) return;
    const action = future.pop()!;
    past.push(action);
    updateProductMutation.mutate({ id: action.product.ID, category: action.newCategory, status: action.newStatus, restore: action.wasRestored }, {
      onSuccess: () => showFeedback("Redo successful")
    });
  }, [showFeedback, updateProductMutation.mutate]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      const current = queryClient.getQueryData<InfiniteProducts>(QUERY_KEY);
      const items = current?.pages.flatMap(p => p.products) ?? [];
      if (items.length === 0) return;

      const activeProduct = items[activeIndexRef.current];

      switch (e.key) {
        case "ArrowRight":
        case "l":
          updateActiveIndex(Math.min(activeIndexRef.current + 1, items.length - 1));
          break;
        case "ArrowLeft":
        case "h":
          updateActiveIndex(Math.max(activeIndexRef.current - 1, 0));
          break;
        case "ArrowDown":
        case "j":
          updateActiveIndex(Math.min(activeIndexRef.current + 6, items.length - 1));
          break;
        case "ArrowUp":
        case "k":
          updateActiveIndex(Math.max(activeIndexRef.current - 6, 0));
          break;
        case "Backspace":
        case "Delete":
          if (activeProduct) handleMarkRejected(activeProduct);
          break;
        case "b":
          if (activeProduct) handleMarkBroken(activeProduct);
          break;
        default: {
          if (e.key === 'u' && !e.ctrlKey && !e.metaKey) { handleUndo(); return; }
          if (e.key === 'r' && !e.ctrlKey && !e.metaKey) { handleRedo(); return; }
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
            if (e.shiftKey) handleRedo(); else handleUndo();
            return;
          }
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { handleRedo(); return; }

          const cat = categoryShortcuts[e.key.toLowerCase()];
          if (cat && activeProduct) handleFixCategory(activeProduct, cat);
          break;
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [queryClient, updateActiveIndex, handleFixCategory, handleMarkRejected, handleMarkBroken, handleUndo, handleRedo]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-4 text-xs text-muted-foreground w-full">
          <span className="flex items-center gap-1"><kbd className="bg-muted px-1.5 py-0.5 rounded border">hjkl</kbd> or arrows to Navigate</span>
          <span className="flex items-center gap-1"><kbd className="bg-muted px-1.5 py-0.5 rounded border">DEL</kbd> Reject</span>
          <span className="flex items-center gap-1"><kbd className="bg-muted px-1.5 py-0.5 rounded border">B</kbd> Delete</span>
          <span className="ml-auto font-semibold text-primary">Pending: {pendingCount}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {Object.entries(categoryShortcuts).map(([key, cat]) => (
            <div key={key} className="flex items-center gap-1.5 bg-secondary/50 px-2 py-1 rounded text-xs border border-border/50">
              <kbd className="font-mono text-muted-foreground uppercase text-[10px] bg-background px-1 rounded shadow-sm">{key}</kbd>
              <span className="font-medium text-secondary-foreground">{cat}</span>
            </div>
          ))}
        </div>
        <div className="h-6 flex items-center justify-center">
          {feedback && (
            <span className={`text-sm font-medium px-3 py-1 rounded-full animate-in fade-in slide-in-from-top-1 zoom-in-95 duration-200 ${feedback.isError ? 'text-destructive bg-destructive/10' : 'text-primary bg-primary/10'}`}>
              {feedback.msg}
            </span>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="py-20 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : products.length > 0 ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
            {products.map((p, idx) => {
              const imgUrl = p.Images && p.Images.length > 0 ? p.Images[0] : "";
              const isActive = idx === activeIndex;
              return (
                <div
                  key={p.ID}
                  className={`bg-card border rounded flex flex-col transition-colors cursor-pointer ${isActive ? 'border-primary ring-2 ring-primary/50' : 'border-border'}`}
                  onClick={() => updateActiveIndex(idx)}
                >
                  <div className="aspect-square bg-secondary/30 relative">
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={p.Title}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 24 24" fill="none" stroke="%23999" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>';
                        }}
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-muted-foreground text-xs">
                        No Image
                      </div>
                    )}
                    <div className="absolute top-1 right-1 bg-black/80 text-white text-[10px] px-1.5 py-0.5 rounded">
                      {p.Currency} {p.Price}
                    </div>
                  </div>

                  <div className="p-2 space-y-1 flex-1 flex flex-col">
                    <div>
                      <h3 className="font-medium text-foreground text-xs leading-tight" title={p.Title}>
                        {p.Title}
                      </h3>
                      <p className="text-[10px] text-muted-foreground truncate mt-0.5">
                        {p.Brand || "Unknown Brand"}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {isFetchingNextPage && (
            <div className="flex justify-center py-2">
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            </div>
          )}
        </>
      ) : (
        <div className="py-20 text-center border border-dashed border-border rounded-xl bg-card">
          <p className="text-muted-foreground">No uncategorized products found.</p>
        </div>
      )}
    </div>
  );
}
