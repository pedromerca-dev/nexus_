import React, { createContext, FormEvent, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { BookOpen, CheckCircle2, GraduationCap, LoaderCircle, LockKeyhole, LogOut, Mail, ShieldCheck, X } from 'lucide-react';

export type AuthUser = {
  id: string;
  email: string;
  profile_completed?: boolean;
  nombres?: string | null;
  apellidos?: string | null;
  telefono?: string | null;
  region?: string | null;
  provincia?: string | null;
  distrito?: string | null;
  institucion_educativa?: string | null;
  codigo_modular?: string | null;
  nivel_educativo?: string[] | null;
  areas_curriculares?: string[] | null;
};

type AuthMode = 'login' | 'register';

type AuthContextValue = {
  user: AuthUser | null;
  openProfileSettings: () => void;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue>({
  user: null,
  openProfileSettings: () => undefined,
  logout: async () => undefined,
});

export function useAuth() {
  return useContext(AuthContext);
}

declare global { interface Window { google?: any } }

const AUTH_TIMEOUT_MS = 15000;

async function fetchAuth(url: string, options: RequestInit = {}, timeoutMs = AUTH_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers || {});
  if (method !== 'GET' && method !== 'HEAD' && !headers.has('X-Requested-With')) {
    headers.set('X-Requested-With', 'XMLHttpRequest');
  }
  try {
    return await fetch(url, {
      ...options,
      method,
      headers,
      credentials: 'include',
      cache: 'no-store',
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('La solicitud tardó demasiado (más de 15 segundos). Verifica tu conexión e intenta nuevamente.');
    }
    if (err instanceof TypeError) {
      throw new Error('No se pudo conectar con el servidor. Verifica tu conexión a internet e intenta nuevamente.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

async function parseJsonSafe(response: Response): Promise<Record<string, any>> {
  return response.json().catch(() => ({}));
}

function mapUserToProfileForm(u?: AuthUser | null) {
  return {
    nombres: u?.nombres || '',
    apellidos: u?.apellidos || '',
    telefono: u?.telefono || '',
    region: u?.region || '',
    provincia: u?.provincia || '',
    distrito: u?.distrito || '',
    institucionEducativa: u?.institucion_educativa || '',
    codigoModular: u?.codigo_modular || '',
    nivelEducativo: Array.isArray(u?.nivel_educativo) ? u.nivel_educativo : [],
    areasCurricularesTexto: Array.isArray(u?.areas_curriculares) ? u.areas_curriculares.join(', ') : '',
  };
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="h-[18px] w-[18px] shrink-0">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  );
}

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const [checking, setChecking] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [googleServerEnabled, setGoogleServerEnabled] = useState<boolean | null>(null);
  const [googleScriptReady, setGoogleScriptReady] = useState(false);
  const [googleLoadError, setGoogleLoadError] = useState('');
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileSavedMessage, setProfileSavedMessage] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profile, setProfile] = useState(() => mapUserToProfileForm(null));
  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const googleClientId = String(import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  const googleConfigured = Boolean(googleClientId) && googleServerEnabled === true;

  const refreshSession = useCallback(async (): Promise<{ authenticated: boolean; user?: AuthUser }> => {
    const response = await fetchAuth('/api/auth/me', { method: 'GET' });
    if (response.status === 401) {
      setUser(null);
      return { authenticated: false };
    }
    const data = await parseJsonSafe(response);
    if (!response.ok) {
      throw new Error(data.error || `Error del servidor al validar la sesión (${response.status}).`);
    }
    if (data.authenticated && data.user) {
      setUser(data.user);
      setProfile(mapUserToProfileForm(data.user));
      return { authenticated: true, user: data.user };
    }
    setUser(null);
    return { authenticated: false };
  }, []);

  useEffect(() => {
    refreshSession()
      .catch((e) => setError(e instanceof Error ? e.message : 'No se pudo comprobar la sesión.'))
      .finally(() => setChecking(false));
  }, [refreshSession]);

  useEffect(() => {
    let active = true;
    fetchAuth('/api/auth/config', { method: 'GET' })
      .then((res) => parseJsonSafe(res))
      .then((data) => {
        if (active) setGoogleServerEnabled(Boolean(data.googleEnabled));
      })
      .catch(() => {
        if (active) setGoogleServerEnabled(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!googleConfigured || user) return;
    setGoogleLoadError('');

    const initializeGoogle = () => {
      if (!window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        locale: 'es',
        callback: async (response: { credential?: string }) => {
          if (!response?.credential) {
            setError('Google no devolvió una credencial válida.');
            return;
          }
          setGoogleBusy(true);
          setError('');
          setAuthNotice('');
          try {
            const result = await fetchAuth('/api/auth/google', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ credential: response.credential }),
            });
            const data = await parseJsonSafe(result);
            if (!result.ok) {
              throw new Error(data.error || `Error del servidor al iniciar con Google (${result.status}).`);
            }
            const session = await refreshSession();
            if (!session.authenticated) {
              throw new Error('Se validó tu cuenta de Google, pero el navegador no conservó la cookie de sesión. Recarga la página o habilita cookies.');
            }
            setAuthNotice(
              data.isNewUser
                ? 'Cuenta creada con Google correctamente.'
                : data.linkedExisting
                  ? 'Tu cuenta de Google fue vinculada a tu cuenta existente.'
                  : 'Sesión iniciada con Google.'
            );
          } catch (e) {
            setError(e instanceof Error ? e.message : 'No se pudo iniciar sesión con Google.');
          } finally {
            setGoogleBusy(false);
          }
        },
      });
      setGoogleScriptReady(true);
    };

    if (window.google?.accounts?.id) {
      initializeGoogle();
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>('script[data-google-identity]');
    if (existing) {
      existing.addEventListener('load', initializeGoogle);
      existing.addEventListener('error', () => setGoogleLoadError('No se pudo cargar el servicio de Google Sign-In.'));
      return () => {
        existing.removeEventListener('load', initializeGoogle);
      };
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client?hl=es';
    script.async = true;
    script.defer = true;
    script.dataset.googleIdentity = 'true';
    script.onload = initializeGoogle;
    script.onerror = () => setGoogleLoadError('No se pudo cargar el botón de Google. Verifica tu conexión.');
    document.head.appendChild(script);
  }, [googleConfigured, googleClientId, refreshSession, user]);

  useEffect(() => {
    if (!googleConfigured || !googleScriptReady || user) return;
    const target = googleButtonRef.current;
    if (!target || !window.google?.accounts?.id) return;
    target.innerHTML = '';
    window.google.accounts.id.renderButton(target, {
      theme: 'outline',
      size: 'large',
      shape: 'rectangular',
      text: 'continue_with',
      logo_alignment: 'left',
      locale: 'es',
      width: 360,
    });
  }, [googleConfigured, googleScriptReady, mode, user]);

  function handleUnconfiguredGoogleClick() {
    if (!googleClientId || googleServerEnabled === false) {
      setError('El acceso con Google aún requiere configuración en el entorno (GOOGLE_CLIENT_ID y VITE_GOOGLE_CLIENT_ID). Mientras tanto, puedes ingresar con correo y contraseña.');
      return;
    }
    if (googleLoadError) {
      setError(googleLoadError);
      return;
    }
    setError('El botón de Google se está cargando. Intenta en unos segundos.');
  }

  async function submitAuth(event: FormEvent) {
    event.preventDefault();
    if (busy || googleBusy) return;
    setBusy(true); setError(''); setAuthNotice('');
    try {
      const response = await fetchAuth(`/api/auth/${mode === 'register' ? 'register' : 'login'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await parseJsonSafe(response);
      if (!response.ok) throw new Error(data.error || `El servidor respondió con estado ${response.status}.`);
      const session = await refreshSession();
      if (!session.authenticated) {
        throw new Error(
          mode === 'register'
            ? 'Tu cuenta fue creada, pero el navegador no conservó la cookie de sesión. Inicia sesión nuevamente o verifica que las cookies estén habilitadas.'
            : 'Las credenciales fueron validadas, pero el navegador no conservó la cookie de sesión. Recarga la página o verifica que las cookies estén habilitadas.'
        );
      }
      setAuthNotice(mode === 'register' ? 'Tu cuenta fue creada correctamente.' : '');
    } catch (e) { setError(e instanceof Error ? e.message : 'Ocurrió un error inesperado. Intenta nuevamente.'); }
    finally { setBusy(false); }
  }

  async function submitProfile(event: FormEvent) {
    event.preventDefault();
    if (profileSaving) return;
    setProfileSaving(true);
    setProfileError('');
    setProfileSavedMessage('');
    try {
      const areasCurriculares = profile.areasCurricularesTexto
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
      const response = await fetchAuth('/api/auth/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombres: profile.nombres,
          apellidos: profile.apellidos,
          telefono: profile.telefono,
          region: profile.region,
          provincia: profile.provincia,
          distrito: profile.distrito,
          institucionEducativa: profile.institucionEducativa,
          codigoModular: profile.codigoModular,
          nivelEducativo: profile.nivelEducativo,
          areasCurriculares,
        }),
      });
      const data = await parseJsonSafe(response);
      if (response.status === 401) {
        setProfileModalOpen(false);
        setUser(null);
        setError(data.error || 'Tu sesión expiró. Inicia sesión nuevamente.');
        return;
      }
      if (!response.ok) {
        throw new Error(data.error || `Error del servidor al guardar el perfil (${response.status}).`);
      }
      await refreshSession();
      setProfileSavedMessage('Perfil docente guardado correctamente.');
    } catch (e) {
      setProfileError(e instanceof Error ? e.message : 'No se pudo guardar el perfil docente.');
    } finally {
      setProfileSaving(false);
    }
  }

  const logout = useCallback(async () => {
    if (busy) return;
    setBusy(true); setError(''); setAuthNotice('');
    try {
      const response = await fetchAuth('/api/auth/logout', { method: 'POST' });
      const data = await parseJsonSafe(response);
      if (!response.ok && response.status !== 401) {
        throw new Error(data.error || `No se pudo cerrar la sesión (${response.status}).`);
      }
      setProfileModalOpen(false);
      setProfileSavedMessage('');
      setProfileError('');
      setUser(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cerrar la sesión.');
    } finally {
      setBusy(false);
    }
  }, [busy]);

  const openProfileSettings = useCallback(() => {
    setProfile(mapUserToProfileForm(user));
    setProfileError('');
    setProfileSavedMessage('');
    setProfileModalOpen(true);
  }, [user]);

  const toggleLevel = (level: string) =>
    setProfile((p) => ({
      ...p,
      nivelEducativo: p.nivelEducativo.includes(level)
        ? p.nivelEducativo.filter((x) => x !== level)
        : [...p.nivelEducativo, level],
    }));

  const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100';

  useEffect(() => {
    if (!authNotice || !user) return;
    const timer = window.setTimeout(() => setAuthNotice(''), 4500);
    return () => window.clearTimeout(timer);
  }, [authNotice, user]);

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f8fc]">
        <LoaderCircle className="animate-spin text-blue-600" />
      </div>
    );
  }

  if (user) {
    return (
      <AuthContext.Provider value={{ user, openProfileSettings, logout }}>
        {children}
        {authNotice && (
          <div role="status" className="fixed bottom-16 right-4 z-[101] flex max-w-sm items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700 shadow-lg">
            <CheckCircle2 size={14} className="shrink-0" />
            <span>{authNotice}</span>
            <button type="button" onClick={() => setAuthNotice('')} aria-label="Cerrar aviso" className="ml-1 rounded p-0.5 hover:bg-emerald-100">
              <X size={12} />
            </button>
          </div>
        )}
        {error && (
          <div role="alert" className="fixed bottom-16 right-4 z-[101] max-w-sm rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 shadow-lg">
            {error}
          </div>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={logout}
          className="fixed bottom-4 right-4 z-[100] flex items-center gap-2 rounded-full bg-white border border-slate-200 px-4 py-2 text-xs text-slate-600 shadow-lg hover:bg-slate-50 disabled:opacity-60"
        >
          <LogOut size={13} />
          Cerrar sesión · {user.email}
        </button>

        {profileModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="perfil-docente-titulo"
            className="fixed inset-0 z-[120] flex items-center justify-center bg-[#101D49]/40 p-4 backdrop-blur-sm"
          >
            <section className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E5EAF3] bg-white p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-4 border-b border-[#E5EAF3] pb-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#2457E8]">Configuración</p>
                  <h2 id="perfil-docente-titulo" className="mt-1 text-xl font-bold text-[#101D49]">Perfil docente</h2>
                  <p className="mt-1 text-xs text-[#64748B]">Todos los campos son opcionales. Puedes actualizarlos cuando lo necesites.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(false)}
                  aria-label="Cerrar configuración"
                  className="rounded-lg p-2 text-[#64748B] hover:bg-[#F6F8FC]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={submitProfile} className="mt-5 space-y-4">
                <div className="rounded-xl bg-[#F6F8FC] px-3.5 py-2.5 text-xs text-[#475569]">
                  Cuenta conectada: <strong className="text-[#101D49]">{user.email}</strong>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input className={inputClass} placeholder="Nombres (opcional)" value={profile.nombres} onChange={(e) => setProfile({ ...profile, nombres: e.target.value })} />
                  <input className={inputClass} placeholder="Apellidos (opcional)" value={profile.apellidos} onChange={(e) => setProfile({ ...profile, apellidos: e.target.value })} />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input className={inputClass} placeholder="Teléfono (opcional)" value={profile.telefono} onChange={(e) => setProfile({ ...profile, telefono: e.target.value })} />
                  <input className={inputClass} placeholder="Código modular (opcional)" value={profile.codigoModular} onChange={(e) => setProfile({ ...profile, codigoModular: e.target.value })} />
                </div>
                <input className={inputClass} placeholder="Institución educativa (opcional)" value={profile.institucionEducativa} onChange={(e) => setProfile({ ...profile, institucionEducativa: e.target.value })} />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input className={inputClass} placeholder="Región" value={profile.region} onChange={(e) => setProfile({ ...profile, region: e.target.value })} />
                  <input className={inputClass} placeholder="Provincia" value={profile.provincia} onChange={(e) => setProfile({ ...profile, provincia: e.target.value })} />
                  <input className={inputClass} placeholder="Distrito" value={profile.distrito} onChange={(e) => setProfile({ ...profile, distrito: e.target.value })} />
                </div>
                <div>
                  <p className="mb-2 text-xs font-semibold text-slate-700">Niveles educativos (opcional)</p>
                  <div className="grid grid-cols-3 gap-2">
                    {['Inicial', 'Primaria', 'Secundaria'].map((level) => (
                      <button
                        type="button"
                        key={level}
                        onClick={() => toggleLevel(level)}
                        className={`rounded-xl border px-2 py-2.5 text-xs font-semibold transition ${
                          profile.nivelEducativo.includes(level)
                            ? 'border-blue-600 bg-blue-50 text-blue-700'
                            : 'border-slate-200 text-slate-500 hover:bg-slate-50'
                        }`}
                      >
                        {level}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  className={inputClass}
                  placeholder="Áreas curriculares separadas por coma (opcional)"
                  value={profile.areasCurricularesTexto}
                  onChange={(e) => setProfile({ ...profile, areasCurricularesTexto: e.target.value })}
                />

                {profileSavedMessage && (
                  <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
                    <CheckCircle2 size={15} />
                    {profileSavedMessage}
                  </p>
                )}
                {profileError && (
                  <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                    {profileError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setProfileModalOpen(false)}
                    className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Cerrar
                  </button>
                  <button
                    type="submit"
                    disabled={profileSaving}
                    className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-60"
                  >
                    {profileSaving ? <LoaderCircle className="animate-spin" size={16} /> : <GraduationCap size={16} />}
                    {profileSaving ? 'Guardando…' : 'Guardar cambios'}
                  </button>
                </div>
              </form>
            </section>
          </div>
        )}
      </AuthContext.Provider>
    );
  }

  return (
    <main className="min-h-screen bg-[#f6f8fc] flex items-center justify-center px-4 py-8">
      <section className="w-full max-w-[480px] overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-[0_24px_80px_rgba(16,29,73,.12)]">
        <div className="bg-gradient-to-br from-[#101d49] via-[#2457e8] to-[#5935d8] px-8 py-8 text-white">
          <div className="mb-7 flex items-center gap-3">
            <div className="rounded-xl bg-white/15 p-2.5"><BookOpen size={23} /></div>
            <span className="text-xl font-bold tracking-[.18em]">NEXUS</span>
          </div>
          <p className="text-xs font-semibold uppercase tracking-[.2em] text-blue-100">Planificador curricular CNEB</p>
          <h1 className="mt-2 text-2xl font-bold">{mode === 'register' ? 'Crea tu cuenta' : 'Bienvenido de nuevo'}</h1>
          <p className="mt-2 text-sm leading-6 text-blue-100">Accede a tu espacio de planificación y organiza tus documentos curriculares.</p>
        </div>

        <div className="p-8">
          <div className="mb-5">
            {googleConfigured && googleScriptReady ? (
              <div className="relative flex justify-center">
                <div ref={googleButtonRef} className={googleBusy ? 'pointer-events-none opacity-60' : ''} />
                {googleBusy && (
                  <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-white/80 text-xs font-semibold text-blue-700">
                    <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
                    Validando cuenta de Google…
                  </div>
                )}
              </div>
            ) : (
              <button
                type="button"
                disabled={busy || googleBusy}
                onClick={handleUnconfiguredGoogleClick}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60"
              >
                {googleBusy ? <LoaderCircle className="h-[18px] w-[18px] animate-spin text-blue-600" /> : <GoogleIcon />}
                {googleBusy ? 'Validando cuenta de Google…' : 'Continuar con Google'}
              </button>
            )}
            {googleLoadError && (
              <p className="mt-2 text-center text-xs text-amber-700">{googleLoadError}</p>
            )}
          </div>

          <div className="my-5 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />
            o con tu correo
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          <form onSubmit={submitAuth} className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-600">Correo electrónico</span>
              <span className="relative block">
                <Mail className="absolute left-3.5 top-3.5 text-slate-400" size={17} />
                <input required type="email" autoComplete="email" className={`${inputClass} pl-10`} placeholder="docente@correo.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              </span>
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold text-slate-600">Contraseña</span>
              <span className="relative block">
                <LockKeyhole className="absolute left-3.5 top-3.5 text-slate-400" size={17} />
                <input required minLength={mode === 'register' ? 10 : 1} type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} className={`${inputClass} pl-10`} placeholder={mode === 'register' ? 'Mínimo 10 caracteres' : 'Tu contraseña'} value={password} onChange={(e) => setPassword(e.target.value)} />
              </span>
              {mode === 'register' && <span className="mt-1 block text-[11px] text-slate-400">Usa al menos 10 caracteres.</span>}
            </label>
            <button disabled={busy || googleBusy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-600/20 hover:bg-blue-700 disabled:opacity-60">
              {busy ? <LoaderCircle className="animate-spin" size={18} /> : <ShieldCheck size={18} />}
              {busy ? (mode === 'register' ? 'Creando cuenta…' : 'Validando acceso…') : (mode === 'register' ? 'Crear cuenta' : 'Iniciar sesión')}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-slate-500">
            {mode === 'register' ? '¿Ya tienes cuenta?' : '¿Primera vez en NEXUS?'}{' '}
            <button
              type="button"
              onClick={() => { setMode(mode === 'register' ? 'login' : 'register'); setError(''); setAuthNotice(''); }}
              className="font-bold text-blue-600 hover:underline"
            >
              {mode === 'register' ? 'Inicia sesión' : 'Crear cuenta'}
            </button>
          </p>

          {authNotice && (
            <p role="status" className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-5 text-emerald-700">
              <CheckCircle2 size={16} />
              {authNotice}
            </p>
          )}
          {error && (
            <p role="alert" aria-live="assertive" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm leading-5 text-red-700">
              {error}
            </p>
          )}

          <p className="mt-6 text-center text-[11px] leading-5 text-slate-400">Tu espacio de trabajo es privado. El perfil docente es opcional y puedes configurarlo luego desde el menú.</p>
        </div>
      </section>
    </main>
  );
}
