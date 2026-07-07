import { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import http from "@/lib/http";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";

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
  "1": "Tops", "2": "Bottoms", "3": "Dresses", "4": "Outerwear",
  "5": "Footwear", "6": "Bags", "7": "Jewellery", "8": "Headwear",
  "9": "Activewear", "0": "Ethnicwear", "q": "Innerwear", "w": "Accessories"
};

interface PaginatedResponse<T> {
  products: T[];
  total: number;
  pages: number;
  page: number;
}

type HistoryAction = {
  product: Product;
  newCategory: string;
  wasRestored: boolean;
};

export default function CatalogFixer() {
  const [page, setPage] = useState(1);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<PaginatedResponse<Product>>({
    queryKey: ["admin", "products", "fixer", page],
    queryFn: async () => {
      const res = await http.get("/admin/products", {
        params: {
          deleted: "true",
          category: "Uncategorized",
          page,
          limit: 12,
        },
      });
      return res.data;
    },
  });

  const activeIndexRef = useRef(0);
  const [activeIndex, _setActiveIndex] = useState(0);
  const updateActiveIndex = (next: number) => {
    activeIndexRef.current = next;
    _setActiveIndex(next);
  };
  const historyRef = useRef<{ past: HistoryAction[], future: HistoryAction[] }>({ past: [], future: [] });
  const [feedback, setFeedback] = useState<{ msg: string, isError: boolean } | null>(null);
  const feedbackTimeout = useRef<NodeJS.Timeout>();

  const showFeedback = (msg: string, isError = false) => {
    setFeedback({ msg, isError });
    if (feedbackTimeout.current) clearTimeout(feedbackTimeout.current);
    feedbackTimeout.current = setTimeout(() => setFeedback(null), isError ? 3000 : 1500);
  };

  const recordAction = (product: Product, newCategory: string, wasRestored: boolean) => {
    historyRef.current.past.push({ product, newCategory, wasRestored });
    historyRef.current.future = [];
  };

  const updateProductMutation = useMutation({
    mutationFn: async ({ id, category, restore }: { id: string; category: string; restore?: boolean }) => {
      const res = await http.patch(`/admin/products/${id}`, {
        category,
        restore,
      });
      return res.data;
    },
    onMutate: async ({ id }) => {
      await queryClient.cancelQueries({ queryKey: ["admin", "products", "fixer", page] });
      const previousData = queryClient.getQueryData<PaginatedResponse<Product>>(["admin", "products", "fixer", page]);
      
      if (previousData) {
        queryClient.setQueryData(["admin", "products", "fixer", page], {
          ...previousData,
          products: previousData.products.filter(p => p.ID !== id)
        });
        updateActiveIndex(Math.max(0, Math.min(activeIndexRef.current, previousData.products.length - 2)));
      }
      return { previousData };
    },
    onError: (err: AxiosError<{ error: string }>, _vars, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(["admin", "products", "fixer", page], context.previousData);
      }
      showFeedback(err.response?.data?.error || "Failed to update product", true);
    },
  });

  const undoProductMutation = useMutation({
    mutationFn: async ({ product }: { product: Product }) => {
      const res = await http.patch(`/admin/products/${product.ID}`, { category: "Uncategorized", restore: false });
      return res.data;
    },
    onMutate: async ({ product }) => {
      await queryClient.cancelQueries({ queryKey: ["admin", "products", "fixer", page] });
      const previousData = queryClient.getQueryData<PaginatedResponse<Product>>(["admin", "products", "fixer", page]);
      
      if (previousData) {
        if (!previousData.products.some(p => p.ID === product.ID)) {
          queryClient.setQueryData(["admin", "products", "fixer", page], {
            ...previousData,
            products: [product, ...previousData.products]
          });
        }
        updateActiveIndex(0);
      }
      return { previousData };
    },
    onError: (err: AxiosError<{ error: string }>, _vars, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(["admin", "products", "fixer", page], context.previousData);
      }
      showFeedback(err.response?.data?.error || "Failed to undo", true);
    },
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      const currentData = queryClient.getQueryData<PaginatedResponse<Product>>(["admin", "products", "fixer", page]);
      const products = currentData?.products || [];
      if (products.length === 0) return;
      
      const activeProduct = products[activeIndexRef.current];

      switch (e.key) {
        case "ArrowRight":
        case "l":
          updateActiveIndex(Math.min(activeIndexRef.current + 1, products.length - 1));
          break;
        case "ArrowLeft":
        case "h":
          updateActiveIndex(Math.max(activeIndexRef.current - 1, 0));
          break;
        case "ArrowDown":
        case "j":
          updateActiveIndex(Math.min(activeIndexRef.current + 6, products.length - 1));
          break;
        case "ArrowUp":
        case "k":
          updateActiveIndex(Math.max(activeIndexRef.current - 6, 0));
          break;
        case "Backspace":
        case "Delete":
          if (activeProduct) handleMarkJunk(activeProduct);
          break;
        default: {
          if (e.key === 'u' && !e.ctrlKey && !e.metaKey) {
            handleUndo();
            return;
          }
          if (e.key === 'r' && !e.ctrlKey && !e.metaKey) {
            handleRedo();
            return;
          }
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
            if (e.shiftKey) handleRedo();
            else handleUndo();
            return;
          }
          if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
            handleRedo();
            return;
          }

          const cat = categoryShortcuts[e.key.toLowerCase()];
          if (cat && activeProduct) {
            handleFixCategory(activeProduct, cat);
          }
          break;
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, queryClient]);

  const handleFixCategory = (p: Product, category: string) => {
    recordAction(p, category, true);
    updateProductMutation.mutate({ id: p.ID, category, restore: true });
    showFeedback(`Categorized as ${category}`);
  };

  const handleMarkJunk = (p: Product) => {
    recordAction(p, "Junk", false);
    updateProductMutation.mutate({ id: p.ID, category: "Junk", restore: false });
    showFeedback("Marked as Junk");
  };

  const handleUndo = () => {
    const { past, future } = historyRef.current;
    if (past.length === 0) return;
    const action = past.pop()!;
    future.push(action);
    undoProductMutation.mutate({ product: action.product }, {
      onSuccess: () => showFeedback("Undo successful")
    });
  };

  const handleRedo = () => {
    const { past, future } = historyRef.current;
    if (future.length === 0) return;
    const action = future.pop()!;
    past.push(action);
    updateProductMutation.mutate({ id: action.product.ID, category: action.newCategory, restore: action.wasRestored }, {
      onSuccess: () => showFeedback("Redo successful")
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1"><kbd className="bg-muted px-1.5 py-0.5 rounded border">hjkl</kbd> or arrows to Navigate</span>
          <span className="flex items-center gap-1"><kbd className="bg-muted px-1.5 py-0.5 rounded border">DEL</kbd> Junk</span>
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
      ) : data?.products && data.products.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {data.products.map((p, idx) => {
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
                    <h3 className="font-medium text-foreground text-xs line-clamp-2 leading-tight" title={p.Title}>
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
      ) : (
        <div className="py-20 text-center border border-dashed border-border rounded-xl bg-card">
          <p className="text-muted-foreground">No uncategorized products found.</p>
        </div>
      )}

      {data && data.pages > 1 && (
        <div className="flex items-center justify-between border-t border-border pt-4">
          <div className="text-sm text-muted-foreground">
            Page {page} of {data.pages}
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
            >
              <ChevronLeft className="h-4 w-4 mr-1" />
              Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(data.pages, p + 1))}
              disabled={page === data.pages}
            >
              Next
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
