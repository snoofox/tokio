import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import SelectionArea, { SelectionEvent } from "@viselect/react";
import {
  useInfiniteQuery,
  useQuery,
  useMutation,
  useQueryClient,
  InfiniteData,
} from "@tanstack/react-query";
import { useHotkeys } from "react-hotkeys-hook";
import {
  useQueryStates,
  useQueryState,
  parseAsString,
  parseAsInteger,
} from "nuqs";
import http from "@/lib/http";
import { Loader2, Undo, Redo, Trash, X, Search } from "lucide-react";
import { AxiosError } from "axios";

interface Product {
  ID: string;
  createdAt: string;
  updatedAt: string;
  URL: string;
  Title: string;
  Brand: string;
  Price: number;
  CompareAtPrice?: number;
  AvgPrice?: number;
  Currency: string;
  Color: string;
  Fabric: string;
  Fit: string;
  Gender: string;
  Category: string;
  Status: string;
  Confidence?: number;
  Desc: string;
  Tags: string[];
  Images: string[];
  Available: boolean;
}

interface PageData {
  products: Product[];
  total: number;
  pages: number;
  page: number;
}
type Pages = InfiniteData<PageData>;
type HistoryItem = {
  product: Product;
  category?: string;
  gender?: string;
  status?: string;
  restore: boolean;
};

const CATEGORIES = [
  "Tops",
  "Bottoms",
  "Dresses",
  "Outerwear",
  "Footwear",
  "Bags",
  "Jewellery",
  "Headwear",
  "Activewear",
  "Ethnicwear",
  "Innerwear",
  "Accessories",
] as const;

const GENDERS = ["male", "female", "unisex", "kids", "unknown"] as const;
const STATUSES = ["NeedsReview", "Published", "Rejected", "Pending"] as const;

const CAT_KEYS: Record<string, (typeof CATEGORIES)[number]> = {
  "1": "Tops",
  "2": "Bottoms",
  "3": "Dresses",
  "4": "Outerwear",
  "5": "Footwear",
  "6": "Bags",
  "7": "Jewellery",
  "8": "Headwear",
  "9": "Activewear",
  "0": "Ethnicwear",
  q: "Innerwear",
  w: "Accessories",
};

const REVIEW_KEY = ["admin", "products", "review"] as const;

function thumbUrl(p: Product): string {
  let url = p.Images?.[0] ?? "";
  if (url && (url.includes("shopify.com") || url.includes("myshopify.com"))) {
    try {
      const u = new URL(url);
      if (!/_\d+x\d*\.(png|jpg|jpeg|webp|gif)$/i.test(u.pathname))
        u.pathname = u.pathname.replace(
          /\.(png|jpg|jpeg|webp|gif)$/i,
          (m) => `_250x${m}`,
        );
      url = u.toString();
    } catch (_) {
      /* malformed — use as-is */
    }
  }
  return url;
}

const BROKEN_IMG =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 24 24" fill="none" stroke="%23999" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>';

function SkeletonCard() {
  return (
    <div className="bg-card border border-border rounded flex flex-col animate-pulse">
      <div className="aspect-square bg-muted" />
      <div className="p-2 flex flex-col gap-2">
        <div className="h-3 bg-muted rounded w-5/6" />
        <div className="h-2.5 bg-muted rounded w-1/2" />
        <div className="flex gap-1 mt-0.5">
          <div className="h-4 bg-muted rounded w-16" />
          <div className="h-4 bg-muted rounded w-10" />
        </div>
      </div>
    </div>
  );
}

