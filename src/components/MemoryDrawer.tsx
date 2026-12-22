"use client";

import { useState } from "react";
import { Brain, Download, Plus, Search, Trash2, X } from "lucide-react";
import type { MemoryCategory, MemoryFact } from "@/lib/types";

interface MemoryDrawerProps {
  open: boolean;
  memories: MemoryFact[];
  backend: "file" | "upstash" | "ephemeral-tmp";
  onClose: () => void;
  onAdd: (fact: { key: string; value: string; category: MemoryCategory }) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

const CATEGORIES: MemoryCategory[] = [
  "profile",
  "preference",
  "goal",
  "project",
  "schedule",
  "finance",
  "other",
];

export function MemoryDrawer({
  open,
  memories,
  backend,
  onClose,
  onAdd,
  onDelete,
}: MemoryDrawerProps) {
  const [query, setQuery] = useState("");
  const [key, setKey] = useState("");
  const [value, setValue] = useState("");
  const [category, setCategory] = useState<MemoryCategory>("profile");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  if (!open) return null;

  const filtered = memories.filter((m) => {
    const q = query.toLowerCase().trim();
    if (!q) return true;
    return (
      m.key.toLowerCase().includes(q) ||
      m.value.toLowerCase().includes(q) ||
      m.category.toLowerCase().includes(q)
    );
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!key.trim() || !value.trim()) return;
    setSaving(true);
    setFormError(null);
    try {
      await onAdd({ key: key.trim(), value: value.trim(), category });
      setKey("");
      setValue("");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save memory fact.");
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(memories, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "paayal-memory.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const backendLabel =
    backend === "upstash"
      ? "Upstash Redis / KV (Persistent)"
      : backend === "ephemeral-tmp"
        ? "Vercel /tmp + Browser Sync (Add Upstash KV for cloud sync)"
        : "data/memory.json (Local persistent JSON)";

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="drawer" aria-label="Long-Term Memory Vault">
        <div className="drawer-header">
          <div className="drawer-title">
            <Brain size={17} color="#ff4d67" />
            <span>Memory Vault</span>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            {memories.length > 0 && (
              <button type="button" className="btn-ghost" onClick={handleExport} title="Export JSON">
                <Download size={13} />
                <span>JSON</span>
              </button>
            )}
            <button type="button" className="close-btn" onClick={onClose} aria-label="Close drawer">
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="drawer-body">
          <div className="panel-section" style={{ gap: 6 }}>
            <div className="section-label">Storage Engine</div>
            <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
              {backendLabel}
            </div>
            <div className="disclaimer" style={{ fontStyle: "normal" }}>
              Every saved fact is automatically injected into Paayal&apos;s brain on every turn.
              You can also just tell her &ldquo;Remember that I…&rdquo; by voice!
            </div>
          </div>

          <form className="panel-section" onSubmit={handleSubmit}>
            <div className="section-label">Add Memory Fact</div>
            <div className="row-2">
              <div className="field">
                <label htmlFor="mem-key">Label</label>
                <input
                  id="mem-key"
                  className="input"
                  placeholder="e.g. youtube_niche"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="mem-cat">Category</label>
                <select
                  id="mem-cat"
                  className="select"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as MemoryCategory)}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="field">
              <label htmlFor="mem-val">Fact</label>
              <textarea
                id="mem-val"
                className="textarea"
                placeholder="e.g. I run a tech & AI YouTube channel targeting Indian developers"
                value={value}
                onChange={(e) => setValue(e.target.value)}
              />
            </div>
            <button
              id="mem-save-btn"
              type="submit"
              className="btn-primary"
              disabled={saving || !key.trim() || !value.trim()}
            >
              <Plus size={14} />
              <span>{saving ? "Saving..." : "Save to Long-Term Memory"}</span>
            </button>
            {formError && (
              <div className="disclaimer" style={{ color: "var(--warn)", fontStyle: "normal" }}>
                {formError}
              </div>
            )}
          </form>

          <div className="field" style={{ position: "relative" }}>
            <Search
              size={14}
              color="#8a6e74"
              style={{ position: "absolute", left: 11, top: 11, pointerEvents: "none" }}
            />
            <input
              className="input"
              style={{ paddingLeft: 32 }}
              placeholder={`Search ${memories.length} memories...`}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          {filtered.length === 0 ? (
            <div className="empty-state">
              {memories.length === 0
                ? "No facts remembered yet. Add one above or tell Paayal something about yourself."
                : "No memories match your search."}
            </div>
          ) : (
            <div className="list-stack">
              {filtered.map((m) => (
                <div key={m.id} className="memory-card">
                  <div className="memory-card-top">
                    <span className="memory-key">{m.key}</span>
                    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      <span className="tool-tag">{m.category}</span>
                      <span className="tool-tag">{m.source}</span>
                      <button
                        type="button"
                        className="btn-danger-icon"
                        onClick={() => onDelete(m.id)}
                        aria-label={`Delete memory ${m.key}`}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                  <div className="memory-val">{m.value}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
