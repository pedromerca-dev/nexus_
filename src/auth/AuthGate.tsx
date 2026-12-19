import React, { FormEvent, useEffect, useState } from 'react';
import { BookOpen, GraduationCap, LoaderCircle, LockKeyhole, Mail, ShieldCheck } from 'lucide-react';

type AuthUser = { id: string; email: string; profile_completed?: boolean; nombres?: string; apellidos?: string };
type AuthMode = 'login' | 'register';

declare global { interface Window { google?: any } }

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const [checking, setChecking] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profileCompleted, setProfileCompleted] = useState(false);
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleReady, setGoogleReady] = useState(false);
  const [profile, setProfile] = useState({ nombres: '', apellidos: '', telefono: '', region: '', provincia: '', distrito: '', institucionEducativa: '', codigoModular: '', nivelEducativo: ['Primaria'] as string[] });

  async function refreshSession() {
    const response = await fetch('/api/auth/me', { credentials: 'include' });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `No se pudo validar la sesión (${response.status}).`);
    setUser(data.authenticated ? data.user : null);
    setProfileCompleted(Boolean(data.user?.profile_completed));
  }
  useEffect(() => { refreshSession().catch(() => setError('No se pudo comprobar la sesión.')).finally(() => setChecking(false)); }, []);

  useEffect(() => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    if (!clientId) return;
    const existing = document.querySelector('script[data-google-identity]');
    if (existing) { if (window.google?.accounts?.id) initializeGoogle(clientId); return; }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client'; script.async = true; script.defer = true; script.dataset.googleIdentity = 'true';
    script.onload = () => initializeGoogle(clientId);
    document.head.appendChild(script);
    function initializeGoogle(id: string) {
      if (!window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({ client_id: id, callback: async (response: { credential: string }) => {
        setBusy(true); setError('');
        try {
          const result = await fetch('/api/auth/google', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ credential: response.credential }) });
          const data = await result.json(); if (!result.ok) throw new Error(data.error || 'No se pudo iniciar con Google.');
          await refreshSession(); setProfileCompleted(Boolean(data.profileCompleted));
        } catch (e) { setError(e instanceof Error ? e.message : 'Error de autenticación.'); }
        finally { setBusy(false); }
      }});
      setGoogleReady(true);
    }
  }, []);

  async function submitAuth(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const response = await fetch(`/api/auth/${mode === 'register' ? 'register' : 'login'}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify({ email, password }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `El servidor respondió con estado ${response.status}.`);
      await refreshSession();
      setProfileCompleted(Boolean(data.profileCompleted));
      if (mode === 'register') setSuccessMessage('Tu cuenta fue creada correctamente. Ahora completa tu perfil docente para ingresar a NEXUS.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Ocurrió un error inesperado. Intenta nuevamente.'); }
    finally { setBusy(false); }
  }

  async function submitProfile(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const response = await fetch('/api/auth/profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include', body: JSON.stringify(profile) });
      const data = await response.json(); if (!response.ok) throw new Error(data.error || 'No se pudo guardar el perfil.');
      setProfileCompleted(true); await refreshSession();
    } catch (e) { setError(e instanceof Error ? e.message : 'Ocurrió un error.'); }
    finally { setBusy(false); }
  }

  async function logout() { await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }); setUser(null); setProfileCompleted(false); }
  const toggleLevel = (level: string) => setProfile(p => ({ ...p, nivelEducativo: p.nivelEducativo.includes(level) ? p.nivelEducativo.filter(x => x !== level) : [...p.nivelEducativo, level] }));

  if (checking) return <div className="min-h-screen flex items-center justify-center bg-[#f6f8fc]"><LoaderCircle className="animate-spin text-blue-600" /></div>;
  if (user && profileCompleted) return <>{children}<button onClick={logout} className="fixed bottom-4 right-4 z-[100] rounded-full bg-white border border-slate-200 px-4 py-2 text-xs text-slate-600 shadow-lg hover:bg-slate-50">Cerrar sesión · {user.email}</button></>;

  const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100';
  return <main className="min-h-screen bg-[#f6f8fc] flex items-center justify-center px-4 py-8">
    {successMessage && <div className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/50 px-4" role="dialog" aria-modal="true" aria-labelledby="auth-success-title">
      <div className="w-full max-w-md rounded-2xl bg-white p-7 text-center shadow-2xl">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><ShieldCheck size={28}/></div>
        <h2 id="auth-success-title" className="text-xl font-bold text-slate-900">¡Registro exitoso!</h2>
        <p className="mt-2 text-sm leading-6 text-slate-600">{successMessage}</p>
        <button onClick={() => setSuccessMessage('')} className="mt-6 w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white hover:bg-blue-700">Continuar</button>
      </div>
    </div>}
    <section className="w-full max-w-[480px] overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-[0_24px_80px_rgba(16,29,73,.12)]">
      <div className="bg-gradient-to-br from-[#101d49] via-[#2457e8] to-[#5935d8] px-8 py-8 text-white">
        <div className="mb-7 flex items-center gap-3"><div className="rounded-xl bg-white/15 p-2.5"><BookOpen size={23}/></div><span className="text-xl font-bold tracking-[.18em]">NEXUS</span></div>
        <p className="text-xs font-semibold uppercase tracking-[.2em] text-blue-100">Planificador curricular CNEB</p>
        <h1 className="mt-2 text-2xl font-bold">{user ? 'Completa tu perfil docente' : mode === 'register' ? 'Crea tu cuenta' : 'Bienvenido de nuevo'}</h1>
        <p className="mt-2 text-sm leading-6 text-blue-100">{user ? 'Necesitamos algunos datos para configurar tu espacio de trabajo.' : 'Accede a tu espacio de planificación y organiza tus documentos curriculares.'}</p>
      </div>
      <div className="p-8">
        {user ? <form onSubmit={submitProfile} className="space-y-4">
          <div className="grid grid-cols-2 gap-3"><input required className={inputClass} placeholder="Nombres" value={profile.nombres} onChange={e=>setProfile({...profile,nombres:e.target.value})}/><input required className={inputClass} placeholder="Apellidos" value={profile.apellidos} onChange={e=>setProfile({...profile,apellidos:e.target.value})}/></div>
          <input className={inputClass} placeholder="Teléfono (opcional)" value={profile.telefono} onChange={e=>setProfile({...profile,telefono:e.target.value})}/>
          <input className={inputClass} placeholder="Institución educativa" value={profile.institucionEducativa} onChange={e=>setProfile({...profile,institucionEducativa:e.target.value})}/>
          <div className="grid grid-cols-3 gap-2"><input className={inputClass} placeholder="Región" value={profile.region} onChange={e=>setProfile({...profile,region:e.target.value})}/><input className={inputClass} placeholder="Provincia" value={profile.provincia} onChange={e=>setProfile({...profile,provincia:e.target.value})}/><input className={inputClass} placeholder="Distrito" value={profile.distrito} onChange={e=>setProfile({...profile,distrito:e.target.value})}/></div>
          <div><p className="mb-2 text-sm font-semibold text-slate-700">¿En qué niveles enseñas?</p><div className="grid grid-cols-3 gap-2">{['Inicial','Primaria','Secundaria'].map(level=><button type="button" key={level} onClick={()=>toggleLevel(level)} className={`rounded-xl border px-2 py-3 text-xs font-semibold ${profile.nivelEducativo.includes(level)?'border-blue-600 bg-blue-50 text-blue-700':'border-slate-200 text-slate-500'}`}>{level}</button>)}</div></div>
          <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-60">{busy?<LoaderCircle className="animate-spin" size={18}/>:<GraduationCap size={18}/>} Guardar perfil y continuar</button>
        </form> : <>
          <form onSubmit={submitAuth} className="space-y-4">
            <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-600">Correo electrónico</span><span className="relative block"><Mail className="absolute left-3.5 top-3.5 text-slate-400" size={17}/><input required type="email" autoComplete="email" className={`${inputClass} pl-10`} placeholder="docente@correo.com" value={email} onChange={e=>setEmail(e.target.value)}/></span></label>
            <label className="block"><span className="mb-1.5 block text-xs font-semibold text-slate-600">Contraseña</span><span className="relative block"><LockKeyhole className="absolute left-3.5 top-3.5 text-slate-400" size={17}/><input required minLength={mode==='register'?10:1} type="password" autoComplete={mode==='register'?'new-password':'current-password'} className={`${inputClass} pl-10`} placeholder={mode==='register'?'Mínimo 10 caracteres':'Tu contraseña'} value={password} onChange={e=>setPassword(e.target.value)}/></span>{mode==='register'&&<span className="mt-1 block text-[11px] text-slate-400">Usa al menos 10 caracteres.</span>}</label>
            <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-60">{busy?<LoaderCircle className="animate-spin" size={18}/>:<ShieldCheck size={18}/>} {busy ? (mode==='register'?'Creando cuenta…':'Validando acceso…') : (mode==='register'?'Crear cuenta':'Iniciar sesión')}</button>
          </form>
          {googleReady && <><div className="my-5 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400"><span className="h-px flex-1 bg-slate-200"/>o continúa con<span className="h-px flex-1 bg-slate-200"/></div><div id="google-signin-button" className="flex justify-center"><GoogleButtonFallback /></div></>}
          <p className="mt-5 text-center text-sm text-slate-500">{mode==='register'?'¿Ya tienes cuenta?':'¿Primera vez en NEXUS?'} <button onClick={()=>{setMode(mode==='register'?'login':'register');setError('');setSuccessMessage('');}} className="font-bold text-blue-600 hover:underline">{mode==='register'?'Inicia sesión':'Crear cuenta'}</button></p>
          {!googleReady && import.meta.env.VITE_GOOGLE_CLIENT_ID && <p className="mt-3 text-center text-xs text-slate-400">Preparando acceso con Google…</p>}
        </>}
        {error && <p role="alert" aria-live="assertive" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-5 text-red-700">{error}</p>}
        <p className="mt-6 text-center text-[11px] leading-5 text-slate-400">Tu espacio de trabajo es privado. Tus documentos curriculares se asociarán a tu cuenta.</p>
      </div>
    </section>
  </main>;
}

function GoogleButtonFallback() {
  useEffect(() => {
    const timer = window.setInterval(() => {
      const target = document.getElementById('google-signin-button');
      if (target && window.google?.accounts?.id) {
        target.innerHTML = '';
        window.google.accounts.id.renderButton(target, { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', width: 320 });
        window.clearInterval(timer);
      }
    }, 250);
    return () => window.clearInterval(timer);
  }, []);
  return <span className="text-xs text-slate-400">Google</span>;
}
