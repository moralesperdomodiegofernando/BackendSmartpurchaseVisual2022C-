import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../auth/AuthContext";
import { errorMessage } from "../services/api";

export default function Login() {
  const { user, login } = useAuth(); const nav = useNavigate(); const loc = useLocation();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [loading, setLoading] = useState(false); const [error, setError] = useState(""); const [showPassword, setShowPassword] = useState(false);
  if (user) return <Navigate to="/" replace />;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Ingresa un correo válido.");
    if (!password) return setError("Ingresa tu contraseña.");
    setLoading(true);
    try {
      const session = await login(email, password);
      const firstNames = session.nombreCompleto.trim().split(/\s+/).slice(0, 2).join(" ");
      toast.success(`Bienvenido ${firstNames || "usuario"}`);
      nav((loc.state as any)?.from || "/", { replace: true });
    }
    catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  };
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-gradient-to-br from-[#080d18] via-[#111c2c] to-[#0c3446] px-4 py-8">
      <div aria-hidden="true" className="pointer-events-none absolute -left-24 top-1/4 h-72 w-72 rounded-full bg-blue-500/10 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-cyan-500/10 blur-3xl" />
      <form onSubmit={submit} className="relative w-full max-w-sm space-y-5 rounded-3xl border border-white/15 bg-gradient-to-br from-slate-800/90 to-slate-900/95 px-6 py-7 shadow-[0_24px_80px_rgba(0,0,0,0.5)] backdrop-blur-xl sm:px-8" noValidate>
        <div className="text-center">
          <div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl border border-blue-300/40 bg-gradient-to-br from-sky-400 to-indigo-700 text-xl font-bold text-white shadow-[0_0_24px_rgba(59,130,246,0.55)] ring-4 ring-blue-400/10">SP</div>
          <h1 className="text-xl font-semibold text-white">Smart Purchase</h1>
          <p className="mt-1 text-xs text-slate-400">Inicia sesión para continuar</p>
        </div>
        <div className="space-y-3">
          <label className="block">
            <span className="text-[11px] font-medium text-slate-300">Correo</span>
            <div className="relative mt-1">
              <Mail className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input type="email" autoComplete="username" placeholder="Correo" className="h-9 w-full rounded-lg border border-slate-600/80 bg-slate-950/35 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
            </div>
          </label>
          <label className="block">
            <span className="text-[11px] font-medium text-slate-300">Contraseña</span>
            <div className="relative mt-1">
              <Lock className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <input type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Contraseña" className="h-9 w-full rounded-lg border border-slate-600/80 bg-slate-950/35 pl-9 pr-10 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30" value={password} onChange={(e) => setPassword(e.target.value)} />
              <button type="button" aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"} onClick={() => setShowPassword((visible) => !visible)} className="absolute right-2 top-1 grid h-7 w-7 place-items-center rounded-md text-slate-400 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-blue-400">
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>
        </div>
        {error && <p role="alert" className="rounded-lg border border-red-400/30 bg-red-950/40 px-3 py-2 text-xs text-red-200">{error}</p>}
        <button disabled={loading} className="inline-flex min-h-9 w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-sky-500 via-blue-600 to-violet-600 py-2 text-xs font-semibold text-white shadow-lg shadow-blue-950/40 transition-all hover:brightness-110 disabled:opacity-60">{loading && <Loader2 className="h-4 w-4 animate-spin" />}Ingresar</button>
        <p className="text-center text-[10px] leading-relaxed text-slate-400">¿Sin cuenta? Pide a un administrador que la cree en Ajustes.</p>
      </form>
    </main>
  );
}
