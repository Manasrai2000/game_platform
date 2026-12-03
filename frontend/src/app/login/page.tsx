"use client";

import React, { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { getDeviceLabel, getOrCreateDevicePublicKey } from "@/lib/device-binding";
import { ShieldAlert, Lock, Mail, ArrowRight, Laptop, Gamepad2, Eye, EyeOff } from "lucide-react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isDeviceLocked, setIsDeviceLocked] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(null);
    setIsDeviceLocked(false);

    try {
      const deviceLabel = getDeviceLabel();
      const clientPublicKeySpki = await getOrCreateDevicePublicKey();

      const res = await api.login({
        email,
        password,
        deviceLabel,
        clientPublicKeySpki,
      });

      if (!res.success) {
        if (res.error?.code === "DEVICE_LOCKED") {
          setIsDeviceLocked(true);
          setErrorMessage(res.error.message);
        } else {
          setErrorMessage(res.error?.message || "Login failed. Please check your credentials.");
        }
        setLoading(false);
        return;
      }

      if (res.data?.user.role === "ADMIN") {
        window.location.href = "/admin";
      } else if (res.data?.user.role === "SALES") {
        window.location.href = "/sales";
      } else {
        window.location.href = "/dashboard";
      }
    } catch {
      setErrorMessage("An unexpected error occurred. Please check if backend is running.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-3xl p-8 shadow-xl shadow-slate-200/50">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-flex p-3 rounded-2xl bg-indigo-50 border border-indigo-100 text-indigo-600 mb-4 shadow-sm">
            <Gamepad2 className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Sign In to Education Game
          </h1>
          <p className="text-slate-500 text-sm mt-1">
            Access your courses from your authorized machine
          </p>
        </div>

        {/* Device Locked Error Banner */}
        {isDeviceLocked && (
          <div className="mb-6 p-4 bg-rose-50 border-2 border-rose-300 rounded-2xl text-left">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-6 h-6 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="text-rose-900 font-semibold text-sm leading-snug">
                  {errorMessage}
                </p>
                <p className="text-rose-700 text-xs mt-2 leading-relaxed">
                  This student account is securely locked to another laptop or browser. Please contact
                  your platform administrator to request a device reset.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* General Error Banner */}
        {!isDeviceLocked && errorMessage && (
          <div className="mb-6 p-4 bg-amber-50 border border-amber-300 rounded-2xl text-amber-800 text-xs flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 text-amber-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2">Email Address</label>
            <div className="relative">
              <Mail className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@example.com"
                className="w-full pl-11 pr-4 py-3 bg-white border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:border-indigo-600 focus:ring-4 focus:ring-indigo-100 transition-all"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-semibold text-slate-700">Password</label>
              <span className="text-[11px] text-slate-400">Contact Admin to reset</span>
            </div>
            <div className="relative">
              <Lock className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-11 pr-11 py-3 bg-white border border-slate-300 rounded-xl text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:border-indigo-600 focus:ring-4 focus:ring-indigo-100 transition-all"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer p-1 rounded-lg focus:outline-none transition-colors"
                tabIndex={-1}
                title={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center gap-2.5 text-slate-600 text-xs">
            <Laptop className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>Single-device lock active. Current device binding verified.</span>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3.5 px-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl text-sm transition-all shadow-lg shadow-indigo-600/25 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {loading ? (
              <span>Verifying Device &amp; Signing In...</span>
            ) : (
              <>
                <span>Sign In</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        {/* Footer */}
        <div className="mt-8 pt-6 border-t border-slate-100 text-center space-y-2.5">
          <p className="text-slate-500 text-xs">
            New Student?{" "}
            <Link
              href="/register"
              className="text-indigo-600 hover:text-indigo-700 font-semibold transition-colors"
            >
              Register your account
            </Link>
          </p>
          <p className="text-slate-500 text-xs">
            Need device unlock or login help?{" "}
            <Link
              href="/helpdesk"
              className="text-indigo-600 hover:text-indigo-700 font-semibold transition-colors"
            >
              Contact Admin Helpdesk
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
