"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  api,
  SalesAgentAdminItem,
  SalesSummaryMetrics,
  SalesConvertedStudentItem,
  SalesPayoutHistoryItem,
} from "@/lib/api";
import {
  Users,
  Plus,
  Search,
  IndianRupee,
  Copy,
  Check,
  Edit2,
  Eye,
  CreditCard,
  Building2,
  History,
  Download,
  ShieldAlert,
  RefreshCw,
  X,
  Lock,
  Unlock,
  Ban,
  PlayCircle,
} from "lucide-react";

interface AdminSalesTabProps {
  onActionMessage: (msg: { type: "success" | "error"; text: string } | null) => void;
}

export function AdminSalesTab({ onActionMessage }: AdminSalesTabProps) {
  const [subTab, setSubTab] = useState<"partners" | "payouts">("partners");
  const [agents, setAgents] = useState<SalesAgentAdminItem[]>([]);
  const [summary, setSummary] = useState<SalesSummaryMetrics>({
    totalPartners: 0,
    activePartners: 0,
    portalEnabledPartners: 0,
    totalConvertedStudents: 0,
    totalCommissionEarnedInr: 0,
    totalPendingPayoutInr: 0,
    totalPaidPayoutInr: 0,
  });
  const [payoutsLedger, setPayoutsLedger] = useState<SalesPayoutHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const shareOrigin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingAgent, setEditingAgent] = useState<SalesAgentAdminItem | null>(null);
  const [assocAgent, setAssocAgent] = useState<SalesAgentAdminItem | null>(null);
  const [studentsModalAgent, setStudentsModalAgent] = useState<SalesAgentAdminItem | null>(null);
  const [payoutAgent, setPayoutAgent] = useState<SalesAgentAdminItem | null>(null);

  // Create form state
  const [createForm, setCreateForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    territory: "",
    fixedCommissionInr: "20",
    referCode: "",
    discountPercent: "0",
    discountFlatInr: "0",
    portalAccessEnabled: false,
    canViewStudentDetails: false,
    password: "",
    bankAccountHolder: "",
    bankName: "",
    bankAccountNumber: "",
    bankIfscCode: "",
    upiId: "",
  });
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Edit form state
  const [editForm, setEditForm] = useState({
    fullName: "",
    phone: "",
    email: "",
    territory: "",
    fixedCommissionInr: "20",
    applyCommissionScope: "NEW_ONLY" as "NEW_ONLY" | "INCLUDE_PENDING",
    portalAccessEnabled: false,
    canViewStudentDetails: false,
    password: "",
    discountPercent: "0",
    discountFlatInr: "0",
    referCodeActive: true,
    bankAccountHolder: "",
    bankName: "",
    bankAccountNumber: "",
    bankIfscCode: "",
    upiId: "",
  });

  // Association Modal State
  const [assocTargetStatus, setAssocTargetStatus] = useState<"ACTIVE" | "PAUSED" | "WITHDRAWN">("WITHDRAWN");
  const [assocReason, setAssocReason] = useState("");
  const [assocPendingAction, setAssocPendingAction] = useState<"KEEP_PENDING" | "CANCEL_PENDING">("KEEP_PENDING");

  // Students Drill-down Modal State
  const [studentsFilter, setStudentsFilter] = useState<"ALL" | "CONVERTED" | "REGISTERED_ONLY">("ALL");
  const [agentStudents, setAgentStudents] = useState<SalesConvertedStudentItem[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);

  // Payout Modal State
  const [payoutMethod, setPayoutMethod] = useState<"BANK_TRANSFER" | "UPI" | "CASH" | "OTHER">("BANK_TRANSFER");
  const [payoutUtr, setPayoutUtr] = useState("");
  const [payoutNotes, setPayoutNotes] = useState("");

  const fetchData = useCallback(async () => {
    const [agentsRes, payoutsRes] = await Promise.all([
      api.getAdminSalesAgents({ search: search || undefined, status: statusFilter }),
      api.getAdminSalesPayouts(),
    ]);
    if (agentsRes.success && agentsRes.data) {
      setAgents(agentsRes.data.agents);
      setSummary(agentsRes.data.summary);
    }
    if (payoutsRes.success && payoutsRes.data) {
      setPayoutsLedger(payoutsRes.data.payouts);
    }
    setLoading(false);
  }, [search, statusFilter]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.getAdminSalesAgents({ search: search || undefined, status: statusFilter }),
      api.getAdminSalesPayouts(),
    ]).then(([agentsRes, payoutsRes]) => {
      if (cancelled) return;
      if (agentsRes.success && agentsRes.data) {
        setAgents(agentsRes.data.agents);
        setSummary(agentsRes.data.summary);
      }
      if (payoutsRes.success && payoutsRes.data) {
        setPayoutsLedger(payoutsRes.data.payouts);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [search, statusFilter]);

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setModalError(null);
    const res = await api.createAdminSalesAgent({
      fullName: createForm.fullName,
      phone: createForm.phone,
      email: createForm.email || undefined,
      territory: createForm.territory || undefined,
      fixedCommissionInr: Number(createForm.fixedCommissionInr || 0),
      referCode: createForm.referCode || undefined,
      discountPercent: Number(createForm.discountPercent || 0),
      discountFlatInr: Number(createForm.discountFlatInr || 0),
      portalAccessEnabled: createForm.portalAccessEnabled,
      canViewStudentDetails: createForm.canViewStudentDetails,
      password: createForm.password || undefined,
      bankAccountHolder: createForm.bankAccountHolder || undefined,
      bankName: createForm.bankName || undefined,
      bankAccountNumber: createForm.bankAccountNumber || undefined,
      bankIfscCode: createForm.bankIfscCode || undefined,
      upiId: createForm.upiId || undefined,
    });
    if (res.success && res.data) {
      setShowCreateModal(false);
      setCreateForm({
        fullName: "",
        phone: "",
        email: "",
        territory: "",
        fixedCommissionInr: "20",
        referCode: "",
        discountPercent: "0",
        discountFlatInr: "0",
        portalAccessEnabled: false,
        canViewStudentDetails: false,
        password: "",
        bankAccountHolder: "",
        bankName: "",
        bankAccountNumber: "",
        bankIfscCode: "",
        upiId: "",
      });
      onActionMessage({ type: "success", text: `Sales Partner connected! Refer Code: ${res.data.referCode}` });
      await fetchData();
    } else {
      setModalError(res.error?.message || "Failed to create Sales Partner.");
    }
    setSubmitting(false);
  }

  function openEditModal(agent: SalesAgentAdminItem) {
    setEditingAgent(agent);
    setModalError(null);
    setEditForm({
      fullName: agent.fullName,
      phone: agent.phone,
      email: agent.email || "",
      territory: agent.territory || "",
      fixedCommissionInr: String(agent.fixedCommissionInr),
      applyCommissionScope: "NEW_ONLY",
      portalAccessEnabled: agent.portalAccessEnabled,
      canViewStudentDetails: agent.canViewStudentDetails,
      password: "",
      discountPercent: String(agent.referCodeDetails?.discountPercent ?? 0),
      discountFlatInr: String(agent.referCodeDetails?.discountFlatInr ?? 0),
      referCodeActive: agent.referCodeDetails?.isActive ?? true,
      bankAccountHolder: agent.bankDetails.bankAccountHolder || "",
      bankName: agent.bankDetails.bankName || "",
      bankAccountNumber: agent.bankDetails.bankAccountNumber || "",
      bankIfscCode: agent.bankDetails.bankIfscCode || "",
      upiId: agent.bankDetails.upiId || "",
    });
  }

  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingAgent) return;
    setSubmitting(true);
    setModalError(null);

    const res = await api.updateAdminSalesAgent(editingAgent.id, {
      fullName: editForm.fullName,
      phone: editForm.phone,
      email: editForm.email || null,
      territory: editForm.territory || null,
      fixedCommissionInr: Number(editForm.fixedCommissionInr || 0),
      applyCommissionScope: editForm.applyCommissionScope,
      portalAccessEnabled: editForm.portalAccessEnabled,
      canViewStudentDetails: editForm.canViewStudentDetails,
      ...(editForm.password.trim() ? { password: editForm.password.trim() } : {}),
      discountPercent: Number(editForm.discountPercent || 0),
      discountFlatInr: Number(editForm.discountFlatInr || 0),
      referCodeActive: editForm.referCodeActive,
      bankAccountHolder: editForm.bankAccountHolder || null,
      bankName: editForm.bankName || null,
      bankAccountNumber: editForm.bankAccountNumber || null,
      bankIfscCode: editForm.bankIfscCode || null,
      upiId: editForm.upiId || null,
    });

    if (res.success && res.data) {
      const extraMsg =
        res.data.updatedPendingCount > 0
          ? ` (${res.data.updatedPendingCount} pending conversion rates updated)`
          : "";
      setEditingAgent(null);
      onActionMessage({ type: "success", text: `Partner '${editForm.fullName}' updated${extraMsg}.` });
      await fetchData();
    } else {
      setModalError(res.error?.message || "Failed to update partner.");
    }
    setSubmitting(false);
  }

  async function handleAssociationSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!assocAgent) return;
    setSubmitting(true);
    setModalError(null);
    const res = await api.updateAdminSalesAssociation(assocAgent.id, {
      status: assocTargetStatus,
      reason: assocReason || undefined,
      pendingCommissionAction: assocTargetStatus === "WITHDRAWN" ? assocPendingAction : "KEEP_PENDING",
    });
    if (res.success && res.data) {
      setAssocAgent(null);
      onActionMessage({
        type: "success",
        text: `Partner '${assocAgent.fullName}' association updated to ${res.data.status}.`,
      });
      await fetchData();
    } else {
      setModalError(res.error?.message || "Failed to update association status.");
    }
    setSubmitting(false);
  }

  async function openStudentsModal(
    agent: SalesAgentAdminItem,
    filter: "ALL" | "CONVERTED" | "REGISTERED_ONLY" = "ALL"
  ) {
    setStudentsModalAgent(agent);
    setStudentsFilter(filter);
    setLoadingStudents(true);
    const res = await api.getAdminSalesAgentStudents(agent.id, filter);
    if (res.success && res.data) {
      setAgentStudents(res.data.students);
    }
    setLoadingStudents(false);
  }

  async function handleRecordPayoutSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!payoutAgent) return;
    setSubmitting(true);
    setModalError(null);
    const res = await api.recordAdminSalesPayout(payoutAgent.id, {
      paymentMethod: payoutMethod,
      transactionReference: payoutUtr,
      notes: payoutNotes || undefined,
    });
    if (res.success && res.data) {
      setPayoutAgent(null);
      setPayoutUtr("");
      setPayoutNotes("");
      onActionMessage({
        type: "success",
        text: `Payout of ₹${res.data.amountInr} (${res.data.convertedStudentsCount} students) recorded for ${payoutAgent.fullName}.`,
      });
      await fetchData();
    } else {
      setModalError(res.error?.message || "Failed to record payout.");
    }
    setSubmitting(false);
  }

  function exportStudentsCsv() {
    if (!studentsModalAgent || agentStudents.length === 0) return;
    const header = [
      "Student Name",
      "Email",
      "Mobile",
      "Class",
      "School",
      "City",
      "Signup Date",
      "Plan",
      "Amount Paid (INR)",
      "Paid Date",
      "Commission (INR)",
      "Status",
    ];
    const rows = agentStudents.map((s) => [
      s.fullName,
      s.email,
      s.mobileNumber,
      s.classGrade,
      s.schoolName,
      s.city,
      new Date(s.signupDate).toLocaleDateString(),
      s.planTitle || "Free/Demo",
      s.amountPaidInr ?? 0,
      s.paidAt ? new Date(s.paidAt).toLocaleDateString() : "",
      s.commissionAmountInr,
      s.commissionStatus,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sales_students_${studentsModalAgent.fullName.replace(/\s+/g, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Active Partners
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">
            {summary.activePartners}
            <span className="text-xs font-semibold text-slate-400 ml-1">
              / {summary.totalPartners}
            </span>
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Portal Enabled: {summary.portalEnabledPartners}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Converted Students
          </div>
          <div className="text-2xl font-black text-indigo-700 mt-1">
            {summary.totalConvertedStudents}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Paid Subscriptions</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
            Total Commission
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">
            ₹{summary.totalCommissionEarnedInr.toLocaleString("en-IN")}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">All active conversions</div>
        </div>

        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">
            Pending to Pay
          </div>
          <div className="text-2xl font-black text-amber-900 mt-1">
            ₹{summary.totalPendingPayoutInr.toLocaleString("en-IN")}
          </div>
          <div className="text-[11px] text-amber-700 mt-1">Awaiting transfer</div>
        </div>

        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-bold text-emerald-800 uppercase tracking-wider">
            Total Paid Out
          </div>
          <div className="text-2xl font-black text-emerald-900 mt-1">
            ₹{summary.totalPaidPayoutInr.toLocaleString("en-IN")}
          </div>
          <div className="text-[11px] text-emerald-700 mt-1">
            {payoutsLedger.length} payout record(s)
          </div>
        </div>
      </div>

      {/* Sub-navigation + Connect Partner CTA */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setSubTab("partners")}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              subTab === "partners"
                ? "bg-indigo-600 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Sales Partners ({agents.length})</span>
          </button>
          <button
            onClick={() => setSubTab("payouts")}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
              subTab === "payouts"
                ? "bg-indigo-600 text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
            }`}
          >
            <History className="w-4 h-4" />
            <span>Payout History ({payoutsLedger.length})</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={fetchData}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            onClick={() => {
              setModalError(null);
              setShowCreateModal(true);
            }}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Connect Sales Partner</span>
          </button>
        </div>
      </div>

      {/* SUBTAB 1: SALES PARTNERS TABLE */}
      {subTab === "partners" && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search partner name, phone, territory, or refer code..."
                className="w-full pl-9 pr-4 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active Only</option>
              <option value="PAUSED">Paused Only</option>
              <option value="WITHDRAWN">Withdrawn Only</option>
            </select>
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400">Loading sales partners...</div>
          ) : agents.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-200 rounded-xl text-xs text-slate-500">
              No sales partners found. Click <strong>Connect Sales Partner</strong> to add your first partner.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px] tracking-wider">
                    <th className="py-3 pr-4">Sales Partner</th>
                    <th className="py-3 px-3">Refer Code &amp; Link</th>
                    <th className="py-3 px-3">Rate / Student</th>
                    <th className="py-3 px-3">Converted / Leads</th>
                    <th className="py-3 px-3">Pending / Paid</th>
                    <th className="py-3 px-3">Bank / UPI</th>
                    <th className="py-3 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {agents.map((a) => {
                    const shareLink = a.referCode ? `${shareOrigin}/register?ref=${a.referCode}` : "";
                    return (
                      <tr key={a.id} className="hover:bg-slate-50 align-top">
                        <td className="py-3.5 pr-4">
                          <div className="font-bold text-slate-900">{a.fullName}</div>
                          <div className="text-[11px] text-slate-500">
                            {a.phone || "No phone"} {a.email ? `• ${a.email}` : ""}
                          </div>
                          {a.territory && (
                            <div className="text-[11px] text-slate-400">{a.territory}</div>
                          )}
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                a.associationStatus === "ACTIVE"
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : a.associationStatus === "PAUSED"
                                    ? "bg-amber-50 text-amber-700 border border-amber-200"
                                    : "bg-rose-50 text-rose-700 border border-rose-200"
                              }`}
                            >
                              {a.associationStatus}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 ${
                                a.portalAccessEnabled
                                  ? "bg-indigo-50 text-indigo-700 border border-indigo-200"
                                  : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {a.portalAccessEnabled ? (
                                <>
                                  <Unlock className="w-2.5 h-2.5" />
                                  <span>Portal ON</span>
                                </>
                              ) : (
                                <>
                                  <Lock className="w-2.5 h-2.5" />
                                  <span>No Portal</span>
                                </>
                              )}
                            </span>
                            {a.canViewStudentDetails && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                Full Student Access
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          {a.referCode ? (
                            <div className="space-y-1">
                              <div className="flex items-center gap-1.5">
                                <span className="font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-900">
                                  {a.referCode}
                                </span>
                                <button
                                  onClick={() => {
                                    navigator.clipboard.writeText(shareLink);
                                    setCopiedCode(a.referCode);
                                    setTimeout(() => setCopiedCode(null), 2000);
                                  }}
                                  title="Copy shareable registration link"
                                  className="p-1 rounded-md hover:bg-slate-200 text-slate-600 cursor-pointer"
                                >
                                  {copiedCode === a.referCode ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                              <div className="text-[10px] text-slate-500">
                                {a.referCodeDetails?.discountFlatInr
                                  ? `Student ₹${a.referCodeDetails.discountFlatInr} OFF`
                                  : a.referCodeDetails?.discountPercent
                                    ? `Student ${a.referCodeDetails.discountPercent}% OFF`
                                    : "0% Discount (Tracking Only)"}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="py-3.5 px-3 font-extrabold text-slate-900">
                          ₹{a.fixedCommissionInr}
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="font-bold text-indigo-700">
                            {a.convertedCount} Converted
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {a.registeredLeadsCount} Total Signups
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="font-bold text-amber-700">
                            Pending: ₹{a.pendingInr.toLocaleString("en-IN")}
                          </div>
                          <div className="text-[11px] text-emerald-700 font-semibold">
                            Paid: ₹{a.paidInr.toLocaleString("en-IN")}
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          {a.hasBankDetails ? (
                            <div className="text-[11px]">
                              <span className="font-bold text-emerald-700">Ready</span>
                              <div className="text-slate-500">
                                {a.bankDetails.upiId
                                  ? a.bankDetails.upiId
                                  : a.bankDetails.maskedAccountNumber}
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11px] font-semibold text-amber-700">
                              Not Added
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 pl-3 text-right">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <button
                              onClick={() => openStudentsModal(a, "ALL")}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Students</span>
                            </button>
                            {a.pendingInr > 0 && (
                              <button
                                onClick={() => {
                                  setModalError(null);
                                  setPayoutAgent(a);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <IndianRupee className="w-3.5 h-3.5" />
                                <span>Pay ₹{a.pendingInr}</span>
                              </button>
                            )}
                            <button
                              onClick={() => openEditModal(a)}
                              className="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              onClick={() => {
                                setModalError(null);
                                setAssocAgent(a);
                                setAssocTargetStatus(
                                  a.associationStatus === "ACTIVE" ? "WITHDRAWN" : "ACTIVE"
                                );
                                setAssocReason("");
                                setAssocPendingAction("KEEP_PENDING");
                              }}
                              className={`px-2.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer ${
                                a.associationStatus === "ACTIVE"
                                  ? "bg-rose-50 hover:bg-rose-100 text-rose-700"
                                  : "bg-emerald-50 hover:bg-emerald-100 text-emerald-700"
                              }`}
                            >
                              {a.associationStatus === "ACTIVE" ? (
                                <>
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Withdraw / Pause</span>
                                </>
                              ) : (
                                <>
                                  <PlayCircle className="w-3.5 h-3.5" />
                                  <span>Reactivate</span>
                                </>
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: GLOBAL PAYOUT HISTORY LEDGER */}
      {subTab === "payouts" && (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
          <h3 className="text-sm font-bold text-slate-900 mb-3">
            Commission Payout History Ledger
          </h3>
          {payoutsLedger.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
              No commission payouts recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px] tracking-wider">
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 px-3">Sales Partner</th>
                    <th className="py-3 px-3">Amount Paid</th>
                    <th className="py-3 px-3">Students Settled</th>
                    <th className="py-3 px-3">Mode</th>
                    <th className="py-3 px-3">UTR / Ref No.</th>
                    <th className="py-3 px-3">Bank / UPI Snapshot</th>
                    <th className="py-3 pl-3">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payoutsLedger.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 text-slate-700">
                        {new Date(p.paidAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900">{p.agentName}</div>
                        <div className="text-[11px] text-slate-500">{p.agentPhone}</div>
                      </td>
                      <td className="py-3 px-3 font-extrabold text-emerald-700">
                        ₹{p.amountInr.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-3 font-semibold">{p.convertedStudentsCount}</td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold text-[10px]">
                          {p.paymentMethod}
                        </span>
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold text-slate-800">
                        {p.transactionReference}
                      </td>
                      <td className="py-3 px-3 text-slate-500">
                        {p.bankSnapshot?.upiId
                          ? `UPI: ${p.bankSnapshot.upiId}`
                          : p.bankSnapshot?.maskedAccountNumber
                            ? `${p.bankSnapshot.bankName || "Bank"} (${p.bankSnapshot.maskedAccountNumber})`
                            : "—"}
                      </td>
                      <td className="py-3 pl-3 text-slate-500">{p.notes || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* MODAL 1: CONNECT NEW SALES PARTNER */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">Connect New Sales Partner</h3>
                <p className="text-xs text-slate-500">
                  Assign a refer code &amp; fixed per-student commission. Portal access stays OFF by default unless you enable it.
                </p>
              </div>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={createForm.fullName}
                    onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                    placeholder="e.g. Rahul Verma"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone Number</label>
                  <input
                    type="text"
                    value={createForm.phone}
                    onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                    placeholder="e.g. 9876543210"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Zone / Territory</label>
                  <input
                    type="text"
                    value={createForm.territory}
                    onChange={(e) => setCreateForm({ ...createForm, territory: e.target.value })}
                    placeholder="e.g. Lucknow North"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Fixed Commission per Student (₹) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={createForm.fixedCommissionInr}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, fixedCommissionInr: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Refer Code (Leave blank for XYZ001...)
                  </label>
                  <input
                    type="text"
                    value={createForm.referCode}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, referCode: e.target.value.toUpperCase() })
                    }
                    placeholder="Auto: XYZ001, XYZ002..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono uppercase bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Student Discount (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={95}
                    value={createForm.discountPercent}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, discountPercent: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Student Flat Discount (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={createForm.discountFlatInr}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, discountFlatInr: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  />
                </div>
              </div>

              {/* Portal Access Toggle */}
              <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={createForm.portalAccessEnabled}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, portalAccessEnabled: e.target.checked })
                    }
                    className="mt-0.5 w-4 h-4 rounded text-indigo-600"
                  />
                  <div>
                    <div className="font-bold text-indigo-950">
                      Grant Sales Partner Portal Login (/sales)
                    </div>
                    <div className="text-[11px] text-indigo-700">
                      Keep unchecked for standard partners (Admin tracks everything). Enable for major partners (1000+ conversions).
                    </div>
                  </div>
                </label>

                {createForm.portalAccessEnabled && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Login Email *
                      </label>
                      <input
                        type="email"
                        required={createForm.portalAccessEnabled}
                        value={createForm.email}
                        onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                        placeholder="partner@email.com"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Portal Password *
                      </label>
                      <input
                        type="password"
                        required={createForm.portalAccessEnabled}
                        minLength={6}
                        value={createForm.password}
                        onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                        placeholder="Min 6 characters"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                      />
                    </div>
                    <label className="sm:col-span-2 flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-indigo-900">
                      <input
                        type="checkbox"
                        checked={createForm.canViewStudentDetails}
                        onChange={(e) =>
                          setCreateForm({
                            ...createForm,
                            canViewStudentDetails: e.target.checked,
                          })
                        }
                        className="w-4 h-4 rounded text-indigo-600"
                      />
                      <span>
                        Allow Full Student Details Visibility (Otherwise only conversion count &amp; total ₹ shown)
                      </span>
                    </label>
                  </div>
                )}
              </div>

              {/* Optional Bank / UPI (Admin can save on behalf of partner) */}
              <div className="p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-slate-500" />
                  <span>Bank / UPI Details (Optional — Admin or Partner can add)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={createForm.bankAccountHolder}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, bankAccountHolder: e.target.value })
                    }
                    placeholder="Account Holder Name"
                    className="px-3 py-2 rounded-xl border border-slate-300"
                  />
                  <input
                    type="text"
                    value={createForm.bankName}
                    onChange={(e) => setCreateForm({ ...createForm, bankName: e.target.value })}
                    placeholder="Bank Name"
                    className="px-3 py-2 rounded-xl border border-slate-300"
                  />
                  <input
                    type="text"
                    value={createForm.bankAccountNumber}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, bankAccountNumber: e.target.value })
                    }
                    placeholder="Account Number"
                    className="px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                  <input
                    type="text"
                    value={createForm.bankIfscCode}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, bankIfscCode: e.target.value.toUpperCase() })
                    }
                    placeholder="IFSC Code"
                    className="px-3 py-2 rounded-xl border border-slate-300 font-mono uppercase"
                  />
                  <input
                    type="text"
                    value={createForm.upiId}
                    onChange={(e) => setCreateForm({ ...createForm, upiId: e.target.value })}
                    placeholder="UPI ID (optional)"
                    className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  {modalError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {submitting ? "Connecting..." : "Connect Partner"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: EDIT PARTNER / COMMISSION RATE / PERMISSIONS */}
      {editingAgent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Manage Partner: {editingAgent.fullName}
                </h3>
                <p className="text-xs text-slate-500">
                  Alter commission rate anytime, grant/revoke portal access, or update bank details.
                </p>
              </div>
              <button
                onClick={() => setEditingAgent(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={editForm.fullName}
                    onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                  <input
                    type="text"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Territory</label>
                  <input
                    type="text"
                    value={editForm.territory}
                    onChange={(e) => setEditForm({ ...editForm, territory: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Fixed Commission per Student (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={editForm.fixedCommissionInr}
                    onChange={(e) =>
                      setEditForm({ ...editForm, fixedCommissionInr: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>
              </div>

              {Number(editForm.fixedCommissionInr) !== editingAgent.fixedCommissionInr && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                  <div className="font-bold text-amber-900">
                    Commission changed from ₹{editingAgent.fixedCommissionInr} to ₹
                    {Number(editForm.fixedCommissionInr || 0)}. Apply to:
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="scope"
                      checked={editForm.applyCommissionScope === "NEW_ONLY"}
                      onChange={() =>
                        setEditForm({ ...editForm, applyCommissionScope: "NEW_ONLY" })
                      }
                    />
                    <span>
                      <strong>New Conversions Only</strong> (Existing unpaid records stay at old rate)
                    </span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="scope"
                      checked={editForm.applyCommissionScope === "INCLUDE_PENDING"}
                      onChange={() =>
                        setEditForm({ ...editForm, applyCommissionScope: "INCLUDE_PENDING" })
                      }
                    />
                    <span>
                      <strong>Also Update All Unpaid (PENDING) Conversions</strong> (Already PAID receipts remain locked)
                    </span>
                  </label>
                </div>
              )}

              {/* Portal Permissions */}
              <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-3">
                <label className="flex items-center gap-2 cursor-pointer font-bold text-indigo-950">
                  <input
                    type="checkbox"
                    checked={editForm.portalAccessEnabled}
                    onChange={(e) =>
                      setEditForm({ ...editForm, portalAccessEnabled: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-indigo-600"
                  />
                  <span>Enable Partner Portal Login (/sales) — No Device Lock</span>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Login Email</label>
                    <input
                      type="email"
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                      placeholder="partner@email.com"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      {editingAgent.userId ? "Reset Password (Optional)" : "Set Password *"}
                    </label>
                    <input
                      type="password"
                      value={editForm.password}
                      onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                      placeholder={editingAgent.userId ? "Leave blank to keep existing" : "Min 6 characters"}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 cursor-pointer text-[11px] font-semibold text-indigo-900">
                  <input
                    type="checkbox"
                    checked={editForm.canViewStudentDetails}
                    onChange={(e) =>
                      setEditForm({ ...editForm, canViewStudentDetails: e.target.checked })
                    }
                    className="w-4 h-4 rounded text-indigo-600"
                  />
                  <span>
                    Allow Extended Student Details View (Recommended only for 1000+ Major Partners)
                  </span>
                </label>
              </div>

              {/* Refer Code Config */}
              {editingAgent.referCode && (
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                  <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editForm.referCodeActive}
                      onChange={(e) =>
                        setEditForm({ ...editForm, referCodeActive: e.target.checked })
                      }
                      className="w-4 h-4 rounded"
                    />
                    <span>Refer Code Active ({editingAgent.referCode})</span>
                  </label>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Student Discount (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={95}
                      value={editForm.discountPercent}
                      onChange={(e) =>
                        setEditForm({ ...editForm, discountPercent: e.target.value })
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Student Flat Discount (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={editForm.discountFlatInr}
                      onChange={(e) =>
                        setEditForm({ ...editForm, discountFlatInr: e.target.value })
                      }
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white"
                    />
                  </div>
                </div>
              )}

              {/* Bank / UPI */}
              <div className="p-3.5 rounded-xl border border-slate-200 space-y-2.5">
                <div className="font-bold text-slate-800">Bank / UPI Details</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={editForm.bankAccountHolder}
                    onChange={(e) =>
                      setEditForm({ ...editForm, bankAccountHolder: e.target.value })
                    }
                    placeholder="Account Holder Name"
                    className="px-3 py-2 rounded-xl border border-slate-300"
                  />
                  <input
                    type="text"
                    value={editForm.bankName}
                    onChange={(e) => setEditForm({ ...editForm, bankName: e.target.value })}
                    placeholder="Bank Name"
                    className="px-3 py-2 rounded-xl border border-slate-300"
                  />
                  <input
                    type="text"
                    value={editForm.bankAccountNumber}
                    onChange={(e) =>
                      setEditForm({ ...editForm, bankAccountNumber: e.target.value })
                    }
                    placeholder="Account Number"
                    className="px-3 py-2 rounded-xl border border-slate-300 font-mono"
                  />
                  <input
                    type="text"
                    value={editForm.bankIfscCode}
                    onChange={(e) =>
                      setEditForm({ ...editForm, bankIfscCode: e.target.value.toUpperCase() })
                    }
                    placeholder="IFSC Code"
                    className="px-3 py-2 rounded-xl border border-slate-300 font-mono uppercase"
                  />
                  <input
                    type="text"
                    value={editForm.upiId}
                    onChange={(e) => setEditForm({ ...editForm, upiId: e.target.value })}
                    placeholder="UPI ID"
                    className="sm:col-span-2 px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  {modalError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingAgent(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {submitting ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: ASSOCIATION CONTROL (PAUSE / WITHDRAW / REACTIVATE) */}
      {assocAgent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-rose-600" />
                <span>Partner Association Control</span>
              </h3>
              <button
                onClick={() => setAssocAgent(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 mb-4">
              Partner: <strong>{assocAgent.fullName}</strong> (Current status:{" "}
              <strong>{assocAgent.associationStatus}</strong>)
            </p>

            <form onSubmit={handleAssociationSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Action Status</label>
                <select
                  value={assocTargetStatus}
                  onChange={(e) =>
                    setAssocTargetStatus(e.target.value as "ACTIVE" | "PAUSED" | "WITHDRAWN")
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                >
                  <option value="WITHDRAWN">Withdraw Association Permanently (Revoke Code &amp; Login)</option>
                  <option value="PAUSED">Pause Association Temporarily</option>
                  <option value="ACTIVE">Reactivate Association &amp; Refer Code</option>
                </select>
              </div>

              {assocTargetStatus === "WITHDRAWN" && assocAgent.pendingInr > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5">
                  <div className="font-bold text-amber-900">
                    Pending Commission: ₹{assocAgent.pendingInr}
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      name="pendingAction"
                      checked={assocPendingAction === "KEEP_PENDING"}
                      onChange={() => setAssocPendingAction("KEEP_PENDING")}
                    />
                    <span>Keep Pending Payable for Final Settlement</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer text-rose-700">
                    <input
                      type="radio"
                      name="pendingAction"
                      checked={assocPendingAction === "CANCEL_PENDING"}
                      onChange={() => setAssocPendingAction("CANCEL_PENDING")}
                    />
                    <span>Cancel Unpaid Pending Commissions</span>
                  </label>
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Reason / Remarks (Optional)
                </label>
                <input
                  type="text"
                  value={assocReason}
                  onChange={(e) => setAssocReason(e.target.value)}
                  placeholder="e.g. Contract ended by Admin"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  {modalError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAssocAgent(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {submitting ? "Updating..." : "Confirm Update"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: VIEW CONVERTED STUDENTS (ADMIN TRACKING + CSV EXPORT) */}
      {studentsModalAgent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-4xl w-full p-6 shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Student Conversions — {studentsModalAgent.fullName}
                </h3>
                <p className="text-xs text-slate-500">
                  Refer Code: <strong className="font-mono">{studentsModalAgent.referCode}</strong> •
                  Converted: <strong>{studentsModalAgent.convertedCount}</strong> • Total Signups:{" "}
                  <strong>{studentsModalAgent.registeredLeadsCount}</strong>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={exportStudentsCsv}
                  disabled={agentStudents.length === 0}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  onClick={() => setStudentsModalAgent(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex gap-2 mb-3">
              {(["ALL", "CONVERTED", "REGISTERED_ONLY"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => openStudentsModal(studentsModalAgent, tab)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                    studentsFilter === tab
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {tab === "ALL"
                    ? "All Students"
                    : tab === "CONVERTED"
                      ? "Paid Converted"
                      : "Registered / Demo Only"}
                </button>
              ))}
            </div>

            <div className="overflow-y-auto flex-1 border border-slate-200 rounded-xl">
              {loadingStudents ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  Loading student conversions...
                </div>
              ) : agentStudents.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-400">
                  No students match this filter yet.
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 sticky top-0">
                    <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                      <th className="py-2.5 px-3">Student</th>
                      <th className="py-2.5 px-3">Class / School / City</th>
                      <th className="py-2.5 px-3">Signup Date</th>
                      <th className="py-2.5 px-3">Plan &amp; Paid Amount</th>
                      <th className="py-2.5 px-3">Commission</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {agentStudents.map((s) => (
                      <tr key={s.studentUserId} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900">{s.fullName}</div>
                          <div className="text-[11px] text-slate-500">
                            {s.mobileNumber} • {s.email}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div>{s.classGrade}</div>
                          <div className="text-[11px] text-slate-500">
                            {s.schoolName} {s.city ? `(${s.city})` : ""}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {new Date(s.signupDate).toLocaleDateString()}
                        </td>
                        <td className="py-2.5 px-3">
                          {s.amountPaidInr ? (
                            <div>
                              <span className="font-bold text-slate-900">₹{s.amountPaidInr}</span>
                              <div className="text-[11px] text-slate-500">{s.planTitle}</div>
                            </div>
                          ) : (
                            <span className="text-slate-400">Free / Demo</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-emerald-700">
                          {s.commissionAmountInr > 0 ? `₹${s.commissionAmountInr}` : "—"}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              s.commissionStatus === "PAID"
                                ? "bg-emerald-50 text-emerald-700"
                                : s.commissionStatus === "PENDING"
                                  ? "bg-amber-50 text-amber-700"
                                  : s.commissionStatus === "CANCELLED"
                                    ? "bg-rose-50 text-rose-700"
                                    : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {s.commissionStatus}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: PAY COMMISSION & RECORD UTR */}
      {payoutAgent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-xs p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-slate-900">
                Record Commission Payout — {payoutAgent.fullName}
              </h3>
              <button
                onClick={() => setPayoutAgent(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 mb-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-emerald-800">
                  Pending Conversions: {payoutAgent.pendingConversionsCount} student(s)
                </span>
                <span className="text-xl font-black text-emerald-900">
                  ₹{payoutAgent.pendingInr.toLocaleString("en-IN")}
                </span>
              </div>
            </div>

            {/* Partner Bank Details for Transfer */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 mb-4 text-xs space-y-1">
              <div className="font-bold text-slate-800 flex items-center gap-1.5 mb-1">
                <CreditCard className="w-3.5 h-3.5 text-indigo-600" />
                <span>Partner Bank / UPI Transfer Details</span>
              </div>
              {payoutAgent.hasBankDetails ? (
                <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-700">
                  <div>
                    <strong>Holder:</strong> {payoutAgent.bankDetails.bankAccountHolder || "—"}
                  </div>
                  <div>
                    <strong>Bank:</strong> {payoutAgent.bankDetails.bankName || "—"}
                  </div>
                  <div className="font-mono">
                    <strong>Acc No:</strong> {payoutAgent.bankDetails.bankAccountNumber || "—"}
                  </div>
                  <div className="font-mono">
                    <strong>IFSC:</strong> {payoutAgent.bankDetails.bankIfscCode || "—"}
                  </div>
                  {payoutAgent.bankDetails.upiId && (
                    <div className="col-span-2 font-mono text-indigo-700">
                      <strong>UPI ID:</strong> {payoutAgent.bankDetails.upiId}
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-amber-700 font-semibold">
                  Partner has not entered bank details yet. You can still pay via Cash/UPI or add bank details in Edit.
                </p>
              )}
            </div>

            <form onSubmit={handleRecordPayoutSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Payment Mode *</label>
                <select
                  value={payoutMethod}
                  onChange={(e) =>
                    setPayoutMethod(
                      e.target.value as "BANK_TRANSFER" | "UPI" | "CASH" | "OTHER"
                    )
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                >
                  <option value="BANK_TRANSFER">Bank Transfer (NEFT / IMPS / RTGS)</option>
                  <option value="UPI">UPI Transfer</option>
                  <option value="CASH">Cash</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  UTR / Bank / UPI Reference Number *
                </label>
                <input
                  type="text"
                  required
                  value={payoutUtr}
                  onChange={(e) => setPayoutUtr(e.target.value)}
                  placeholder="e.g. UTR33491827361"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Notes / Remarks (Optional)
                </label>
                <input
                  type="text"
                  value={payoutNotes}
                  onChange={(e) => setPayoutNotes(e.target.value)}
                  placeholder="e.g. December Week 1 settlement"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  {modalError}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayoutAgent(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {submitting
                    ? "Recording..."
                    : `Mark ₹${payoutAgent.pendingInr} Paid & Save History`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
