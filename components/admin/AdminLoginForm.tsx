"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, LockKeyhole, ShieldCheck, Sparkles } from "lucide-react";

export default function AdminLoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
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
    <main className="min-h-dvh bg-ambient-canvas flex items-center justify-center p-4">
      <div className="w-full max-w-sm surface-card rounded-[28px] overflow-hidden animate-fade-up">
        <div className="bg-emerald-mesh px-6 py-8 text-center text-white relative overflow-hidden border-b-[3px] border-[#d3a459]">
          <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-[#f0cf95]/20 blur-2xl pointer-events-none" />
          <div className="relative">
            <div className="mx-auto mb-3.5 h-14 w-14 rounded-2xl bg-white/12 border border-white/20 backdrop-blur-sm flex items-center justify-center shadow-inner">
              <ShieldCheck className="h-7 w-7 text-[#f3cf92]" />
            </div>
            <p className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.22em] text-[#e6d5b2]">
              <Sparkles className="h-3 w-3" />
              Akses Terbatas
            </p>
            <h1 className="font-serif text-[26px] font-bold mt-1 tracking-tight">
              Panel Pengelola
            </h1>
            <p className="text-xs text-[#d6e5de] mt-1">
              Masuk dengan akun administrator restoran
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error ? (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700 font-medium animate-scale-in">
              {error}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#17211d]">
              Username
            </label>
            <input
              type="text"
              required
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Masukkan username"
              className="input-modern w-full h-11.5 px-3.5 rounded-xl text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-[#17211d]">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Masukkan password"
                className="input-modern w-full h-11.5 pl-3.5 pr-11 rounded-xl text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 rounded-lg text-[#6a7872] hover:text-[#0e4a38] hover:bg-[#eef3f0] flex items-center justify-center transition"
                aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-emerald w-full h-12 rounded-xl text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-60 mt-1"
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
