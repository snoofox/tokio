import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import SelectionArea, { SelectionEvent } from "@viselect/react";
import {
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useHotkeys } from "react-hotkeys-hook";
import {
  useQueryStates,
  parseAsString,
  parseAsInteger,
} from "nuqs";
import http from "@/lib/http";
import { Search } from "lucide-react";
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
  "Sets",
  "Garbage",
  "Uncategorized",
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
  e: "Sets",
};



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


const filterParsers = {
  sq: parseAsString.withDefault(""),
  eq: parseAsString.withDefault(""),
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
    eq: params.eq,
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
  const [showShortcuts, setShowShortcuts] = useState(false);

  type PatchBody = { category?: string; gender?: string; status?: string; action?: "delete" };
  type SearchHistoryEntry = {
    product: Product;
    oldBody: PatchBody;
    newBody: PatchBody;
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
        params.eq,
        params.pg,
        params.lm,
      ] as const,
    [params.st, params.gn, params.ct, params.sq, params.eq, params.pg, params.lm],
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
            ...(params.eq && { exclude: params.eq }),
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
  }, [params.sq, params.eq, params.st, params.gn, params.ct, params.pg, setActiveIdx]);

  const commit = useCallback(
    () => setParams({ ...draft, pg: 1 }),
    [draft, setParams],
  );
  const clear = useCallback(() => {
    const e = { sq: "", eq: "", st: "", gn: "", ct: "", lm: 24 };
    setDraft(e);
    setParams({ ...e, pg: 1 });
  }, [setParams]);

  const applyHistoryCache = useCallback(
    (
      action: {
        product: Product;
        body: {
          category?: string;
          gender?: string;
          status?: string;
          action?: "delete";
        };
      }[],
    ) => {
      qc.setQueryData<PageData>(searchKey, (prev) => {
        if (!prev) return prev;
        const newProducts = [...prev.products];

        action.forEach(({ product, body }) => {
          const matchesFilter = (val: string, param: string) => {
            if (param.startsWith("-")) return val !== param.substring(1);
            return val === param;
          };

          const remove =
            body.action === "delete" ||
            (params.st && body.status && !matchesFilter(body.status, params.st)) ||
            (params.gn && body.gender && !matchesFilter(body.gender, params.gn)) ||
            (params.ct && body.category && !matchesFilter(body.category, params.ct));

          const idx = newProducts.findIndex((p) => p.ID === product.ID);
          if (remove) {
            if (idx >= 0) newProducts.splice(idx, 1);
          } else {
            const mergedUpdates: Partial<Product> = {};
            if (body.category !== undefined) mergedUpdates.Category = body.category;
            if (body.gender !== undefined) mergedUpdates.Gender = body.gender;
            if (body.status !== undefined) mergedUpdates.Status = body.status;

            if (idx >= 0) newProducts[idx] = { ...newProducts[idx], ...mergedUpdates };
            else newProducts.unshift({ ...product, ...mergedUpdates } as Product);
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

    const undoAction = action.map((a) => ({
      product: a.product,
      body: a.oldBody,
    }));
    applyHistoryCache(undoAction);

    Promise.allSettled(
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
    ).then((results) => {
      const failedIdxs = results
        .map((r, i) => (r.status === "rejected" ? i : -1))
        .filter((i) => i !== -1);

      if (failedIdxs.length === 0) {
        flash("Undid last action");
      } else {
        const failedItems = failedIdxs.map((i) => action[i]);
        applyHistoryCache(
          failedItems.map((a) => ({ product: a.product, body: a.newBody })),
        );

        const successfulItems = action.filter((_, i) => !failedIdxs.includes(i));
        const stackIdx = history.current.future.indexOf(action);
        if (stackIdx !== -1) history.current.future.splice(stackIdx, 1);
        if (successfulItems.length > 0) history.current.future.push(successfulItems);
        if (failedItems.length > 0) history.current.past.push(failedItems);

        flash(`Undo partially failed (${failedIdxs.length} errors)`, true);
      }
    });
  }, [applyHistoryCache, flash]);

  const redo = useCallback(() => {
    const action = history.current.future.pop();
    if (!action) return;
    history.current.past.push(action);

    const redoAction = action.map((a) => ({
      product: a.product,
      body: a.newBody,
    }));
    applyHistoryCache(redoAction);

    Promise.allSettled(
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
    ).then((results) => {
      const failedIdxs = results
        .map((r, i) => (r.status === "rejected" ? i : -1))
        .filter((i) => i !== -1);

      if (failedIdxs.length === 0) {
        flash("Redid action");
      } else {
        const failedItems = failedIdxs.map((i) => action[i]);
        applyHistoryCache(
          failedItems.map((a) => ({ product: a.product, body: a.oldBody })),
        );

        const successfulItems = action.filter((_, i) => !failedIdxs.includes(i));
        const stackIdx = history.current.past.indexOf(action);
        if (stackIdx !== -1) history.current.past.splice(stackIdx, 1);
        if (successfulItems.length > 0) history.current.past.push(successfulItems);
        if (failedItems.length > 0) history.current.future.push(failedItems);

        flash(`Redo partially failed (${failedIdxs.length} errors)`, true);
      }
    });
  }, [applyHistoryCache, flash]);

  const bulkPatch = useCallback(
    (
      body: {
        category?: string;
        gender?: string;
        status?: string;
        action?: "delete";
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
        },
        newBody: body,
      }));
      const isDelete = body.action === "delete";
      if (!isDelete) {
        history.current.past.push(oldStates);
      }
      history.current.future = [];

      const fwdAction = affectedProducts.map((p) => ({ product: p, body }));
      applyHistoryCache(fwdAction);

      Promise.allSettled(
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
      ).then((results) => {
        const failedIds = results
          .map((r, i) => (r.status === "rejected" ? ids[i] : null))
          .filter(Boolean) as string[];

        if (failedIds.length === 0) {
          flash(ids.length > 1 ? `Updated ${ids.length}` : label || "Updated");
          if (!forceIds && selected.size > 0) setSelected(new Set());
        } else {
          // Revert only the failed ones in the cache
          const failedOldStates = oldStates.filter((s) =>
            failedIds.includes(s.product.ID),
          );
          applyHistoryCache(
            failedOldStates.map((s) => ({
              product: s.product,
              body: s.oldBody,
            })),
          );

          // Fix history stack safely by replacing the reference (NO IN-PLACE MUTATION)
          if (!isDelete) {
            const successfulOldStates = oldStates.filter(
              (s) => !failedIds.includes(s.product.ID),
            );
            
            const pastIdx = history.current.past.indexOf(oldStates);
            if (pastIdx !== -1) {
              if (successfulOldStates.length > 0) {
                history.current.past[pastIdx] = successfulOldStates;
              } else {
                history.current.past.splice(pastIdx, 1);
              }
            }
          }

          // Flash error
          const firstErr = results.find(
            (r) => r.status === "rejected",
          ) as PromiseRejectedResult;
          const msg =
            (firstErr?.reason as AxiosError<{ error: string }>)?.response?.data?.error || "Update partially failed";
          flash(`${failedIds.length} failed: ${msg}`, true);
        }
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
  useHotkeys("w", () => bulkPatch({ category: "Accessories" }, "→ Accessories"));
  useHotkeys("e", () => bulkPatch({ category: "Sets" }, "→ Sets"));
  useHotkeys("m", () => bulkPatch({ gender: "male" }, "→ male"));
  useHotkeys("f", () => bulkPatch({ gender: "female" }, "→ female"));
  useHotkeys("x", () => bulkPatch({ gender: "unisex" }, "→ unisex"));
  useHotkeys("c", () => bulkPatch({ gender: "kids" }, "→ kids"));
  useHotkeys("o", () => bulkPatch({ gender: "unknown" }, "→ unknown"));
  useHotkeys("backspace, delete", (e) => {
    if (document.activeElement?.tagName === "INPUT") return;
    bulkPatch({ status: "Rejected", category: "Garbage" }, "Rejected");
  });
  useHotkeys("b", (e) => {
    if (document.activeElement?.tagName === "INPUT") return;
    bulkPatch({ action: "delete" }, "Deleted");
  });
  useHotkeys("p", (e) => {
    if (document.activeElement?.tagName === "INPUT") return;
    bulkPatch({ status: "Published" }, "Published");
  });
  useHotkeys("r", (e) => {
    if (document.activeElement?.tagName === "INPUT") return;
    bulkPatch({ status: "NeedsReview" }, "NeedsReview");
  });
  useHotkeys("shift+/, ?", (e) => {
    if (document.activeElement?.tagName === "INPUT") return;
    setShowShortcuts((prev) => !prev);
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
        <div className="flex flex-col gap-1">
          <label className="text-[10px] text-muted-foreground uppercase tracking-wide">
            Exclude Keyword
          </label>
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
            <input
              className="bg-secondary/50 border border-border rounded text-xs pl-7 pr-2 py-1.5 w-48 focus:outline-none focus:ring-1 focus:ring-primary"
              placeholder="exclude (comma sep)…"
              value={draft.eq}
              onChange={(e) => setDraft((d) => ({ ...d, eq: e.target.value }))}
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
              {selected.size} selected — press ? for shortcuts
            </span>
          )}
          {total > 0 && <span>{total} results</span>}
        </div>
      </div>

      {/* category key legend */}
      <div className="flex flex-wrap gap-1.5">
        {Object.entries(CAT_KEYS).map(([key, cat]) => (
          <div
            key={key}
            className="flex items-center gap-1 px-1.5 py-0.5 rounded border text-[11px] bg-secondary/50 border-border/60"
          >
            <kbd className="font-mono text-[10px] text-muted-foreground">{key}</kbd>
            <span className="text-secondary-foreground font-medium">{cat}</span>
          </div>
        ))}
        <div className="ml-auto flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <kbd className="bg-muted px-1 rounded border border-border text-[10px]">ctrl+a</kbd>{" "}
          select all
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

      {showShortcuts && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm" onClick={() => setShowShortcuts(false)}>
          <div className="bg-card border border-border rounded-lg shadow-lg p-6 max-w-md w-full" onClick={e => e.stopPropagation()}>
            <h2 className="text-lg font-semibold mb-4">Keyboard Shortcuts</h2>
            <div className="grid grid-cols-2 gap-y-2 text-sm">
              <div className="font-medium text-muted-foreground">Category</div>
              <div><kbd>1</kbd>-<kbd>0</kbd>, <kbd>q</kbd>, <kbd>w</kbd>, <kbd>e</kbd></div>
              
              <div className="font-medium text-muted-foreground">Gender</div>
              <div><kbd>m</kbd> (male), <kbd>f</kbd> (female), <kbd>x</kbd> (unisex), <kbd>c</kbd> (kids), <kbd>o</kbd> (unknown)</div>
              
              <div className="font-medium text-muted-foreground">Status</div>
              <div><kbd>p</kbd> (Publish), <kbd>r</kbd> (Needs Review), <kbd>Del</kbd> (Reject)</div>
              
              <div className="font-medium text-muted-foreground">Action</div>
              <div><kbd>b</kbd> (Delete)</div>
              
              <div className="font-medium text-muted-foreground">Selection</div>
              <div><kbd>Ctrl+A</kbd> (Select All), <kbd>Esc</kbd> (Clear)</div>
              
              <div className="font-medium text-muted-foreground">History</div>
              <div><kbd>u</kbd> (Undo), <kbd>Ctrl+Y</kbd> (Redo)</div>
              
              <div className="font-medium text-muted-foreground">Navigation</div>
              <div>Arrow Keys, <kbd>h</kbd> <kbd>j</kbd> <kbd>k</kbd> <kbd>l</kbd></div>
            </div>
            <div className="mt-6 text-right">
              <button className="px-4 py-2 bg-primary text-primary-foreground rounded text-sm font-semibold hover:bg-primary/90 transition-colors" onClick={() => setShowShortcuts(false)}>Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
export default function Fixer() {
  return (
    <div className="space-y-6 pb-64 md:pb-6">
      <SearchTab />
    </div>
  );
}
