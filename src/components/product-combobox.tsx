"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/cn";

export interface ComboboxProduct {
  _id: string;
  name: string;
  sku: string;
  warehouses: { warehouseId: string; code: string; available: number }[];
}

/**
 * A product picker that can be typed into.
 *
 * The plain select worked until the catalogue reached 300 rows, at which point
 * finding one product meant scrolling a list you could not search. This filters
 * as you type, is driven from the keyboard, and shows the stock per warehouse in
 * the row itself, so picking the right product and the right warehouse is one
 * decision instead of two.
 */
export function ProductCombobox({
  products,
  value,
  onChange,
  placeholder = "Search name or SKU",
  id,
}: {
  products: ComboboxProduct[];
  value: string;
  onChange: (productId: string) => void;
  placeholder?: string;
  id?: string;
}) {
  const generatedId = useId();
  const inputId = id ?? `product-${generatedId}`;
  const listId = `${inputId}-list`;

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selected = products.find((product) => product._id === value);

  const matches = useMemo(() => {
    const term = query.trim().toLowerCase();
    const rows = term
      ? products.filter(
          (product) =>
            product.name.toLowerCase().includes(term) || product.sku.toLowerCase().includes(term),
        )
      : products;
    return rows.slice(0, 60);
  }, [products, query]);

  // A click anywhere else closes the list, the way a native select behaves.
  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  // Keep the highlighted row in view while arrowing through a long list.
  useEffect(() => {
    if (!open) return;
    document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [active, open, listId]);

  function choose(productId: string) {
    onChange(productId);
    setQuery("");
    setOpen(false);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((current) => {
        const next = current + step;
        if (next < 0) return matches.length - 1;
        if (next >= matches.length) return 0;
        return next;
      });
      return;
    }
    if (event.key === "Enter") {
      if (open && matches[active]) {
        event.preventDefault();
        choose(matches[active]._id);
      }
      return;
    }
    if (event.key === "Escape") {
      setOpen(false);
      setQuery("");
      return;
    }
    if (event.key === "Tab") {
      setOpen(false);
      setQuery("");
    }
  }

  return (
    <div ref={containerRef} className="relative min-w-0">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-dim" />
        <input
          id={inputId}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && matches[active] ? `${listId}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          value={open ? query : selected?.name ?? ""}
          placeholder={selected ? selected.name : placeholder}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => {
            setOpen(true);
            setQuery("");
          }}
          onKeyDown={onKeyDown}
          className="h-9 w-full min-w-0 max-w-full rounded-lg border border-line bg-panel pl-8 pr-8 text-sm text-chalk placeholder:text-dim focus-ring"
        />
        <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-dim" />
      </div>

      {open ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-[min(320px,50vh)] w-full overflow-y-auto overscroll-contain rounded-lg border border-line bg-[#0c0f13] py-1 shadow-2xl"
        >
          {matches.length === 0 ? (
            <li className="px-3 py-2 text-xs text-dim">No product matches that.</li>
          ) : (
            matches.map((product, index) => (
              <li
                key={product._id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={product._id === value}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(product._id)}
                onMouseEnter={() => setActive(index)}
                className={cn(
                  "cursor-pointer px-3 py-2 text-sm",
                  index === active ? "bg-panel-2 text-chalk" : "text-mist",
                )}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate">{product.name}</span>
                  <span className="shrink-0 font-mono text-[11px] text-dim">{product.sku}</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {product.warehouses.map((warehouse) => (
                    <span
                      key={warehouse.warehouseId}
                      className="rounded border border-line px-1.5 py-0.5 text-[10px] text-dim"
                    >
                      {warehouse.code} {warehouse.available}
                    </span>
                  ))}
                </div>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
