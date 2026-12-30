'use client';
import { useState } from 'react';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { clientAuth } from '@/lib/firebase-client';
import { Logo } from '@/components/Logo';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setError('');
    try {
      const a = clientAuth();
      const cred = await signInWithEmailAndPassword(a, email.trim(), password);
      const idToken = await cred.user.getIdToken(true);
      const r = await fetch('/api/admin/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken }) });
      await signOut(a); // a sessão passa a ser só o cookie httpOnly
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error === 'sem_permissao' ? 'Esta conta não tem permissão de administrador.' : j.error === 'muitas_tentativas' ? 'Muitas tentativas. Aguarde 15 minutos.' : 'Falha no login.'); }
      window.location.href = '/admin';
    } catch (err) {
      const code = (err as { code?: string }).code || '';
      setError(/invalid-credential|wrong-password|user-not-found|invalid-email/.test(code) ? 'E-mail ou senha incorretos.' : code === 'auth/too-many-requests' ? 'Muitas tentativas. Tente mais tarde.' : (err as Error).message || 'Falha no login.');
      setBusy(false);
    }
  };
  return (
    <div className="grid min-h-screen place-items-center bg-night px-4">
      <form onSubmit={submit} className="card-glass w-full max-w-sm rounded-3xl p-7">
        <div className="mb-6 text-center"><Logo /><p className="mt-2 text-sm text-white/60">Painel administrativo</p></div>
        <label className="grid gap-1 text-sm">E-mail<input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 outline-none focus:border-sun" /></label>
        <label className="mt-4 grid gap-1 text-sm">Senha<input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 outline-none focus:border-sun" /></label>
        {error && <p role="alert" className="mt-4 text-sm text-red-300">{error}</p>}
        <button disabled={busy} className="mt-6 w-full rounded-xl bg-sun py-3 font-extrabold text-ink disabled:opacity-60">{busy ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </div>
  );
}