function Card({
  p,
  active,
  selected,
  onClick,
  onSelect,
}: {
  p: Product;
  active: boolean;
  selected: boolean;
  onClick(e: React.MouseEvent): void;
  onSelect(): void;
}) {
  return (
    <div
      data-key={p.ID}
      className={`selectable bg-card border rounded flex flex-col cursor-pointer relative transition-colors select-none ${
        active
          ? "border-primary ring-2 ring-primary/50"
          : selected
            ? "border-blue-500 ring-2 ring-blue-500/40"
            : "border-border"
      }`}
      onClick={onClick}
      onAuxClick={(e) => {
        e.preventDefault();
        onSelect();
      }}
    >
      <div className="aspect-square bg-secondary/30 relative overflow-hidden">
        <img
          src={thumbUrl(p) || BROKEN_IMG}
          alt={p.Title}
          className="w-full h-full object-cover"
          onError={(e) => {
            (e.target as HTMLImageElement).src = BROKEN_IMG;
          }}
        />
        <div className="absolute top-1 right-1">
          <span className="bg-black/80 text-white text-[10px] px-1.5 py-0.5 rounded">
            {p.Currency} {Math.round(p.Price)}
          </span>
        </div>
      </div>
      <div className="p-2 flex-1 flex flex-col gap-1">
        <h3
          className="font-medium text-foreground text-xs leading-tight"
          title={p.Title}
        >
          {p.Title}
        </h3>
        <p className="text-[10px] text-muted-foreground truncate">
          {p.Brand || "Unknown Brand"}
        </p>
        <div className="flex gap-1 flex-wrap mt-0.5">
          {p.Category ? (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-medium">
              {p.Category}
            </span>
          ) : (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground italic">
              No category
            </span>
          )}
          {p.Gender ? (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-secondary text-secondary-foreground capitalize font-medium">
              {p.Gender}
            </span>
          ) : (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground italic">
              No gender
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function TabBtn({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick(): void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
        active
          ? "border-primary text-primary"
          : "border-transparent text-muted-foreground hover:text-foreground"
      }`}
    >
      {children}
    </button>
  );
}

function FilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: readonly string[];
  onChange(v: string): void;
}) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-[10px] text-muted-foreground uppercase tracking-wide">
        {label}
      </label>
      <select
        className="bg-secondary/50 border border-border rounded text-xs px-2 py-1.5 focus:outline-none focus:ring-1 focus:ring-primary"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">Any {label}</option>
        <optgroup label="Include">
          {options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </optgroup>
        <optgroup label="Exclude">
          {options.map((o) => (
            <option key={`-${o}`} value={`-${o}`}>
              Not {o}
            </option>
          ))}
        </optgroup>
      </select>
    </div>
  );
}

function ReviewTab() {
  const qc = useQueryClient();
  const idxRef = useRef(0);
  const [idx, _setIdx] = useState(0);
  const [mode, setMode] = useState<"category" | "gender">("category");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const history = useRef<{ past: HistoryItem[]; future: HistoryItem[] }>({
    past: [],
    future: [],
  });
  const [toast, setToast] = useState<{ msg: string; err: boolean } | null>(
    null,
  );
  const toastTimer = useRef<NodeJS.Timeout>();

  const setIdx = useCallback((n: number) => {
    idxRef.current = n;
    _setIdx(n);
  }, []);

  const flash = useCallback((msg: string, err = false) => {
    setToast({ msg, err });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), err ? 3000 : 1500);
  }, []);

  const { data, isLoading, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteQuery<PageData, Error, Pages, typeof REVIEW_KEY, number>({
      queryKey: REVIEW_KEY,
      queryFn: ({ pageParam }) =>
        http
          .get("/admin/products", {
            params: { status: "NeedsReview", page: pageParam, limit: 12 },
          })
          .then((r) => r.data),
      initialPageParam: 1,
      // Use server-reported page count — unaffected by optimistic cache mutations.
      getNextPageParam: (last, all) =>
        all.length < last.pages ? all.length + 1 : undefined,
    });

  const products = Array.from(
    new Map(
      data?.pages.flatMap((pg) => pg.products).map((p) => [p.ID, p]),
    ).values(),
  );
  const pending = data?.pages[0]?.total ?? 0;

  const removeFromCache = useCallback(
    (id: string) => {
      const prev = qc.getQueryData<Pages>(REVIEW_KEY);
      if (!prev) return prev;
      const updated: Pages = {
        ...prev,
        pages: prev.pages.map((pg, i) => ({
          ...pg,
          products: pg.products.filter((p) => p.ID !== id),
          total: Math.max(0, pg.total - (i === 0 ? 1 : 0)),
        })),
      };
      qc.setQueryData<Pages>(REVIEW_KEY, updated);
      const rem = updated.pages.flatMap((pg) => pg.products);
      setIdx(Math.max(0, Math.min(idxRef.current, rem.length - 1)));
      // Preload next page when running low — hasNextPage/isFetchingNextPage are in deps so fresh
      if (rem.length < 8 && hasNextPage && !isFetchingNextPage) fetchNextPage();
      return prev;
    },
    [qc, hasNextPage, isFetchingNextPage, fetchNextPage, setIdx],
  );

  const patch = useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string;
      category?: string;
      gender?: string;
      status?: string;
      restore?: boolean;
    }) =>
      http
        .patch(`/admin/products/${encodeURIComponent(id)}`, body)
        .then((r) => r.data),
    onMutate: ({ id }) => {
      const prev = removeFromCache(id);
      return { prev };
    },
    onError: (err: AxiosError<{ error: string }>, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData<Pages>(REVIEW_KEY, ctx.prev);
      flash(err.response?.data?.error || "Failed to update", true);
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (item: HistoryItem) =>
      http
        .patch(`/admin/products/${encodeURIComponent(item.product.ID)}`, {
          category: item.product.Category || "Uncategorized",
          status: item.product.Status || "NeedsReview",
          restore: true,
        })
        .then((r) => r.data),
    onMutate: (item) => {
      const prev = qc.getQueryData<Pages>(REVIEW_KEY);
      if (prev?.pages.length) {
        const already = prev.pages.some((pg) =>
          pg.products.some((p) => p.ID === item.product.ID),
        );
        if (!already) {
          qc.setQueryData<Pages>(REVIEW_KEY, {
            ...prev,
            pages: [
              {
                ...prev.pages[0],
                total: prev.pages[0].total + 1,
                products: [item.product, ...prev.pages[0].products],
              },
              ...prev.pages.slice(1),
            ],
          });
        }
        setIdx(0);
      }
      return { prev };
    },
    onError: (err: AxiosError<{ error: string }>, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData<Pages>(REVIEW_KEY, ctx.prev);
      flash(err.response?.data?.error || "Failed to undo", true);
    },
  });

  // Apply to a single product (or the focused one when nothing selected)
  const applyCategory = useCallback(
    (p: Product, cat: (typeof CATEGORIES)[number]) => {
      history.current.past.push({
        product: p,
        category: cat,
        status: "Published",
        restore: true,
      });
      history.current.future = [];
      patch.mutate({
        id: p.ID,
        category: cat,
        status: "Published",
        restore: true,
      });
    },
    [patch],
  );

  const applyGender = useCallback(
    (p: Product, gen: (typeof GENDERS)[number]) => {
      history.current.past.push({
        product: p,
        gender: gen,
        status: "Published",
        restore: true,
      });
      history.current.future = [];
      patch.mutate({
        id: p.ID,
        gender: gen,
        status: "Published",
        restore: true,
      });
    },
    [patch],
  );

  const reject = useCallback(
    (p: Product) => {
      history.current.past.push({
        product: p,
        status: "Rejected",
        restore: false,
      });
      history.current.future = [];
      patch.mutate({ id: p.ID, status: "Rejected", restore: false });
    },
    [patch],
  );

  const del = useCallback(
    (p: Product) => {
      history.current.future = [];
      patch.mutate({ id: p.ID, restore: false });
    },
    [patch],
  );

  const undo = useCallback(() => {
    const { past, future } = history.current;
    if (!past.length) {
      flash("Nothing to undo", true);
      return;
    }
    const item = past.pop()!;
    future.push(item);
    restoreMutation.mutate(
      item,
      { onSuccess: () => flash("Undo") },
    );
  }, [restoreMutation, flash]);

  const redo = useCallback(() => {
    const { past, future } = history.current;
    if (!future.length) return;
    const item = future.pop()!;
    past.push(item);
    patch.mutate(
      {
        id: item.product.ID,
        category: item.category,
        gender: item.gender,
        status: item.status,
        restore: item.restore,
      },
      { onSuccess: () => flash("Redo") },
    );
  }, [patch, flash]);

  // Returns the target products for the current action:
  // if anything selected → all selected items; otherwise → just the focused one.
  const targets = useCallback((): Product[] => {
    const items =
      qc.getQueryData<Pages>(REVIEW_KEY)?.pages.flatMap((pg) => pg.products) ??
      [];
    if (selected.size > 0) return items.filter((p) => selected.has(p.ID));
    const one = items[idxRef.current];
    return one ? [one] : [];
  }, [qc, selected]);

  const applyToTargets = useCallback(
    (fn: (p: Product) => void, label: string) => {
      const ts = targets();
      if (!ts.length) return;
      ts.forEach((p, i) => {
        setTimeout(() => fn(p), i * 40);
      });
      flash(ts.length > 1 ? `${label} × ${ts.length}` : label);
      setSelected(new Set());
    },
    [targets, flash],
  );

  const toggleSelect = useCallback(
    (id: string) =>
      setSelected((prev) => {
        const n = new Set(prev);
        if (n.has(id)) {
          n.delete(id);
        } else {
          n.add(id);
        }
        return n;
      }),
    [],
  );

  const selectAll = useCallback(
    () =>
      setSelected((prev) =>
        prev.size === products.length
          ? new Set()
          : new Set(products.map((p) => p.ID)),
      ),
    [products],
  );

  const itemCount = () =>
    qc.getQueryData<Pages>(REVIEW_KEY)?.pages.flatMap((pg) => pg.products)
      .length ?? 0;
  useHotkeys(
    "ArrowRight, l",
    () => setIdx(Math.min(idxRef.current + 1, itemCount() - 1)),
    { preventDefault: true },
  );
  useHotkeys("ArrowLeft, h", () => setIdx(Math.max(idxRef.current - 1, 0)), {
    preventDefault: true,
  });
  useHotkeys(
    "ArrowDown, j",
    () => setIdx(Math.min(idxRef.current + 6, itemCount() - 1)),
    { preventDefault: true },
  );
  useHotkeys("ArrowUp, k", () => setIdx(Math.max(idxRef.current - 6, 0)), {
    preventDefault: true,
  });

  // ── mode / select-all ──
  useHotkeys("v", () =>
    setMode((m) => (m === "category" ? "gender" : "category")),
  );
  useHotkeys("ctrl+a, meta+a", (e) => {
    e.preventDefault();
    selectAll();
  });
  useHotkeys("escape", () => setSelected(new Set()), {
    enabled: selected.size > 0,
  });

  // ── undo / redo ──
  useHotkeys("u", undo, { ignoreModifiers: true });
  useHotkeys("r", redo, { ignoreModifiers: true });
  useHotkeys("ctrl+z, meta+z", undo);
  useHotkeys("ctrl+shift+z, meta+shift+z, ctrl+y, meta+y", redo);

  // ── reject / delete ──
  useHotkeys("backspace, delete", (e) => {
    if (document.activeElement?.tagName === "INPUT") return;
    applyToTargets(reject, "Rejected");
  });
  useHotkeys("b", (e) => {
    if (document.activeElement?.tagName === "INPUT") return;
    applyToTargets(del, "Deleted");
  });

  // ── category shortcuts — literal strings, apply to full selection when set ──
  useHotkeys(
    "1",
    () => applyToTargets((p) => applyCategory(p, "Tops"), "→ Tops"),
    { enabled: mode === "category" },
  );
  useHotkeys(
    "2",
    () => applyToTargets((p) => applyCategory(p, "Bottoms"), "→ Bottoms"),
    { enabled: mode === "category" },
  );
  useHotkeys(
    "3",
    () => applyToTargets((p) => applyCategory(p, "Dresses"), "→ Dresses"),
    { enabled: mode === "category" },
  );
  useHotkeys(
    "4",
    () => applyToTargets((p) => applyCategory(p, "Outerwear"), "→ Outerwear"),
    { enabled: mode === "category" },
  );
  useHotkeys(
    "5",
    () => applyToTargets((p) => applyCategory(p, "Footwear"), "→ Footwear"),
    { enabled: mode === "category" },
  );
  useHotkeys(
    "6",
    () => applyToTargets((p) => applyCategory(p, "Bags"), "→ Bags"),
    { enabled: mode === "category" },
  );
  useHotkeys(
    "7",
    () => applyToTargets((p) => applyCategory(p, "Jewellery"), "→ Jewellery"),
    { enabled: mode === "category" },
  );
  useHotkeys(
    "8",
    () => applyToTargets((p) => applyCategory(p, "Headwear"), "→ Headwear"),
    { enabled: mode === "category" },
  );
  useHotkeys(
    "9",
    () => applyToTargets((p) => applyCategory(p, "Activewear"), "→ Activewear"),
    { enabled: mode === "category" },
  );
  useHotkeys(
    "0",
    () => applyToTargets((p) => applyCategory(p, "Ethnicwear"), "→ Ethnicwear"),
    { enabled: mode === "category" },
  );
  useHotkeys(
    "q",
    () => applyToTargets((p) => applyCategory(p, "Innerwear"), "→ Innerwear"),
    { enabled: mode === "category" },
  );
  useHotkeys(
    "w",
    () =>
      applyToTargets((p) => applyCategory(p, "Accessories"), "→ Accessories"),
    { enabled: mode === "category" },
  );

  // ── gender shortcuts ──
  useHotkeys(
    "m",
    () => applyToTargets((p) => applyGender(p, "male"), "→ male"),
    { enabled: mode === "gender" },
  );
  useHotkeys(
    "f",
    () => applyToTargets((p) => applyGender(p, "female"), "→ female"),
    { enabled: mode === "gender" },
  );
  useHotkeys(
    "x",
    () => applyToTargets((p) => applyGender(p, "unisex"), "→ unisex"),
    { enabled: mode === "gender" },
  );
  useHotkeys(
    "c",
    () => applyToTargets((p) => applyGender(p, "kids"), "→ kids"),
    { enabled: mode === "gender" },
  );
  useHotkeys(
    "o",
    () => applyToTargets((p) => applyGender(p, "unknown"), "→ unknown"),
    { enabled: mode === "gender" },
  );

  const active = products[idx];

  return (
    <div className="space-y-3">
      {/* header: counts + mode + toast */}
      <div className="flex items-center gap-3 flex-wrap">
        <span className="text-xs font-semibold text-primary">
          Pending: {pending}
        </span>
        <span
          className={`text-[11px] px-2 py-0.5 rounded-full border font-medium ${
            mode === "category"
              ? "bg-primary/10 text-primary border-primary/30"
              : "bg-secondary text-secondary-foreground border-border"
          }`}
        >
          {mode === "category" ? "Category mode" : "Gender mode"}
        </span>
        {selected.size > 0 && (
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-400 font-medium">
            {selected.size} selected
          </span>
        )}
        {toast && (
          <span
            className={`text-xs font-medium px-2.5 py-1 rounded-full animate-in fade-in zoom-in-95 duration-150 ml-auto ${
              toast.err
                ? "text-destructive bg-destructive/10"
                : "text-primary bg-primary/10"
            }`}
          >
            {toast.msg}
          </span>
        )}
      </div>

      {/* category key legend — always visible */}
      <div className="flex flex-wrap gap-1.5">
        {Object.entries(CAT_KEYS).map(([key, cat]) => (
          <div
            key={key}
            className={`flex items-center gap-1 px-1.5 py-0.5 rounded border text-[11px] transition-colors ${
              mode === "category"
                ? "bg-secondary/50 border-border/60"
                : "bg-muted/40 border-border/30 opacity-50"
            }`}
          >
            <kbd className="font-mono text-[10px] text-muted-foreground">
              {key}
            </kbd>
            <span className="text-secondary-foreground font-medium">{cat}</span>
          </div>
        ))}
        <div className="ml-auto flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <kbd className="bg-muted px-1 rounded border border-border text-[10px]">
            v
          </kbd>{" "}
          mode
          <span className="opacity-40">·</span>
          <kbd className="bg-muted px-1 rounded border border-border text-[10px]">
            ctrl+a
          </kbd>{" "}
          select all
        </div>
      </div>

      {/* grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {Array.from({ length: 12 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : products.length > 0 ? (
        <>
          <SelectionArea
            className="container select-none"
            onStart={({ event, selection }: SelectionEvent) => {
              if (!event?.ctrlKey && !event?.metaKey) {
                selection.clearSelection();
                setSelected(new Set());
              }
            }}
            onMove={({
              store: {
                changed: { added, removed },
              },
            }: SelectionEvent) => {
              setSelected((prev) => {
                const next = new Set(prev);
                added.forEach((el: Element) =>
                  next.add(el.getAttribute("data-key") as string),
                );
                removed.forEach((el: Element) =>
                  next.delete(el.getAttribute("data-key") as string),
                );
                return next;
              });
            }}
            selectables=".selectable"
            features={{
              touch: false,
              range: true,
              singleTap: { allow: false, intersect: "native" },
            }}
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {products.map((p, i) => (
                <Card
                  key={p.ID}
                  p={p}
                  active={i === idx}
                  selected={selected.has(p.ID)}
                  onClick={(e) => {
                    if (e.ctrlKey || e.metaKey) {
                      toggleSelect(p.ID);
                      setIdx(i);
                    } else if (e.shiftKey) {
                      const min = Math.min(idx, i);
                      const max = Math.max(idx, i);
                      const n = new Set(selected);
                      for (let j = min; j <= max; j++) n.add(products[j].ID);
                      setSelected(n);
                      setIdx(i);
                    } else {
                      if (selected.size > 0) setSelected(new Set());
                      setIdx(i);
                    }
                  }}
                  onSelect={() => toggleSelect(p.ID)}
                />
              ))}
            </div>
          </SelectionArea>
          {isFetchingNextPage && (
            <div className="flex justify-center py-2">
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            </div>
          )}
        </>
      ) : (
        <div className="py-20 text-center border border-dashed border-border rounded-xl bg-card">
          <p className="text-muted-foreground">
            No uncategorized products found.
          </p>
        </div>
      )}

      {/* mobile action bar */}
      {active && (
        <div className="md:hidden fixed bottom-0 left-0 right-0 bg-background border-t border-border p-3 z-50 shadow-[0_-4px_10px_rgba(0,0,0,0.05)]">
          <div className="max-w-7xl mx-auto flex flex-col gap-3">
            <div className="flex justify-between items-center text-xs">
              <span className="font-medium truncate mr-4">{active.Title}</span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={undo}
                  className="p-1.5 rounded bg-secondary text-secondary-foreground"
                >
                  <Undo className="w-4 h-4" />
                </button>
                <button
                  onClick={redo}
                  className="p-1.5 rounded bg-secondary text-secondary-foreground"
                >
                  <Redo className="w-4 h-4" />
                </button>
                <button
                  onClick={() => applyToTargets(reject, "Rejected")}
                  className="px-2 py-1.5 bg-destructive/10 text-destructive rounded font-medium flex items-center gap-1"
                >
                  <X className="w-3.5 h-3.5" /> Reject
                </button>
                <button
                  onClick={() => applyToTargets(del, "Deleted")}
                  className="px-2 py-1.5 bg-destructive text-destructive-foreground rounded font-medium flex items-center gap-1"
                >
                  <Trash className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5 pb-1">
              {mode === "category" &&
                CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    onClick={() =>
                      applyToTargets((p) => applyCategory(p, cat), `→ ${cat}`)
                    }
                    className="py-2 px-1 bg-primary/10 hover:bg-primary/20 text-primary text-[11px] rounded-md font-semibold leading-none active:scale-95 transition-transform truncate"
                  >
                    {cat}
                  </button>
                ))}
              {mode === "gender" &&
                GENDERS.map((gen) => (
                  <button
                    key={gen}
                    onClick={() =>
                      applyToTargets((p) => applyGender(p, gen), `→ ${gen}`)
                    }
                    className="py-2 px-1 bg-primary/10 hover:bg-primary/20 text-primary text-[11px] rounded-md font-semibold leading-none active:scale-95 transition-transform capitalize"
                  >
                    {gen}
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const filterParsers = {
  sq: parseAsString.withDefault(""),
  st: parseAsString.withDefault(""),
  gn: parseAsString.withDefault(""),
  ct: parseAsString.withDefault(""),
  pg: parseAsInteger.withDefault(1),
  lm: parseAsInteger.withDefault(24),
};

function SearchTab() {
  const qc = useQueryClient();
  const [params, setParams] = useQueryStates(filterParsers, {
    history: "push",
    shallow: true,
  });
  const [draft, setDraft] = useState({
    sq: params.sq,
    st: params.st,
    gn: params.gn,
    ct: params.ct,
    lm: params.lm,
  });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const activeIdxRef = useRef(0);
  const [activeIdx, _setActiveIdx] = useState(0);
  const [toast, setToast] = useState<{ msg: string; err: boolean } | null>(
    null,
  );
  const toastTimer = useRef<NodeJS.Timeout>();

  type SearchHistoryEntry = {
    product: Product;
    oldBody: Record<string, unknown>;
    newBody: Record<string, unknown>;
  }[];
  const history = useRef<{
    past: SearchHistoryEntry[];
    future: SearchHistoryEntry[];
  }>({ past: [], future: [] });

  const setActiveIdx = useCallback((n: number) => {
    activeIdxRef.current = n;
    _setActiveIdx(n);
  }, []);

  const flash = useCallback((msg: string, err = false) => {
    setToast({ msg, err });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), err ? 3000 : 1500);
  }, []);

  const searchKey = useMemo(
    () =>
      [
        "admin",
        "products",
        "search",
        params.st,
        params.gn,
        params.ct,
        params.sq,
        params.pg,
        params.lm,
      ] as const,
    [params.st, params.gn, params.ct, params.sq, params.pg, params.lm],
  );

  const { data, isLoading, isFetching, refetch } = useQuery<PageData, Error>({
    queryKey: searchKey,
    queryFn: () =>
      http
        .get("/admin/products", {
          params: {
            page: params.pg,
            limit: params.lm,
            categorized: true,
            ...(params.st && { status: params.st }),
            ...(params.gn && { gender: params.gn }),
            ...(params.ct && { category: params.ct }),
            ...(params.sq && { search: params.sq }),
          },
        })
        .then((r) => r.data),
  });

  const products = useMemo(() => data?.products ?? [], [data?.products]);
  const total = data?.total ?? 0;
  const totalPages = data?.pages ?? 1;

  // Auto-fetch next page or jump to previous page if current page is emptied
  useEffect(() => {
    if (products.length === 0 && !isLoading && !isFetching) {
      if (params.pg < totalPages) {
        refetch();
      } else if (params.pg > 1) {
        setParams({ pg: params.pg - 1 });
      }
    }
  }, [
    products.length,
    isLoading,
    isFetching,
    params.pg,
    totalPages,
    refetch,
    setParams,
  ]);

  // Reset selection + active index on new search or page change
  useEffect(() => {
    setActiveIdx(0);
    setSelected(new Set());
  }, [params.sq, params.st, params.gn, params.ct, params.pg, setActiveIdx]);

  const commit = useCallback(
    () => setParams({ ...draft, pg: 1 }),
    [draft, setParams],
  );
  const clear = useCallback(() => {
    const e = { sq: "", st: "", gn: "", ct: "", lm: 24 };
    setDraft(e);
    setParams({ ...e, pg: 1 });
  }, [setParams]);

  const applyHistoryCache = useCallback(
    (action: { product: Product; body: Record<string, unknown> }[]) => {
      qc.setQueryData<PageData>(searchKey, (prev) => {
        if (!prev) return prev;
        const newProducts = [...prev.products];

        action.forEach(({ product, body }) => {
          const remove =
            body.restore === false ||
            body.status === "Rejected" ||
            (params.st && body.status && body.status !== params.st) ||
            (params.gn && body.gender && body.gender !== params.gn) ||
            (params.ct && body.category && body.category !== params.ct);

          const idx = newProducts.findIndex((p) => p.ID === product.ID);
          if (remove) {
            if (idx >= 0) newProducts.splice(idx, 1);
          } else {
            if (idx >= 0) newProducts[idx] = { ...newProducts[idx], ...body };
            else newProducts.unshift({ ...product, ...body });
          }
        });
        return { ...prev, products: newProducts };
      });
    },
    [qc, searchKey, params.st, params.gn, params.ct],
  );

  const undo = useCallback(() => {
    const action = history.current.past.pop();
    if (!action) {
      flash("Nothing to undo", true);
      return;
    }
    history.current.future.push(action);

    const prevCache = qc.getQueryData<PageData>(searchKey);

    const undoAction = action.map((a) => ({
      product: a.product,
      body: a.oldBody,
    }));
    applyHistoryCache(undoAction);

    Promise.all(
      undoAction.map(
        (a, i) =>
          new Promise((resolve, reject) => {
            setTimeout(
              () =>
                http
                  .patch(
                    `/admin/products/${encodeURIComponent(a.product.ID)}`,
                    a.body,
                  )
                  .then(resolve)
                  .catch(reject),
              i * 40,
            );
          }),
      ),
    )
      .then(() => flash("Undid last action"))
      .catch(() => {
        if (prevCache) qc.setQueryData<PageData>(searchKey, prevCache);
        history.current.past.push(history.current.future.pop()!);
        flash("Undo failed", true);
      });
  }, [applyHistoryCache, flash, qc, searchKey]);

  const redo = useCallback(() => {
    const action = history.current.future.pop();
    if (!action) return;
    history.current.past.push(action);

    const prevCache = qc.getQueryData<PageData>(searchKey);

    const redoAction = action.map((a) => ({
      product: a.product,
      body: a.newBody,
    }));
    applyHistoryCache(redoAction);

    Promise.all(
      redoAction.map(
        (a, i) =>
          new Promise((resolve, reject) => {
            setTimeout(
              () =>
                http
                  .patch(
                    `/admin/products/${encodeURIComponent(a.product.ID)}`,
                    a.body,
                  )
                  .then(resolve)
                  .catch(reject),
              i * 40,
            );
          }),
      ),
    )
      .then(() => flash("Redid action"))
      .catch(() => {
        if (prevCache) qc.setQueryData<PageData>(searchKey, prevCache);
        history.current.future.push(history.current.past.pop()!);
        flash("Redo failed", true);
      });
  }, [applyHistoryCache, flash, qc, searchKey]);

  const bulkPatch = useCallback(
    (
      body: {
        category?: string;
        gender?: string;
        status?: string;
        restore?: boolean;
      },
      label?: string,
      forceIds?: string[],
    ) => {
      let ids = forceIds || [...selected];
      if (ids.length === 0) {
        const items = qc.getQueryData<PageData>(searchKey)?.products ?? [];
        const one = items[activeIdxRef.current];
        if (one) ids = [one.ID];
      }
      if (!ids.length) return;

      const prevCache = qc.getQueryData<PageData>(searchKey);
      const affectedProducts =
        prevCache?.products.filter((p) => ids.includes(p.ID)) ?? [];

      const oldStates = affectedProducts.map((p) => ({
        product: p,
        oldBody: {
          ...(body.category !== undefined && { category: p.Category }),
          ...(body.gender !== undefined && { gender: p.Gender }),
          ...(body.status !== undefined && { status: p.Status }),
          ...(body.restore !== undefined && { restore: true }),
        },
        newBody: body,
      }));
      const isPurge = body.restore === false && !body.status;
      if (!isPurge) {
        history.current.past.push(oldStates);
      }
      history.current.future = [];

      const fwdAction = affectedProducts.map((p) => ({ product: p, body }));
      applyHistoryCache(fwdAction);

      Promise.all(
        ids.map(
          (id, i) =>
            new Promise((resolve, reject) => {
              setTimeout(
                () =>
                  http
                    .patch(`/admin/products/${encodeURIComponent(id)}`, body)
                    .then(resolve)
                    .catch(reject),
                i * 40,
              );
            }),
        ),
      )
        .then(() => {
          flash(ids.length > 1 ? `Updated ${ids.length}` : label || "Updated");
          if (!forceIds && selected.size > 0) setSelected(new Set());
        })
        .catch((err: AxiosError<{ error: string }>) => {
          if (prevCache) qc.setQueryData<PageData>(searchKey, prevCache);
          if (!isPurge) history.current.past.pop(); // Revert history
          flash(err.response?.data?.error || "Bulk update failed", true);
        });
    },
    [selected, qc, searchKey, flash, applyHistoryCache],
  );

  const toggleSelect = useCallback(
    (id: string) =>
      setSelected((prev) => {
        const n = new Set(prev);
        if (n.has(id)) {
          n.delete(id);
        } else {
          n.add(id);
        }
        return n;
      }),
    [],
  );

  const selectAll = useCallback(
    () =>
      setSelected((prev) =>
        prev.size === products.length
          ? new Set()
          : new Set(products.map((p) => p.ID)),
      ),
    [products],
  );

  // ── navigation ──
  const itemCount = () =>
    qc.getQueryData<PageData>(searchKey)?.products.length ?? 0;
  useHotkeys(
    "ArrowRight, l",
    () => setActiveIdx(Math.min(activeIdxRef.current + 1, itemCount() - 1)),
    { preventDefault: true },
  );
  useHotkeys(
    "ArrowLeft, h",
    () => setActiveIdx(Math.max(activeIdxRef.current - 1, 0)),
    { preventDefault: true },
  );
  useHotkeys(
    "ArrowDown, j",
    () => setActiveIdx(Math.min(activeIdxRef.current + 6, itemCount() - 1)),
    { preventDefault: true },
  );
  useHotkeys(
    "ArrowUp, k",
    () => setActiveIdx(Math.max(activeIdxRef.current - 6, 0)),
    { preventDefault: true },
  );

  useHotkeys("ctrl+a, meta+a", (e) => {
    e.preventDefault();
    selectAll();
  });
  useHotkeys("escape", () => setSelected(new Set()), {
    enabled: selected.size > 0,
  });

  useHotkeys("u", undo, { ignoreModifiers: true });
  useHotkeys("ctrl+z, meta+z", undo);
  useHotkeys("ctrl+shift+z, meta+shift+z, ctrl+y, meta+y", redo);

  // ── shortcuts apply to selection if any, else focused card ──
  useHotkeys("1", () => bulkPatch({ category: "Tops" }, "→ Tops"));
  useHotkeys("2", () => bulkPatch({ category: "Bottoms" }, "→ Bottoms"));
  useHotkeys("3", () => bulkPatch({ category: "Dresses" }, "→ Dresses"));
  useHotkeys("4", () => bulkPatch({ category: "Outerwear" }, "→ Outerwear"));
  useHotkeys("5", () => bulkPatch({ category: "Footwear" }, "→ Footwear"));
  useHotkeys("6", () => bulkPatch({ category: "Bags" }, "→ Bags"));
  useHotkeys("7", () => bulkPatch({ category: "Jewellery" }, "→ Jewellery"));
  useHotkeys("8", () => bulkPatch({ category: "Headwear" }, "→ Headwear"));
  useHotkeys("9", () => bulkPatch({ category: "Activewear" }, "→ Activewear"));
  useHotkeys("0", () => bulkPatch({ category: "Ethnicwear" }, "→ Ethnicwear"));
  useHotkeys("q", () => bulkPatch({ category: "Innerwear" }, "→ Innerwear"));
  useHotkeys("w", () =>
    bulkPatch({ category: "Accessories" }, "→ Accessories"),
  );
  useHotkeys("m", () => bulkPatch({ gender: "male" }, "→ male"));
  useHotkeys("f", () => bulkPatch({ gender: "female" }, "→ female"));
  useHotkeys("x", () => bulkPatch({ gender: "unisex" }, "→ unisex"));
  useHotkeys("c", () => bulkPatch({ gender: "kids" }, "→ kids"));
  useHotkeys("o", () => bulkPatch({ gender: "unknown" }, "→ unknown"));
  useHotkeys("backspace, delete", (e) => {
    if (document.activeElement?.tagName === "INPUT") return;
    bulkPatch({ status: "Rejected", restore: false }, "Rejected");
  });
  useHotkeys("b", (e) => {
    if (document.activeElement?.tagName === "INPUT") return;
    bulkPatch({ restore: false }, "Deleted");
  });

  const active = products[activeIdx];
  const hasFilters = params.st || params.gn || params.ct || params.sq;

  return (
    <div className="space-y-4">
      {/* filter bar */}
      <div className="flex flex-wrap gap-2 items-end">
        <div className="flex flex-col gap-1">
          <label className="text-[10px] text-muted-foreground uppercase tracking-wide">
            Keyword
          </label>
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
            <input
              className="bg-secondary/50 border border-border rounded text-xs pl-7 pr-2 py-1.5 w-48 focus:outline-none focus:ring-1 focus:ring-primary"
              placeholder="title / brand / category…"
              value={draft.sq}
              onChange={(e) => setDraft((d) => ({ ...d, sq: e.target.value }))}
              onKeyDown={(e) => e.key === "Enter" && commit()}
            />
          </div>
        </div>
        <FilterSelect
          label="Status"
          value={draft.st}
          options={STATUSES}
          onChange={(v) => setDraft((d) => ({ ...d, st: v }))}
        />
        <FilterSelect
          label="Gender"
          value={draft.gn}
          options={GENDERS}
          onChange={(v) => setDraft((d) => ({ ...d, gn: v }))}
        />
        <FilterSelect
          label="Category"
          value={draft.ct}
          options={CATEGORIES}
          onChange={(v) => setDraft((d) => ({ ...d, ct: v }))}
        />
        <div className="flex flex-col gap-1">
          <label className="text-[10px] text-muted-foreground uppercase tracking-wide">
            Limit
          </label>
          <input
            type="number"
            min="1"
            max="1000"
            className="bg-secondary/50 border border-border rounded text-xs px-2 py-1.5 w-16 focus:outline-none focus:ring-1 focus:ring-primary"
            value={draft.lm}
            onChange={(e) =>
              setDraft((d) => ({ ...d, lm: parseInt(e.target.value) || 24 }))
            }
            onKeyDown={(e) => e.key === "Enter" && commit()}
          />
        </div>
        <button
          onClick={commit}
          className="px-3 py-1.5 bg-primary text-primary-foreground text-xs rounded font-semibold hover:bg-primary/90 transition-colors self-end"
        >
          Search
        </button>
        <button
          onClick={clear}
          className="px-3 py-1.5 bg-secondary text-secondary-foreground text-xs rounded font-semibold hover:bg-secondary/80 transition-colors self-end"
        >
          Clear
        </button>
        <div className="self-end ml-auto flex items-center gap-3 text-xs text-muted-foreground">
          {selected.size > 0 && (
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-400 font-medium">
              {selected.size} selected — use 1-9/q/w, m/f/o, DEL, or b
            </span>
          )}
          {total > 0 && <span>{total} results</span>}
        </div>
      </div>

      {/* toast */}
      {toast && (
        <div className="h-5 flex items-center">
          <span
            className={`text-xs font-medium px-2.5 py-1 rounded-full animate-in fade-in duration-200 ${
              toast.err
                ? "text-destructive bg-destructive/10"
                : "text-primary bg-primary/10"
            }`}
          >
            {toast.msg}
          </span>
        </div>
      )}

      {/* grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {Array.from({ length: 24 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      ) : products.length > 0 ? (
        <>
          <SelectionArea
            className="container select-none"
            onStart={({ event, selection }: SelectionEvent) => {
              if (!event?.ctrlKey && !event?.metaKey) {
                selection.clearSelection();
                setSelected(new Set());
              }
            }}
            onMove={({
              store: {
                changed: { added, removed },
              },
            }: SelectionEvent) => {
              setSelected((prev) => {
                const next = new Set(prev);
                added.forEach((el: Element) =>
                  next.add(el.getAttribute("data-key") as string),
                );
                removed.forEach((el: Element) =>
                  next.delete(el.getAttribute("data-key") as string),
                );
                return next;
              });
            }}
            selectables=".selectable"
            features={{
              touch: false,
              range: true,
              singleTap: { allow: false, intersect: "native" },
            }}
          >
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {products.map((p, i) => (
                <Card
                  key={p.ID}
                  p={p}
                  active={i === activeIdx}
                  selected={selected.has(p.ID)}
                  onClick={(e) => {
                    if (e.ctrlKey || e.metaKey) {
                      toggleSelect(p.ID);
                      setActiveIdx(i);
                    } else if (e.shiftKey) {
                      const min = Math.min(activeIdx, i);
                      const max = Math.max(activeIdx, i);
                      const n = new Set(selected);
                      for (let j = min; j <= max; j++) n.add(products[j].ID);
                      setSelected(n);
                      setActiveIdx(i);
                    } else {
                      if (selected.size > 0) setSelected(new Set());
                      setActiveIdx(i);
                    }
                  }}
                  onSelect={() => toggleSelect(p.ID)}
                />
              ))}
            </div>
          </SelectionArea>
          {totalPages > 1 && (
            <div className="flex justify-center items-center gap-2 pt-6 pb-2">
              <button
                disabled={params.pg <= 1}
                onClick={() => setParams({ pg: params.pg - 1 })}
                className="px-3 py-1.5 bg-secondary text-secondary-foreground text-xs rounded font-medium disabled:opacity-50 transition-opacity"
              >
                Prev
              </button>

              <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
                Page
                <input
                  type="number"
                  value={params.pg || ""}
                  onChange={(e) => {
                    const val = parseInt(e.target.value);
                    if (!isNaN(val) && val >= 1 && val <= totalPages)
                      setParams({ pg: val });
                  }}
                  className="w-12 text-center bg-secondary/50 border border-border rounded py-1 focus:outline-none focus:ring-1 focus:ring-primary [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                of {totalPages}
              </div>

              <button
                disabled={params.pg >= totalPages}
                onClick={() => setParams({ pg: params.pg + 1 })}
                className="px-3 py-1.5 bg-secondary text-secondary-foreground text-xs rounded font-medium disabled:opacity-50 transition-opacity"
              >
                Next
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="py-20 text-center border border-dashed border-border rounded-xl bg-card">
          <p className="text-muted-foreground">
            {hasFilters
              ? "No products match these filters."
              : "Use the filters above to search products."}
          </p>
        </div>
      )}

      {/* mobile quick-patch for focused product when nothing selected */}
      {active && selected.size === 0 && (
        <div className="md:hidden fixed bottom-0 left-0 right-0 bg-background border-t border-border p-3 z-50 shadow-[0_-4px_10px_rgba(0,0,0,0.05)]">
          <div className="max-w-7xl mx-auto flex flex-col gap-2">
            <div className="flex justify-between items-center text-xs">
              <span className="font-medium truncate mr-4">{active.Title}</span>
              <span className="text-muted-foreground shrink-0">
                {active.Category || "—"} · {active.Gender || "—"}
              </span>
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() =>
                    bulkPatch({ category: cat }, undefined, [active.ID])
                  }
                  className="py-1.5 px-2 bg-primary/10 hover:bg-primary/20 text-primary text-[11px] rounded font-semibold shrink-0 active:scale-95 transition-transform"
                >
                  {cat}
                </button>
              ))}
            </div>
            <div className="flex gap-1.5">
              {GENDERS.map((gen) => (
                <button
                  key={gen}
                  onClick={() =>
                    bulkPatch({ gender: gen }, undefined, [active.ID])
                  }
                  className="py-1.5 px-3 bg-secondary text-secondary-foreground text-[11px] rounded font-semibold capitalize active:scale-95 transition-transform"
                >
                  {gen}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default function Fixer() {
  const [tab, setTab] = useQueryState(
    "tab",
    parseAsString.withDefault("review"),
  );
  return (
    <div className="space-y-6 pb-64 md:pb-6">
      <div className="flex gap-1 border-b border-border">
        <TabBtn active={tab === "review"} onClick={() => setTab("review")}>
          Review
        </TabBtn>
        <TabBtn active={tab === "search"} onClick={() => setTab("search")}>
          <Search className="w-3.5 h-3.5 inline mr-1.5" />
          Search
        </TabBtn>
      </div>
      {tab === "review" ? <ReviewTab /> : <SearchTab />}
    </div>
  );
}
