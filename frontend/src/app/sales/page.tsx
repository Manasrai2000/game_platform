"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  api,
  SalesPartnerDashboardData,
  SalesConvertedStudentItem,
} from "@/lib/api";
import {
  Users,
  IndianRupee,
  Copy,
  Check,
  Share2,
  Building2,
  CreditCard,
  History,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Lock,
  Sparkles,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

export default function SalesPartnerPortalPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [data, setData] = useState<SalesPartnerDashboardData | null>(null);
  const shareOrigin = typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  // Copy feedback states
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  // Bank form states
  const [bankHolder, setBankHolder] = useState("");
  const [bankName, setBankName] = useState("");
  const [bankAccountNo, setBankAccountNo] = useState("");
  const [bankIfsc, setBankIfsc] = useState("");
  const [upiId, setUpiId] = useState("");
  const [savingBank, setSavingBank] = useState(false);
  const [bankStatusMsg, setBankStatusMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Optional extended student view (only if Admin enabled canViewStudentDetails)
  const [studentsList, setStudentsList] = useState<SalesConvertedStudentItem[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const res = await api.getSalesMeDashboard();
    if (!res.success || !res.data) {
      if (res.error?.code === "UNAUTHORIZED" || res.error?.code === "FORBIDDEN") {
        setErrorMsg(res.error?.message || "Access restricted. Please contact Administrator.");
      } else {
        setErrorMsg(res.error?.message || "Unable to load Sales Partner portal.");
      }
      setLoading(false);
      return;
    }

    const dash = res.data;
    setData(dash);
    setBankHolder(dash.bankDetails.bankAccountHolder || "");
    setBankName(dash.bankDetails.bankName || "");
    setBankAccountNo(dash.bankDetails.bankAccountNumber || "");
    setBankIfsc(dash.bankDetails.bankIfscCode || "");
    setUpiId(dash.bankDetails.upiId || "");
    setLoading(false);

    if (dash.partner.canViewStudentDetails) {
      setLoadingStudents(true);
      const stuRes = await api.getSalesMeStudents();
      if (stuRes.success && stuRes.data?.students) {
        setStudentsList(stuRes.data.students);
      }
      setLoadingStudents(false);
    }
  }, []);

  useEffect(() => {
    async function init() {
      const meRes = await api.getMe();
      if (!meRes.success || !meRes.data?.user) {
        router.push("/login");
        return;
      }
      if (meRes.data.user.role === "ADMIN") {
        router.push("/admin");
        return;
      }
      if (meRes.data.user.role !== "SALES") {
        router.push("/dashboard");
        return;
      }
      await loadDashboard();
    }
    init();
  }, [router, loadDashboard]);

  async function handleLogout() {
    await api.logout();
    router.push("/login");
  }

  async function handleSaveBankDetails(e: React.FormEvent) {
    e.preventDefault();
    setSavingBank(true);
    setBankStatusMsg(null);

    const res = await api.updateSalesMeBankDetails({
      bankAccountHolder: bankHolder,
      bankName,
      bankAccountNumber: bankAccountNo,
      bankIfscCode: bankIfsc.toUpperCase(),
      upiId,
    });

    if (res.success && res.data) {
      setBankStatusMsg({
        type: "success",
        text: "Bank / UPI payout details saved successfully.",
      });
      await loadDashboard();
    } else {
      setBankStatusMsg({
        type: "error",
        text: res.error?.message || "Failed to save bank details.",
      });
    }
    setSavingBank(false);
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-slate-500">
          <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium">Loading Sales Partner Portal...</p>
        </div>
      </div>
    );
  }

  if (errorMsg || !data) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-rose-200 rounded-3xl p-8 text-center shadow-lg">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">Portal Access Restricted</h1>
          <p className="text-sm text-slate-600 mt-2">{errorMsg || "Unable to access portal."}</p>
          <button
            onClick={handleLogout}
            className="mt-6 px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
          >
            Back to Sign In
          </button>
        </div>
      </div>
    );
  }

  const shareLink = data.referCode ? `${shareOrigin}/register?ref=${data.referCode}` : "";
  const whatsappUrl = shareLink
    ? `https://wa.me/?text=${encodeURIComponent(
        `Join the Interactive Learning Platform using my partner link: ${shareLink}${
          data.referCode ? ` (Code: ${data.referCode})` : ""
        }`
      )}`
    : "";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-[11px] font-bold uppercase tracking-wider">
                <Sparkles className="w-3.5 h-3.5" />
                Sales Partner Portal
              </span>
              {data.partner.territory && (
                <span className="text-xs font-semibold text-slate-500">
                  • {data.partner.territory}
                </span>
              )}
            </div>
            <h1 className="text-xl font-extrabold text-slate-900 mt-1">
              Welcome, {data.partner.fullName}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-600">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>
                {data.partner.canViewStudentDetails
                  ? "Extended Tracking Enabled"
                  : "Privacy Mode (Counts Only)"}
              </span>
            </div>
            <button
              onClick={loadDashboard}
              className="px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>
            <button
              onClick={handleLogout}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Students Converted (Paid)</span>
              <Users className="w-4 h-4 text-indigo-600" />
            </div>
            <div className="text-3xl font-black text-slate-900 mt-2">
              {data.stats.convertedStudentsCount}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              {data.stats.registeredLeadsCount} total signups • Count only
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Fixed Commission Rate</span>
              <IndianRupee className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-3xl font-black text-slate-900 mt-2">
              ₹{data.partner.fixedCommissionInr}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Per paid subscription conversion
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
              <span>Total Commission Earned</span>
              <IndianRupee className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-3xl font-black text-slate-900 mt-2">
              ₹{data.stats.totalCommissionInr.toLocaleString("en-IN")}
            </div>
            <p className="text-[11px] text-amber-700 font-semibold mt-1">
              Pending Payout: ₹{data.stats.pendingCommissionInr.toLocaleString("en-IN")}
            </p>
          </div>

          <div className="bg-gradient-to-br from-emerald-600 to-teal-700 text-white rounded-2xl p-5 shadow-sm">
            <div className="flex items-center justify-between text-xs font-semibold text-emerald-100">
              <span>Total Commission Paid</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-200" />
            </div>
            <div className="text-3xl font-black mt-2">
              ₹{data.stats.paidCommissionInr.toLocaleString("en-IN")}
            </div>
            <p className="text-[11px] text-emerald-100 mt-1">
              Across {data.payoutHistory.length} payout settlement(s)
            </p>
          </div>
        </section>

        {/* Refer Code & Shareable Link + Bank Details */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Shareable Link */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <Share2 className="w-4 h-4 text-indigo-600" />
                <span>Your Referral Code & Shareable Link</span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Share this link or code with students. Commission is earned automatically when a referred student completes subscription payment.
              </p>

              {data.referCode ? (
                <div className="mt-5 space-y-3">
                  <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-between">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-500">
                        Referral Code
                      </div>
                      <div className="text-lg font-black font-mono tracking-wider text-indigo-900">
                        {data.referCode}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(data.referCode || "");
                        setCopiedCode(true);
                        setTimeout(() => setCopiedCode(false), 2000);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-indigo-200 text-indigo-700 text-xs font-bold flex items-center gap-1.5 hover:bg-indigo-100 cursor-pointer"
                    >
                      {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedCode ? "Copied" : "Copy"}</span>
                    </button>
                  </div>

                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Shareable Registration Link
                    </div>
                    <div className="text-xs font-mono text-slate-700 break-all bg-white p-2.5 rounded-lg border border-slate-200">
                      {shareLink}
                    </div>
                    <div className="flex flex-wrap gap-2 mt-3">
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(shareLink);
                          setCopiedLink(true);
                          setTimeout(() => setCopiedLink(false), 2000);
                        }}
                        className="flex-1 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedLink ? "Link Copied!" : "Copy Share Link"}</span>
                      </button>
                      {whatsappUrl && (
                        <a
                          href={whatsappUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-4 p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  No active referral code assigned yet. Contact Administrator.
                </div>
              )}
            </div>

            {!data.partner.canViewStudentDetails && (
              <div className="mt-5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-500 flex items-start gap-2">
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>
                  Student personal details are protected and hidden. Only conversion counts and commission totals are displayed.
                </span>
              </div>
            )}
          </div>

          {/* Right: Bank & UPI Form */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-indigo-600" />
                  <span>Bank Account & UPI Details (For Direct Payout)</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Admin uses these details to transfer your earned commission directly.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  data.bankDetails.hasBankDetails
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-amber-50 text-amber-700 border border-amber-200"
                }`}
              >
                {data.bankDetails.hasBankDetails ? "Saved" : "Not Added"}
              </span>
            </div>

            <form onSubmit={handleSaveBankDetails} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Account Holder Name
                  </label>
                  <input
                    type="text"
                    value={bankHolder}
                    onChange={(e) => setBankHolder(e.target.value)}
                    placeholder="As per bank passbook"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Bank Name
                  </label>
                  <input
                    type="text"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. State Bank of India"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Bank Account Number
                  </label>
                  <input
                    type="text"
                    value={bankAccountNo}
                    onChange={(e) => setBankAccountNo(e.target.value)}
                    placeholder="Enter bank account number"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    IFSC Code
                  </label>
                  <input
                    type="text"
                    value={bankIfsc}
                    onChange={(e) => setBankIfsc(e.target.value.toUpperCase())}
                    placeholder="e.g. SBIN0001234"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-mono uppercase text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  UPI ID (Optional — for instant UPI transfer)
                </label>
                <div className="relative">
                  <CreditCard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="e.g. name@okicici"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-600"
                  />
                </div>
              </div>

              {bankStatusMsg && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                    bankStatusMsg.type === "success"
                      ? "bg-emerald-50 border border-emerald-200 text-emerald-700"
                      : "bg-rose-50 border border-rose-200 text-rose-700"
                  }`}
                >
                  {bankStatusMsg.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{bankStatusMsg.text}</span>
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] text-slate-400">
                  {data.bankDetails.bankUpdatedAt
                    ? `Last updated: ${new Date(data.bankDetails.bankUpdatedAt).toLocaleString()}`
                    : "Save your bank/UPI details to receive payouts"}
                </span>
                <button
                  type="submit"
                  disabled={savingBank}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingBank ? "Saving..." : "Save Bank Details"}
                </button>
              </div>
            </form>
          </div>
        </section>

        {/* Commission Payment History */}
        <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <History className="w-4 h-4 text-indigo-600" />
                <span>Commission Payment History</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Permanent record of every commission payout transferred to your account by Admin.
              </p>
            </div>
          </div>

          {data.payoutHistory.length === 0 ? (
            <div className="text-center py-10 text-slate-400 text-xs border border-dashed border-slate-200 rounded-xl">
              No payouts recorded yet. Once Admin transfers your pending commission, full transaction details will appear here.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px] tracking-wider">
                    <th className="py-3 pr-4">Date</th>
                    <th className="py-3 px-4">Amount Paid</th>
                    <th className="py-3 px-4">Conversions Settled</th>
                    <th className="py-3 px-4">Payment Mode</th>
                    <th className="py-3 px-4">UTR / Ref No.</th>
                    <th className="py-3 px-4">Account Used</th>
                    <th className="py-3 pl-4">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.payoutHistory.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-medium text-slate-700">
                        {new Date(p.paidAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 font-extrabold text-emerald-700">
                        ₹{p.amountInr.toLocaleString("en-IN")}
                      </td>
                      <td className="py-3 px-4 font-semibold text-slate-700">
                        {p.convertedStudentsCount} student(s)
                      </td>
                      <td className="py-3 px-4">
                        <span className="px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 font-bold text-[10px]">
                          {p.paymentMethod}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono font-semibold text-slate-800">
                        {p.transactionReference}
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        {p.bankSnapshot?.upiId
                          ? `UPI: ${p.bankSnapshot.upiId}`
                          : p.bankSnapshot?.maskedAccountNumber
                            ? `${p.bankSnapshot.bankName || "Bank"} (${p.bankSnapshot.maskedAccountNumber})`
                            : "Recorded by Admin"}
                      </td>
                      <td className="py-3 pl-4 text-slate-500">{p.notes || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Extended Student Drill-Down (Only if Admin enabled canViewStudentDetails for major partner) */}
        {data.partner.canViewStudentDetails && (
          <section className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Extended Student Tracking (Admin Authorized)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Showing converted & registered students linked to your referral code.
                </p>
              </div>
              {loadingStudents && (
                <span className="text-xs text-slate-400">Loading students...</span>
              )}
            </div>

            {studentsList.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
                No referred students yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px] tracking-wider">
                      <th className="py-3 pr-4">Student</th>
                      <th className="py-3 px-4">Class / School</th>
                      <th className="py-3 px-4">Plan & Amount</th>
                      <th className="py-3 px-4">Commission</th>
                      <th className="py-3 pl-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {studentsList.map((s) => (
                      <tr key={s.studentUserId} className="hover:bg-slate-50">
                        <td className="py-3 pr-4">
                          <div className="font-bold text-slate-900">{s.fullName}</div>
                          <div className="text-[11px] text-slate-500">
                            {s.email} • {s.mobileNumber}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-slate-700">
                          <div>{s.classGrade}</div>
                          <div className="text-[11px] text-slate-500">
                            {s.schoolName} ({s.city})
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {s.amountPaidInr ? (
                            <div>
                              <span className="font-bold text-slate-900">₹{s.amountPaidInr}</span>
                              <div className="text-[11px] text-slate-500">{s.planTitle}</div>
                            </div>
                          ) : (
                            <span className="text-slate-400">Free / Demo</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-bold text-emerald-700">
                          {s.commissionAmountInr > 0 ? `₹${s.commissionAmountInr}` : "—"}
                        </td>
                        <td className="py-3 pl-4">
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
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
