"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LockKeyhole, ShieldCheck } from "lucide-react";

export default function AdminLoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Login gagal.");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login gagal.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-dvh bg-[#faf8f4] flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white border border-[#e6dfd3] rounded-3xl overflow-hidden shadow-md">
        <div className="bg-[#0f4c3a] px-6 py-7 text-center text-white border-b-4 border-[#c48f45]">
          <div className="mx-auto mb-3 h-12 w-12 rounded-2xl bg-white/15 flex items-center justify-center">
            <ShieldCheck className="h-6 w-6 text-[#f3cf92]" />
          </div>
          <h1 className="font-serif text-2xl font-bold">Panel Pengelola</h1>
          <p className="text-xs text-[#d9e6e0] mt-1">
            Akses khusus administrator restoran
          </p>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error ? (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 font-medium">
              {error}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#1a2420]">
              Username
            </label>
            <input
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm focus:outline-none focus:border-[#0f4c3a] focus:bg-white"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#1a2420]">
              Password
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-[#dcd4c6] bg-[#faf8f4] text-sm focus:outline-none focus:border-[#0f4c3a] focus:bg-white"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-12 rounded-xl bg-[#0f4c3a] hover:bg-[#0a3629] text-white text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LockKeyhole className="h-4 w-4" />
            )}
            Masuk Panel Admin
          </button>
        </form>
      </div>
    </main>
  );
}
