"use client";

import React, { useEffect, useState } from "react";
import { api, AdminActivityItem, ClassItem, LanguageItem } from "@/lib/api";
import { Globe, Plus, Trash2, Link2, X, CheckCircle2, Sparkles } from "lucide-react";

interface LanguageRow {
  languageCode: string;
  languageName: string;
  demoUrl: string;
  fullUrl: string;
  isDefault: boolean;
  isActive: boolean;
}

const FALLBACK_LANGUAGES = [
  { code: "en", name: "English" },
  { code: "hi", name: "Hindi" },
];

interface AdminActivityLinksModalProps {
  isOpen: boolean;
  editingActivity: AdminActivityItem | null;
  classesList: ClassItem[];
  languagesList?: LanguageItem[];
  onClose: () => void;
  onSaved: (message: string) => Promise<void>;
}

export function AdminActivityLinksModal({
  isOpen,
  editingActivity,
  classesList,
  languagesList = [],
  onClose,
  onSaved,
}: AdminActivityLinksModalProps) {
  const [dynamicLangs, setDynamicLangs] = useState<Array<{ code: string; name: string }>>(
    languagesList.length > 0
      ? languagesList.filter((l) => l.isActive).map((l) => ({ code: l.code, name: l.name }))
      : FALLBACK_LANGUAGES
  );
  const [classId, setClassId] = useState<number>(classesList[0]?.id || 1);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [totalCheckpoints, setTotalCheckpoints] = useState(3);
  const [demoCheckpointsCount, setDemoCheckpointsCount] = useState(1);
  const [languages, setLanguages] = useState<LanguageRow[]>([
    {
      languageCode: "en",
      languageName: "English",
      demoUrl: "",
      fullUrl: "",
      isDefault: true,
      isActive: true,
    },
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);

    if (languagesList.length > 0) {
      const active = languagesList.filter((l) => l.isActive);
      setDynamicLangs(
        (active.length > 0 ? active : languagesList).map((l) => ({
          code: l.code,
          name: l.name,
        }))
      );
    } else {
      api.getActiveLanguages().then((res) => {
        if (res.success && res.data?.languages && res.data.languages.length > 0) {
          setDynamicLangs(res.data.languages.map((l) => ({ code: l.code, name: l.name })));
        }
      });
    }

    if (editingActivity) {
      setClassId(editingActivity.classId);
      setTitle(editingActivity.title);
      setDescription(editingActivity.description || "");
      setTotalCheckpoints(editingActivity.totalCheckpoints || 3);
      setDemoCheckpointsCount(editingActivity.demoCheckpointsCount ?? 1);

      if (editingActivity.languages && editingActivity.languages.length > 0) {
        setLanguages(
          editingActivity.languages.map((l) => ({
            languageCode: l.languageCode,
            languageName: l.languageName,
            demoUrl: l.demoUrl || "",
            fullUrl: l.fullUrl || "",
            isDefault: l.isDefault,
            isActive: l.isActive,
          }))
        );
      } else {
        const legacyUrl =
          editingActivity.storagePath && editingActivity.entryFile
            ? `/activities-storage/${editingActivity.storagePath}/${editingActivity.entryFile}`
            : "";
        setLanguages([
          {
            languageCode: "en",
            languageName: "English",
            demoUrl: legacyUrl,
            fullUrl: legacyUrl,
            isDefault: true,
            isActive: true,
          },
        ]);
      }
    } else {
      const firstClass = classesList[0];
      setClassId(firstClass?.id || 1);
      setTitle(firstClass ? `${firstClass.name} Learning Activity` : "Interactive Activity");
      setDescription("");
      setTotalCheckpoints(3);
      setDemoCheckpointsCount(1);
      setLanguages([
        {
          languageCode: "en",
          languageName: "English",
          demoUrl: "",
          fullUrl: "",
          isDefault: true,
          isActive: true,
        },
      ]);
    }
  }, [isOpen, editingActivity, classesList]);

  if (!isOpen) return null;

  function addLanguageRow() {
    const usedCodes = new Set(languages.map((l) => l.languageCode));
    const nextPreset = dynamicLangs.find((p) => !usedCodes.has(p.code));
    setLanguages((prev) => [
      ...prev,
      {
        languageCode: nextPreset ? nextPreset.code : `lang_${prev.length + 1}`,
        languageName: nextPreset ? nextPreset.name : "",
        demoUrl: "",
        fullUrl: "",
        isDefault: prev.length === 0,
        isActive: true,
      },
    ]);
  }

  function removeLanguageRow(index: number) {
    if (languages.length <= 1) return;
    setLanguages((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (!next.some((l) => l.isDefault) && next.length > 0) {
        next[0].isDefault = true;
      }
      return next;
    });
  }

  function updateLanguageField<K extends keyof LanguageRow>(
    index: number,
    field: K,
    value: LanguageRow[K]
  ) {
    setLanguages((prev) =>
      prev.map((row, idx) => {
        if (field === "isDefault") {
          return { ...row, isDefault: idx === index };
        }
        if (idx !== index) return row;
        const updated = { ...row, [field]: value };
        // Auto-generate code when typing languageName if code matches auto pattern or dynamic admin list
        if (field === "languageName" && typeof value === "string") {
          const matchedPreset = dynamicLangs.find(
            (p) => p.name.toLowerCase() === value.trim().toLowerCase()
          );
          if (matchedPreset) {
            updated.languageCode = matchedPreset.code;
          }
        }
        return updated;
      })
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    for (const row of languages) {
      if (!row.languageName.trim() || !row.languageCode.trim()) {
        setError("Every language variant needs both a Language Name and Code.");
        return;
      }
      if (!row.demoUrl.trim() && !row.fullUrl.trim()) {
        setError(`"${row.languageName}" must have at least a Demo Link or Full Version Link.`);
        return;
      }
    }

    setSaving(true);
    const res = await api.saveAdminActivityLinks({
      classId,
      title: title.trim(),
      description: description.trim() || null,
      totalCheckpoints,
      demoCheckpointsCount,
      isActive: true,
      languages: languages.map((l) => ({
        languageCode: l.languageCode.trim().toLowerCase(),
        languageName: l.languageName.trim(),
        demoUrl: l.demoUrl.trim() || null,
        fullUrl: l.fullUrl.trim() || null,
        isDefault: l.isDefault,
        isActive: l.isActive,
      })),
    });
    setSaving(false);

    if (!res.success) {
      setError(res.error?.message || "Failed to save activity links");
      return;
    }

    await onSaved(
      `Activity "${title.trim()}" saved with ${languages.length} language link variant(s)!`
    );
    onClose();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full p-6 shadow-2xl my-8">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Link2 className="w-5 h-5 text-indigo-600" />
              <span>
                {editingActivity
                  ? `Manage Activity Links & Languages (${editingActivity.className})`
                  : "Add Class Activity (Multi-Language Demo & Full Links)"}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              Provide Demo &amp; Full URLs per language. <strong>Using 1 link controlled by variables?</strong> Paste it in Demo URL and leave Full URL blank — LMS automatically sends <code>isSubscribed=0/1</code>, <code>lang</code>, <code>lastVisitedUrl</code>, and progress APIs!
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 mt-4">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          {/* Core Class & Activity Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target Class
              </label>
              <select
                required
                disabled={Boolean(editingActivity)}
                value={classId}
                onChange={(e) => setClassId(Number(e.target.value))}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 text-xs focus:outline-none focus:border-indigo-600 disabled:bg-slate-100"
              >
                {classesList.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Activity / Journey Title
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Class 1 Interactive Quest"
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 text-xs focus:outline-none focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Total Stages / Checkpoints
              </label>
              <input
                type="number"
                min={1}
                required
                value={totalCheckpoints}
                onChange={(e) => setTotalCheckpoints(Number(e.target.value))}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 text-xs focus:outline-none focus:border-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Free Demo Stages (Before Paywall)
              </label>
              <input
                type="number"
                min={0}
                max={totalCheckpoints}
                required
                value={demoCheckpointsCount}
                onChange={(e) => setDemoCheckpointsCount(Number(e.target.value))}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 text-xs focus:outline-none focus:border-indigo-600"
              />
            </div>
          </div>

          {/* Language Variants Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Globe className="w-4 h-4 text-indigo-600" />
                  <span>Language Variants ({languages.length})</span>
                </h4>
                <p className="text-[11px] text-slate-500">
                  Extend this activity into any language by adding Demo + Full links below.
                </p>
              </div>
              <button
                type="button"
                onClick={addLanguageRow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Language</span>
              </button>
            </div>

            <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
              {languages.map((row, index) => (
                <div
                  key={index}
                  className="border border-slate-200 rounded-2xl p-4 bg-slate-50/70 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-1 min-w-[240px]">
                      <input
                        type="text"
                        required
                        list="preset-languages-list"
                        value={row.languageName}
                        onChange={(e) =>
                          updateLanguageField(index, "languageName", e.target.value)
                        }
                        placeholder="Language Name (e.g. English, Hindi)"
                        className="flex-1 px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-900 focus:outline-none focus:border-indigo-600"
                      />
                      <input
                        type="text"
                        required
                        value={row.languageCode}
                        onChange={(e) =>
                          updateLanguageField(index, "languageCode", e.target.value)
                        }
                        placeholder="Code (en)"
                        className="w-24 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-700 focus:outline-none focus:border-indigo-600"
                      />
                    </div>

                    <div className="flex items-center gap-3">
                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="radio"
                          name="defaultLanguage"
                          checked={row.isDefault}
                          onChange={() => updateLanguageField(index, "isDefault", true)}
                          className="text-indigo-600 cursor-pointer"
                        />
                        <span>Default</span>
                      </label>

                      <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={row.isActive}
                          onChange={(e) =>
                            updateLanguageField(index, "isActive", e.target.checked)
                          }
                          className="rounded text-indigo-600 cursor-pointer"
                        />
                        <span>Active</span>
                      </label>

                      {languages.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeLanguageRow(index)}
                          className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 cursor-pointer"
                          title="Remove Language"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-sky-800 mb-1 flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-sky-600" />
                        <span>Demo Link URL (Free Students)</span>
                      </label>
                      <input
                        type="text"
                        value={row.demoUrl}
                        onChange={(e) => updateLanguageField(index, "demoUrl", e.target.value)}
                        placeholder="https://games.domain.com/class1-en-demo/"
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 font-mono focus:outline-none focus:border-sky-500"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-emerald-800 mb-1 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        <span>Full Version Link URL (Paid Students)</span>
                      </label>
                      <input
                        type="text"
                        value={row.fullUrl}
                        onChange={(e) => updateLanguageField(index, "fullUrl", e.target.value)}
                        placeholder="https://games.domain.com/class1-en-full/"
                        className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 font-mono focus:outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <datalist id="preset-languages-list">
              {dynamicLangs.map((p) => (
                <option key={p.code} value={p.name} />
              ))}
            </datalist>
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50 shadow-xs"
            >
              {saving ? "Saving Activity Links..." : "Save Activity & Language Links"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
