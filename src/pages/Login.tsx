import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router";
import { Loader2, Lock, Mail } from "lucide-react";
import { useAuth } from "../auth/AuthContext";
import { errorMessage } from "../services/api";
import { inputCls } from "../components/common/ui";

export default function Login() {
  const { user, login } = useAuth(); const nav = useNavigate(); const loc = useLocation();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [loading, setLoading] = useState(false); const [error, setError] = useState("");
  if (user) return <Navigate to="/" replace />;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Ingresa un correo válido.");
    if (!password) return setError("Ingresa tu contraseña.");
    setLoading(true);
    try { await login(email, password); nav((loc.state as any)?.from || "/", { replace: true }); }
    catch (err) { setError(errorMessage(err)); } finally { setLoading(false); }
  };
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1E3A8A] via-[#1e40af] to-[#2563eb] flex items-center justify-center p-4">
      <form onSubmit={submit} className="w-full max-w-md bg-white rounded-2xl shadow-2xl p-8 space-y-5" noValidate>
        <div className="text-center"><div className="inline-flex w-14 h-14 bg-[#1E3A8A] rounded-xl items-center justify-center text-white font-bold text-xl mb-3">SP</div><h1 className="text-2xl font-semibold text-[#1e293b]">Smart Purchase</h1><p className="text-sm text-[#64748b]">Inicia sesión para continuar</p></div>
        <label className="block"><span className="text-xs font-medium text-[#475569]">Correo</span><div className="relative mt-1"><Mail className="h-4 w-4 absolute left-3 top-2.5 text-[#94a3b8]" /><input type="email" autoComplete="username" className={`${inputCls} pl-9`} value={email} onChange={(e) => setEmail(e.target.value)} autoFocus /></div></label>
        <label className="block"><span className="text-xs font-medium text-[#475569]">Contraseña</span><div className="relative mt-1"><Lock className="h-4 w-4 absolute left-3 top-2.5 text-[#94a3b8]" /><input type="password" autoComplete="current-password" className={`${inputCls} pl-9`} value={password} onChange={(e) => setPassword(e.target.value)} /></div></label>
        {error && <p role="alert" className="text-sm text-[#dc2626] bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>}
        <button disabled={loading} className="w-full inline-flex items-center justify-center gap-2 bg-[#1E3A8A] text-white rounded-lg py-2.5 font-medium hover:bg-[#1e40af] disabled:opacity-60">{loading && <Loader2 className="h-4 w-4 animate-spin" />}Ingresar</button>
        <p className="text-xs text-center text-[#94a3b8]">¿Sin cuenta? Pide a un administrador que la cree en Ajustes.</p>
      </form>
    </div>
  );
}
