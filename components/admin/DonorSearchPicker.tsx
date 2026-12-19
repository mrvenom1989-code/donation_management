"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Donor } from "@/types/domain";

interface DonorSearchPickerProps {
  value: string;
  selectedLabel: string;
  disabled?: boolean;
  onSelect: (donor: Donor | null) => void;
}

export function DonorSearchPicker({
  value,
  selectedLabel,
  disabled = false,
  onSelect,
}: DonorSearchPickerProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<Donor[]>([]);
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (!open || disabled) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const q = query.trim();
        const url = q
          ? `/api/admin/donors?q=${encodeURIComponent(q)}`
          : "/api/admin/donors";
        const res = await fetch(url, { signal: controller.signal });
        const json = await res.json().catch(() => ({}));
        if (!controller.signal.aborted && res.ok) {
          setResults((json.donors ?? []) as Donor[]);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setResults([]);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, query.trim() ? 250 : 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, open, disabled]);

  if (disabled) {
    return (
      <input
        type="text"
        readOnly
        disabled
        value={selectedLabel || (value ? value : "No donor selected")}
        className="w-full rounded-lg border border-stone-300 bg-stone-100 px-3 py-2 text-sm text-stone-600 cursor-not-allowed"
      />
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="flex gap-1.5">
        <input
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          value={open ? query : selectedLabel}
          placeholder="Search donor by name, DNR-ID, email, or phone..."
          onFocus={() => {
            setOpen(true);
            setQuery("");
          }}
          onChange={(e) => {
            setOpen(true);
            setQuery(e.target.value);
          }}
          className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm focus:border-[#EA580C] focus:outline-none"
        />
        {value && (
          <button
            type="button"
            onClick={() => {
              onSelect(null);
              setQuery("");
              setOpen(true);
            }}
            className="shrink-0 rounded-lg border border-stone-300 px-2.5 py-2 text-xs font-medium text-stone-600 hover:bg-stone-50"
            title="Clear selected donor"
          >
            Clear
          </button>
        )}
      </div>
      {/* Hidden required input so native form validation enforces selecting a donor */}
      <input
        tabIndex={-1}
        aria-hidden="true"
        required
        value={value}
        onChange={() => {}}
        className="sr-only"
      />

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          className="absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-stone-200 bg-white shadow-lg divide-y divide-stone-100"
        >
          {loading ? (
            <li className="px-3 py-2.5 text-xs text-stone-500">
              Searching donors...
            </li>
          ) : results.length === 0 ? (
            <li className="px-3 py-2.5 text-xs text-stone-500">
              No matching donors found. Use &ldquo;+ New Donor&rdquo; to add one.
            </li>
          ) : (
            results.slice(0, 25).map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={d.id === value}
                  onClick={() => {
                    onSelect(d);
                    setOpen(false);
                    setQuery("");
                  }}
                  className={`w-full px-3 py-2 text-left text-xs hover:bg-amber-50 transition-colors ${
                    d.id === value ? "bg-amber-50/70" : ""
                  }`}
                >
                  <div className="font-semibold text-stone-900">
                    <span className="font-mono text-[#8B0000] mr-1.5">
                      {d.donor_code}
                    </span>
                    {d.full_name}
                  </div>
                  <div className="text-[11px] text-stone-500 truncate">
                    {d.email} &middot; {d.mobile_number}
                  </div>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
