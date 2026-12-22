import React, { createContext, FormEvent, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, CheckCircle2, GraduationCap, Link2, LoaderCircle, LockKeyhole, Mail, ShieldCheck, UserCircle, X } from 'lucide-react';
import { GeoCombobox } from './GeoCombobox';
import {
  DEFAULT_COUNTRY_CODE,
  PAISES_LISTA,
  getDistritosPeru,
  getPeruUbigeoHierarchy,
  getProvinciasPeru,
  getRegionesPeru,
  resolvePeruUbigeoByNames,
} from '../lib/geo/peru-ubigeo';

export type AuthUser = {
  id: string;
  email: string;
  email_verified_at?: string | null;
  profile_completed?: boolean;
  has_google?: boolean;
  has_password?: boolean;
  nombres?: string | null;
  apellidos?: string | null;
  telefono?: string | null;
  pais?: string | null;
  pais_codigo?: string | null;
  region?: string | null;
  provincia?: string | null;
  distrito?: string | null;
  ubigeo_region?: string | null;
  ubigeo_provincia?: string | null;
  ubigeo_distrito?: string | null;
  institucion_educativa?: string | null;
  codigo_modular?: string | null;
  nivel_educativo?: string[] | null;
  areas_curriculares?: string[] | null;
};

type AuthMode = 'login' | 'register' | 'forgot' | 'reset';
type ProfileTab = 'datos' | 'acceso';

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
export const VISTA_PRINCIPAL_SESSION_KEY = 'nexus_vista_principal_v1';

function setVistaInicialPostLogin() {
  try {
    window.sessionStorage.setItem(VISTA_PRINCIPAL_SESSION_KEY, 'planificador');
  } catch {
    // Ignorar si sessionStorage no está disponible en el entorno del navegador.
  }
}

function clearVistaPrincipalSesion() {
  try {
    window.sessionStorage.removeItem(VISTA_PRINCIPAL_SESSION_KEY);
  } catch {
    // Ignorar si sessionStorage no está disponible en el entorno del navegador.
  }
}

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
  const rawPaisCodigo = (u?.pais_codigo || '').trim().toUpperCase();
  const paisCodigo = rawPaisCodigo || DEFAULT_COUNTRY_CODE;

  let ubigeoRegion = '';
  let ubigeoProvincia = '';
  let ubigeoDistrito = '';

  if (paisCodigo === DEFAULT_COUNTRY_CODE) {
    const byCodes = getPeruUbigeoHierarchy({
      regionCode: u?.ubigeo_region,
      provinciaCode: u?.ubigeo_provincia,
      distritoCode: u?.ubigeo_distrito,
    });
    if (byCodes.regionCode || byCodes.provinciaCode || byCodes.distritoCode) {
      ubigeoRegion = byCodes.regionCode || '';
      ubigeoProvincia = byCodes.provinciaCode || '';
      ubigeoDistrito = byCodes.distritoCode || '';
    } else if (u?.region || u?.provincia || u?.distrito) {
      const byNames = resolvePeruUbigeoByNames({
        region: u?.region,
        provincia: u?.provincia,
        distrito: u?.distrito,
      });
      ubigeoRegion = byNames.regionCode || '';
      ubigeoProvincia = byNames.provinciaCode || '';
      ubigeoDistrito = byNames.distritoCode || '';
    }
  }

  return {
    nombres: u?.nombres || '',
    apellidos: u?.apellidos || '',
    telefono: u?.telefono || '',
    paisCodigo,
    ubigeoRegion,
    ubigeoProvincia,
    ubigeoDistrito,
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

function loadGoogleIdentityScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>('script[data-google-identity]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('No se pudo cargar Google Sign-In.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client?hl=es';
    script.async = true;
    script.defer = true;
    script.dataset.googleIdentity = 'true';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('No se pudo cargar el botón de Google. Verifica tu conexión.'));
    document.head.appendChild(script);
  });
}

export default function AuthGate({ children }: { children: React.ReactNode }) {
  const [checking, setChecking] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [authNotice, setAuthNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [resendBusy, setResendBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [needsVerificationEmail, setNeedsVerificationEmail] = useState('');
  const [registerModal, setRegisterModal] = useState<null | {
    devBypass: boolean;
    emailSent: boolean;
    email: string;
    message?: string;
  }>(null);
  const [resetToken, setResetToken] = useState('');
  const [resetTokenChecking, setResetTokenChecking] = useState(false);
  const [resetTokenError, setResetTokenError] = useState('');
  const [resetPasswordValue, setResetPasswordValue] = useState('');
  const [resetPasswordConfirm, setResetPasswordConfirm] = useState('');
  const [resetFlowActive, setResetFlowActive] = useState(false);
  const [resetCompleted, setResetCompleted] = useState(false);
  const [googleServerEnabled, setGoogleServerEnabled] = useState<boolean | null>(null);
  const [emailVerificationEnabled, setEmailVerificationEnabled] = useState(false);
  const [passwordRecoveryEnabled, setPasswordRecoveryEnabled] = useState<boolean>(false);
  const [googleScriptReady, setGoogleScriptReady] = useState(false);
  const [googleLoadError, setGoogleLoadError] = useState('');
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [profileTab, setProfileTab] = useState<ProfileTab>('datos');
  const [profileSavedMessage, setProfileSavedMessage] = useState('');
  const [profileError, setProfileError] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profile, setProfile] = useState(() => mapUserToProfileForm(null));
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [securityBusy, setSecurityBusy] = useState(false);
  const [securityError, setSecurityError] = useState('');
  const [securityMessage, setSecurityMessage] = useState('');
  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const googleLinkButtonRef = useRef<HTMLDivElement | null>(null);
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

  // Comprobar sesión actual y procesar enlaces ?verify_email= o ?reset_password= de la URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const verifyToken = params.get('verify_email');
    const urlResetToken = params.get('reset_password');

    // Retirar tokens de la barra de direcciones inmediatamente
    if (verifyToken || urlResetToken) {
      params.delete('verify_email');
      params.delete('reset_password');
      const nextQuery = params.toString();
      const nextUrl = `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    }

    const run = async () => {
      if (verifyToken) {
        try {
          const resp = await fetchAuth('/api/auth/verify-email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: verifyToken }),
          });
          const data = await parseJsonSafe(resp);
          if (resp.ok) {
            setAuthNotice(data.message || 'Correo electrónico verificado correctamente. Ya puedes iniciar sesión.');
            setNeedsVerificationEmail('');
          } else {
            setError(data.error || 'No se pudo verificar tu correo electrónico.');
          }
        } catch (e) {
          setError(e instanceof Error ? e.message : 'No se pudo verificar tu correo electrónico.');
        }
      }

      if (urlResetToken) {
        setResetFlowActive(true);
        setMode('reset');
        setResetToken(urlResetToken);
        setResetCompleted(false);
        setResetTokenError('');
        setResetTokenChecking(true);
        try {
          const resp = await fetchAuth('/api/auth/validate-reset-token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: urlResetToken }),
          });
          const data = await parseJsonSafe(resp);
          if (!resp.ok || !data.valid) {
            setResetTokenError(data.error || 'El enlace de recuperación es inválido o ha expirado.');
          }
        } catch (e) {
          setResetTokenError(e instanceof Error ? e.message : 'No se pudo validar el enlace de recuperación.');
        } finally {
          setResetTokenChecking(false);
        }
      }

      await refreshSession();
    };

    run()
      .catch((e) => setError(e instanceof Error ? e.message : 'No se pudo comprobar la sesión.'))
      .finally(() => setChecking(false));
  }, [refreshSession]);

  useEffect(() => {
    let active = true;
    fetchAuth('/api/auth/config', { method: 'GET' })
      .then((res) => parseJsonSafe(res))
      .then((data) => {
        if (!active) return;
        setGoogleServerEnabled(Boolean(data.googleEnabled));
        setEmailVerificationEnabled(Boolean(data.emailVerificationEnabled));
        setPasswordRecoveryEnabled(Boolean(data.passwordRecoveryEnabled));
      })
      .catch(() => {
        if (!active) return;
        setGoogleServerEnabled(false);
        setEmailVerificationEnabled(false);
        setPasswordRecoveryEnabled(false);
      });
    return () => { active = false; };
  }, []);

  // Cargar script de Google Identity Services cuando esté configurado
  useEffect(() => {
    if (!googleConfigured) return;
    let active = true;
    setGoogleLoadError('');
    loadGoogleIdentityScript()
      .then(() => { if (active) setGoogleScriptReady(true); })
      .catch((err) => {
        if (active) setGoogleLoadError(err instanceof Error ? err.message : 'No se pudo cargar Google Sign-In.');
      });
    return () => { active = false; };
  }, [googleConfigured]);

  // Botón Google para login/registro y alternativa en recuperación (pantalla pública)
  useEffect(() => {
    if (!googleConfigured || !googleScriptReady || (user && !resetFlowActive)) return;
    if (mode !== 'login' && mode !== 'register' && !(mode === 'forgot' && !passwordRecoveryEnabled)) return;
    const target = googleButtonRef.current;
    if (!target || !window.google?.accounts?.id) return;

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
          setVistaInicialPostLogin();
          const session = await refreshSession();
          if (!session.authenticated) {
            throw new Error('Se validó tu cuenta de Google, pero el navegador no conservó la cookie de sesión. Recarga la página o habilita cookies.');
          }
          setAuthNotice(
            data.isNewUser
              ? 'Cuenta creada con Google correctamente.'
              : data.linkedExisting
                ? 'Tu cuenta de Google fue vinculada a tu cuenta NEXUS verificada.'
                : 'Sesión iniciada con Google.'
          );
        } catch (e) {
          setError(e instanceof Error ? e.message : 'No se pudo iniciar sesión con Google.');
        } finally {
          setGoogleBusy(false);
        }
      },
    });

    const btnWidth = Math.max(240, Math.min(352, target.clientWidth || 352));
    target.innerHTML = '';
    window.google.accounts.id.renderButton(target, {
      theme: 'outline',
      size: 'large',
      shape: 'rectangular',
      text: 'continue_with',
      logo_alignment: 'left',
      locale: 'es',
      width: btnWidth,
    });
  }, [googleConfigured, googleScriptReady, googleClientId, mode, passwordRecoveryEnabled, refreshSession, user, resetFlowActive]);

  // Botón Google dentro de "Mi perfil -> Métodos de acceso" para vinculación autenticada
  useEffect(() => {
    if (!googleConfigured || !googleScriptReady || !user || user.has_google || !profileModalOpen || profileTab !== 'acceso') return;
    const target = googleLinkButtonRef.current;
    if (!target || !window.google?.accounts?.id) return;

    window.google.accounts.id.initialize({
      client_id: googleClientId,
      locale: 'es',
      callback: async (response: { credential?: string }) => {
        if (!response?.credential) {
          setSecurityError('Google no devolvió una credencial válida.');
          return;
        }
        setSecurityBusy(true);
        setSecurityError('');
        setSecurityMessage('');
        try {
          const result = await fetchAuth('/api/auth/link-google', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ credential: response.credential }),
          });
          const data = await parseJsonSafe(result);
          if (!result.ok) {
            throw new Error(data.error || `No se pudo vincular Google (${result.status}).`);
          }
          await refreshSession();
          setSecurityMessage(
            data.alreadyLinked
              ? 'Tu cuenta de Google ya estaba vinculada.'
              : 'Cuenta de Google vinculada correctamente. Tus otros métodos de acceso se mantienen.'
          );
        } catch (e) {
          setSecurityError(e instanceof Error ? e.message : 'No se pudo vincular tu cuenta de Google.');
        } finally {
          setSecurityBusy(false);
        }
      },
    });

    target.innerHTML = '';
    window.google.accounts.id.renderButton(target, {
      theme: 'outline',
      size: 'large',
      shape: 'rectangular',
      text: 'continue_with',
      logo_alignment: 'left',
      locale: 'es',
      width: 300,
    });
  }, [googleConfigured, googleScriptReady, googleClientId, profileModalOpen, profileTab, refreshSession, user]);

  function handleUnconfiguredGoogleClick(inModal = false) {
    const msg = !googleClientId || googleServerEnabled === false
      ? 'El acceso con Google requiere configurar GOOGLE_CLIENT_ID y VITE_GOOGLE_CLIENT_ID en el entorno.'
      : googleLoadError || 'El botón de Google se está cargando. Intenta en unos segundos.';
    if (inModal) setSecurityError(msg);
    else setError(msg);
  }

  async function submitAuth(event: FormEvent) {
    event.preventDefault();
    if (busy || googleBusy) return;
    setBusy(true); setError(''); setAuthNotice(''); setNeedsVerificationEmail('');
    try {
      const normalizedEmail = email.trim().toLowerCase();

      if (mode === 'register') {
        if (password.length < 10) {
          throw new Error('La contraseña debe tener al menos 10 caracteres.');
        }
        if (password !== confirmPassword) {
          throw new Error('Las contraseñas no coinciden.');
        }
      }

      const response = await fetchAuth(`/api/auth/${mode === 'register' ? 'register' : 'login'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          mode === 'register'
            ? { email: normalizedEmail, password, confirmPassword }
            : { email: normalizedEmail, password }
        ),
      });
      const data = await parseJsonSafe(response);

      if (mode === 'register') {
        if (!response.ok) {
          throw new Error(data.error || `El servidor respondió con estado ${response.status}.`);
        }
        setPassword('');
        setConfirmPassword('');
        setRegisterModal({
          devBypass: Boolean(data.devBypass),
          emailSent: Boolean(data.emailSent),
          email: normalizedEmail,
          message: typeof data.message === 'string' ? data.message : undefined,
        });
        return;
      }

      if (!response.ok) {
        if (response.status === 403 && data.code === 'EMAIL_NOT_VERIFIED') {
          setNeedsVerificationEmail(normalizedEmail);
        }
        throw new Error(data.error || `El servidor respondió con estado ${response.status}.`);
      }

      setVistaInicialPostLogin();
      const session = await refreshSession();
      if (!session.authenticated) {
        throw new Error(
          'Las credenciales fueron validadas, pero el navegador no conservó la cookie de sesión. Recarga la página o verifica que las cookies estén habilitadas.'
        );
      }
      setAuthNotice('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Ocurrió un error inesperado. Intenta nuevamente.'); }
    finally { setBusy(false); }
  }

  async function handleContinueAfterRegister() {
    if (!registerModal || busy) return;
    if (registerModal.devBypass) {
      setBusy(true);
      setError('');
      try {
        setVistaInicialPostLogin();
        const session = await refreshSession();
        if (!session.authenticated) {
          setRegisterModal(null);
          setMode('login');
          setError('Tu cuenta fue creada, pero el navegador no conservó la cookie de sesión. Inicia sesión nuevamente.');
          return;
        }
        setRegisterModal(null);
      } catch (e) {
        setRegisterModal(null);
        setMode('login');
        setError(e instanceof Error ? e.message : 'No se pudo iniciar la sesión.');
      } finally {
        setBusy(false);
      }
      return;
    }
    setRegisterModal(null);
    setMode('login');
    setAuthNotice('');
  }

  async function submitForgotPassword(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(''); setAuthNotice('');
    try {
      const normalizedEmail = email.trim().toLowerCase();
      const response = await fetchAuth('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalizedEmail }),
      });
      const data = await parseJsonSafe(response);
      if (response.status === 503 && data.code === 'RECOVERY_UNAVAILABLE') {
        setPasswordRecoveryEnabled(false);
        setError('');
        setAuthNotice('');
        return;
      }
      if (!response.ok) {
        throw new Error(data.error || `No se pudo procesar la solicitud (${response.status}).`);
      }
      setAuthNotice(
        data.message ||
          'Si el correo corresponde a una cuenta activa en NEXUS, enviaremos un enlace para restablecer tu contraseña.'
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo solicitar la recuperación.');
    } finally {
      setBusy(false);
    }
  }

  async function submitResetPassword(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(''); setAuthNotice('');
    try {
      if (resetPasswordValue.length < 10) {
        throw new Error('La nueva contraseña debe tener al menos 10 caracteres.');
      }
      if (resetPasswordValue !== resetPasswordConfirm) {
        throw new Error('Las contraseñas no coinciden.');
      }
      const response = await fetchAuth('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: resetToken,
          password: resetPasswordValue,
          confirmPassword: resetPasswordConfirm,
        }),
      });
      const data = await parseJsonSafe(response);
      if (!response.ok) {
        throw new Error(data.error || `No se pudo actualizar la contraseña (${response.status}).`);
      }
      setResetToken('');
      setResetPasswordValue('');
      setResetPasswordConfirm('');
      setResetCompleted(true);
      setUser(null);
      setAuthNotice(
        data.message ||
          'Tu contraseña se actualizó correctamente. Inicia sesión con tu nueva contraseña.'
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo actualizar la contraseña.');
    } finally {
      setBusy(false);
    }
  }

  async function handlePublicResendVerification(targetEmail: string) {
    const cleanEmail = targetEmail.trim().toLowerCase();
    if (!cleanEmail || resendBusy) return;
    setResendBusy(true); setError(''); setAuthNotice('');
    try {
      const response = await fetchAuth('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = await parseJsonSafe(response);
      if (!response.ok) {
        throw new Error(data.error || `No se pudo reenviar el correo (${response.status}).`);
      }
      setAuthNotice(
        data.message ||
          'Si el correo corresponde a una cuenta pendiente de verificación, enviaremos un nuevo enlace.'
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo reenviar el correo de verificación.');
    } finally {
      setResendBusy(false);
    }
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
          paisCodigo: profile.paisCodigo,
          ubigeoRegion: profile.paisCodigo === DEFAULT_COUNTRY_CODE ? profile.ubigeoRegion : '',
          ubigeoProvincia: profile.paisCodigo === DEFAULT_COUNTRY_CODE ? profile.ubigeoProvincia : '',
          ubigeoDistrito: profile.paisCodigo === DEFAULT_COUNTRY_CODE ? profile.ubigeoDistrito : '',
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
      setProfileSavedMessage('Perfil guardado correctamente.');
    } catch (e) {
      setProfileError(e instanceof Error ? e.message : 'No se pudo guardar el perfil.');
    } finally {
      setProfileSaving(false);
    }
  }

  async function submitSetPassword(event: FormEvent) {
    event.preventDefault();
    if (securityBusy) return;
    setSecurityBusy(true);
    setSecurityError('');
    setSecurityMessage('');
    try {
      if (newPassword.length < 10) {
        throw new Error('La contraseña debe tener al menos 10 caracteres.');
      }
      if (newPassword !== confirmNewPassword) {
        throw new Error('Las contraseñas no coinciden.');
      }
      const response = await fetchAuth('/api/auth/set-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: newPassword, confirmPassword: confirmNewPassword }),
      });
      const data = await parseJsonSafe(response);
      if (!response.ok) {
        throw new Error(data.error || `No se pudo configurar la contraseña (${response.status}).`);
      }
      setNewPassword('');
      setConfirmNewPassword('');
      setShowPasswordForm(false);
      await refreshSession();
      setSecurityMessage('Contraseña creada correctamente. Ya puedes iniciar sesión con Google o con tu correo y contraseña.');
    } catch (e) {
      setSecurityError(e instanceof Error ? e.message : 'No se pudo configurar la contraseña.');
    } finally {
      setSecurityBusy(false);
    }
  }

  async function submitChangePassword(event: FormEvent) {
    event.preventDefault();
    if (securityBusy) return;
    setSecurityBusy(true);
    setSecurityError('');
    setSecurityMessage('');
    try {
      if (!currentPassword) {
        throw new Error('Ingresa tu contraseña actual.');
      }
      if (newPassword.length < 10) {
        throw new Error('La nueva contraseña debe tener al menos 10 caracteres.');
      }
      if (newPassword !== confirmNewPassword) {
        throw new Error('La confirmación de la nueva contraseña no coincide.');
      }
      const response = await fetchAuth('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword: confirmNewPassword,
        }),
      });
      const data = await parseJsonSafe(response);
      if (!response.ok) {
        throw new Error(data.error || `No se pudo cambiar la contraseña (${response.status}).`);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setShowPasswordForm(false);
      setSecurityMessage(data.message || 'Tu contraseña se actualizó correctamente.');
    } catch (e) {
      setSecurityError(e instanceof Error ? e.message : 'No se pudo cambiar la contraseña.');
    } finally {
      setSecurityBusy(false);
    }
  }

  async function handleRequestEmailVerification() {
    if (securityBusy) return;
    setSecurityBusy(true);
    setSecurityError('');
    setSecurityMessage('');
    try {
      const response = await fetchAuth('/api/auth/request-email-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await parseJsonSafe(response);
      if (!response.ok) {
        throw new Error(data.error || `No se pudo enviar el correo de verificación (${response.status}).`);
      }
      setSecurityMessage(data.message || 'Enlace de verificación enviado.');
    } catch (e) {
      setSecurityError(e instanceof Error ? e.message : 'No se pudo solicitar la verificación.');
    } finally {
      setSecurityBusy(false);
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
      setSecurityError('');
      setSecurityMessage('');
      setShowPasswordForm(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      clearVistaPrincipalSesion();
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
    setSecurityError('');
    setSecurityMessage('');
    setShowPasswordForm(false);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmNewPassword('');
    setProfileTab('datos');
    setProfileModalOpen(true);
  }, [user]);

  const isPeruSelected = profile.paisCodigo === DEFAULT_COUNTRY_CODE;
  const regionesOptions = useMemo(() => (isPeruSelected ? getRegionesPeru() : []), [isPeruSelected]);
  const provinciasOptions = useMemo(
    () => (isPeruSelected && profile.ubigeoRegion ? getProvinciasPeru(profile.ubigeoRegion) : []),
    [isPeruSelected, profile.ubigeoRegion]
  );
  const distritosOptions = useMemo(
    () => (isPeruSelected && profile.ubigeoProvincia ? getDistritosPeru(profile.ubigeoProvincia) : []),
    [isPeruSelected, profile.ubigeoProvincia]
  );

  const toggleLevel = (level: string) =>
    setProfile((p) => ({
      ...p,
      nivelEducativo: p.nivelEducativo.includes(level)
        ? p.nivelEducativo.filter((x) => x !== level)
        : [...p.nivelEducativo, level],
    }));

  const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#101D49] placeholder:text-slate-400 outline-none transition focus:border-[#2457E8] focus:ring-4 focus:ring-blue-100';

  useEffect(() => {
    if (!authNotice || !user) return;
    const timer = window.setTimeout(() => setAuthNotice(''), 5000);
    return () => window.clearTimeout(timer);
  }, [authNotice, user]);

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f8fc]">
        <LoaderCircle className="animate-spin text-blue-600" />
      </div>
    );
  }

  if (user && !resetFlowActive) {
    const emailVerified = Boolean(user.email_verified_at);
    return (
      <AuthContext.Provider value={{ user, openProfileSettings, logout }}>
        {children}
        {authNotice && (
          <div role="status" className="fixed bottom-4 right-4 z-[101] flex max-w-sm items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-700 shadow-lg">
            <CheckCircle2 size={14} className="shrink-0" />
            <span>{authNotice}</span>
            <button type="button" onClick={() => setAuthNotice('')} aria-label="Cerrar aviso" className="ml-1 rounded p-0.5 hover:bg-emerald-100">
              <X size={12} />
            </button>
          </div>
        )}
        {error && (
          <div role="alert" className="fixed bottom-4 right-4 z-[101] max-w-sm rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 shadow-lg">
            {error}
          </div>
        )}

        {profileModalOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mi-perfil-titulo"
            className="fixed inset-0 z-[120] flex items-center justify-center bg-[#101D49]/40 p-4 backdrop-blur-sm"
          >
            <section className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[#E5EAF3] bg-white p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-4 border-b border-[#E5EAF3] pb-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#2457E8]">Cuenta NEXUS</p>
                  <h2 id="mi-perfil-titulo" className="mt-1 flex items-center gap-2 text-xl font-bold text-[#101D49]">
                    <UserCircle className="h-5 w-5 text-[#2457E8]" />
                    Mi perfil
                  </h2>
                  <p className="mt-1 text-xs text-[#64748B]">Sección independiente y opcional para docentes, estudiantes, directivos y otros usuarios.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setProfileModalOpen(false)}
                  aria-label="Cerrar Mi perfil"
                  className="rounded-lg p-2 text-[#64748B] hover:bg-[#F6F8FC]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-[#F6F8FC] p-1">
                <button
                  type="button"
                  onClick={() => { setProfileTab('datos'); setSecurityError(''); setSecurityMessage(''); }}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                    profileTab === 'datos' ? 'bg-white text-[#101D49] shadow-sm' : 'text-[#64748B] hover:text-[#101D49]'
                  }`}
                >
                  Datos personales
                </button>
                <button
                  type="button"
                  onClick={() => { setProfileTab('acceso'); setProfileError(''); setProfileSavedMessage(''); }}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                    profileTab === 'acceso' ? 'bg-white text-[#101D49] shadow-sm' : 'text-[#64748B] hover:text-[#101D49]'
                  }`}
                >
                  <Link2 size={13} />
                  Métodos de acceso
                </button>
              </div>

              {profileTab === 'datos' ? (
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
                  <input className={inputClass} placeholder="Institución educativa o centro (opcional)" value={profile.institucionEducativa} onChange={(e) => setProfile({ ...profile, institucionEducativa: e.target.value })} />
                  <div className="space-y-3 rounded-xl border border-[#E5EAF3] bg-[#F6F8FC]/60 p-3.5">
                    <p className="text-xs font-semibold text-slate-700">Ubicación geográfica (opcional)</p>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <GeoCombobox
                        id="perfil-pais"
                        label="País"
                        placeholder="Selecciona un país"
                        searchPlaceholder="Buscar país…"
                        value={profile.paisCodigo}
                        options={PAISES_LISTA}
                        allowClear
                        emptyMessage="No se encontraron países"
                        onChange={(code) =>
                          setProfile((prev) => ({
                            ...prev,
                            paisCodigo: code,
                            ubigeoRegion: code === DEFAULT_COUNTRY_CODE && prev.paisCodigo === DEFAULT_COUNTRY_CODE ? prev.ubigeoRegion : '',
                            ubigeoProvincia: code === DEFAULT_COUNTRY_CODE && prev.paisCodigo === DEFAULT_COUNTRY_CODE ? prev.ubigeoProvincia : '',
                            ubigeoDistrito: code === DEFAULT_COUNTRY_CODE && prev.paisCodigo === DEFAULT_COUNTRY_CODE ? prev.ubigeoDistrito : '',
                          }))
                        }
                      />

                      {isPeruSelected && (
                        <GeoCombobox
                          id="perfil-region"
                          label="Región / Departamento"
                          placeholder="Selecciona región"
                          searchPlaceholder="Buscar región…"
                          value={profile.ubigeoRegion}
                          options={regionesOptions}
                          emptyMessage="Sin coincidencias"
                          onChange={(code) =>
                            setProfile((prev) => ({
                              ...prev,
                              ubigeoRegion: code,
                              ubigeoProvincia: '',
                              ubigeoDistrito: '',
                            }))
                          }
                        />
                      )}
                    </div>

                    {isPeruSelected ? (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <GeoCombobox
                          id="perfil-provincia"
                          label="Provincia"
                          placeholder={profile.ubigeoRegion ? 'Selecciona provincia' : 'Elige región primero'}
                          searchPlaceholder="Buscar provincia…"
                          value={profile.ubigeoProvincia}
                          options={provinciasOptions}
                          disabled={!profile.ubigeoRegion}
                          emptyMessage="Sin coincidencias"
                          onChange={(code) =>
                            setProfile((prev) => ({
                              ...prev,
                              ubigeoProvincia: code,
                              ubigeoDistrito: '',
                            }))
                          }
                        />
                        <GeoCombobox
                          id="perfil-distrito"
                          label="Distrito"
                          placeholder={profile.ubigeoProvincia ? 'Selecciona distrito' : 'Elige provincia primero'}
                          searchPlaceholder="Buscar distrito…"
                          value={profile.ubigeoDistrito}
                          options={distritosOptions}
                          disabled={!profile.ubigeoProvincia}
                          emptyMessage="Sin coincidencias"
                          onChange={(code) =>
                            setProfile((prev) => ({
                              ...prev,
                              ubigeoDistrito: code,
                            }))
                          }
                        />
                      </div>
                    ) : profile.paisCodigo ? (
                      <p className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] text-[#64748B]">
                        El catálogo oficial de región, provincia y distrito está disponible por ahora solo para Perú. Puedes guardar tu país dejando esos campos vacíos.
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <p className="mb-2 text-xs font-semibold text-slate-700">Niveles educativos (opcional, si aplica)</p>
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
                    placeholder="Áreas o especialidades separadas por coma (opcional)"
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
              ) : (
                <div className="mt-5 divide-y divide-[#E5EAF3]">
                  {/* Cuenta / verificación */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#101D49]">{user.email}</p>
                      <p className="mt-0.5 text-[11px] text-[#64748B]">
                        {emailVerified ? 'Correo verificado' : 'Correo pendiente de verificación'}
                      </p>
                    </div>
                    {!emailVerified && emailVerificationEnabled && (
                      <button
                        type="button"
                        disabled={securityBusy}
                        onClick={handleRequestEmailVerification}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-[11px] font-semibold text-[#2457E8] hover:bg-blue-50 disabled:opacity-60"
                      >
                        Enviar verificación
                      </button>
                    )}
                  </div>

                  {/* Google */}
                  <div className="py-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <GoogleIcon />
                        <div>
                          <p className="text-sm font-semibold text-[#101D49]">Google</p>
                          <p className={`text-xs ${user.has_google ? 'font-medium text-emerald-700' : 'text-[#64748B]'}`}>
                            {user.has_google ? 'Conectado' : 'No conectado'}
                          </p>
                        </div>
                      </div>
                    </div>
                    {!user.has_google && (
                      <div className="mt-3">
                        <p className="mb-2 text-[11px] text-[#64748B]">
                          Selecciona la cuenta de Google asociada a <strong>{user.email}</strong> para vincularla.
                        </p>
                        {googleConfigured && googleScriptReady ? (
                          <div className="flex justify-center">
                            <div ref={googleLinkButtonRef} className={securityBusy ? 'pointer-events-none opacity-60' : ''} />
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={securityBusy}
                            onClick={() => handleUnconfiguredGoogleClick(true)}
                            className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <GoogleIcon />
                            Vincular cuenta de Google
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Contraseña de NEXUS */}
                  <div className="py-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <LockKeyhole className="h-[18px] w-[18px] text-[#2457E8]" />
                        <div>
                          <p className="text-sm font-semibold text-[#101D49]">Contraseña de NEXUS</p>
                          <p className={`text-xs ${user.has_password ? 'font-medium text-emerald-700' : 'text-[#64748B]'}`}>
                            {user.has_password ? 'Configurada' : 'No configurada'}
                          </p>
                        </div>
                      </div>

                      {!showPasswordForm && (
                        user.has_password ? (
                          <button
                            type="button"
                            onClick={() => {
                              setShowPasswordForm(true);
                              setSecurityError('');
                              setSecurityMessage('');
                              setCurrentPassword('');
                              setNewPassword('');
                              setConfirmNewPassword('');
                            }}
                            className="shrink-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#101D49] hover:bg-slate-50"
                          >
                            Cambiar contraseña
                          </button>
                        ) : emailVerified ? (
                          <button
                            type="button"
                            onClick={() => {
                              setShowPasswordForm(true);
                              setSecurityError('');
                              setSecurityMessage('');
                              setNewPassword('');
                              setConfirmNewPassword('');
                            }}
                            className="shrink-0 rounded-lg bg-[#2457E8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
                          >
                            Crear contraseña
                          </button>
                        ) : null
                      )}
                    </div>

                    {!user.has_password && !emailVerified && (
                      <p className="mt-2 text-xs text-amber-800">
                        Verifica tu correo o vincula Google antes de crear una contraseña de NEXUS.
                      </p>
                    )}

                    {showPasswordForm && !user.has_password && emailVerified && (
                      <form onSubmit={submitSetPassword} className="mt-3 space-y-2.5">
                        <input
                          type="password"
                          required
                          minLength={10}
                          autoComplete="new-password"
                          className={inputClass}
                          placeholder="Nueva contraseña (mínimo 10 caracteres)"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                        />
                        <input
                          type="password"
                          required
                          minLength={10}
                          autoComplete="new-password"
                          className={inputClass}
                          placeholder="Confirmar contraseña"
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                        />
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            disabled={securityBusy}
                            onClick={() => {
                              setShowPasswordForm(false);
                              setNewPassword('');
                              setConfirmNewPassword('');
                              setSecurityError('');
                            }}
                            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            disabled={securityBusy}
                            className="flex items-center justify-center gap-1.5 rounded-lg bg-[#2457E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                          >
                            {securityBusy ? <LoaderCircle className="animate-spin" size={14} /> : <ShieldCheck size={14} />}
                            Guardar contraseña
                          </button>
                        </div>
                      </form>
                    )}

                    {showPasswordForm && user.has_password && (
                      <form onSubmit={submitChangePassword} className="mt-3 space-y-2.5">
                        <input
                          type="password"
                          required
                          autoComplete="current-password"
                          className={inputClass}
                          placeholder="Contraseña actual"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                        />
                        <input
                          type="password"
                          required
                          minLength={10}
                          autoComplete="new-password"
                          className={inputClass}
                          placeholder="Nueva contraseña (mínimo 10 caracteres)"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                        />
                        <input
                          type="password"
                          required
                          minLength={10}
                          autoComplete="new-password"
                          className={inputClass}
                          placeholder="Confirmar nueva contraseña"
                          value={confirmNewPassword}
                          onChange={(e) => setConfirmNewPassword(e.target.value)}
                        />
                        <div className="flex items-center justify-end gap-2 pt-1">
                          <button
                            type="button"
                            disabled={securityBusy}
                            onClick={() => {
                              setShowPasswordForm(false);
                              setCurrentPassword('');
                              setNewPassword('');
                              setConfirmNewPassword('');
                              setSecurityError('');
                            }}
                            className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                          >
                            Cancelar
                          </button>
                          <button
                            type="submit"
                            disabled={securityBusy}
                            className="flex items-center justify-center gap-1.5 rounded-lg bg-[#2457E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
                          >
                            {securityBusy ? <LoaderCircle className="animate-spin" size={14} /> : <ShieldCheck size={14} />}
                            Actualizar contraseña
                          </button>
                        </div>
                      </form>
                    )}
                  </div>

                  {(securityMessage || securityError) && (
                    <div className="pt-4">
                      {securityMessage && (
                        <p role="status" className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 size={15} className="shrink-0" />
                          <span>{securityMessage}</span>
                        </p>
                      )}
                      {securityError && (
                        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                          {securityError}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}
      </AuthContext.Provider>
    );
  }

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError('');
    setAuthNotice('');
    setNeedsVerificationEmail('');
    setConfirmPassword('');
    if (next !== 'reset') {
      setResetFlowActive(false);
      setResetToken('');
      setResetTokenError('');
      setResetPasswordValue('');
      setResetPasswordConfirm('');
      setResetCompleted(false);
    }
  };

  const googleActionButton = (
    <div className="w-full">
      {googleConfigured && googleScriptReady ? (
        <div className="relative flex justify-center">
          <div ref={googleButtonRef} className={`w-full flex justify-center ${googleBusy ? 'pointer-events-none opacity-60' : ''}`} />
          {googleBusy && (
            <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-white/85 text-xs font-semibold text-[#2457E8]">
              <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
              Validando cuenta…
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          disabled={busy || googleBusy}
          onClick={() => handleUnconfiguredGoogleClick(false)}
          className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
        >
          {googleBusy ? <LoaderCircle className="h-[18px] w-[18px] animate-spin text-[#2457E8]" /> : <GoogleIcon />}
          {googleBusy ? 'Validando cuenta…' : 'Continuar con Google'}
        </button>
      )}
      {googleLoadError && (
        <p className="mt-1.5 text-center text-xs text-amber-700">{googleLoadError}</p>
      )}
    </div>
  );

  return (
    <main className="min-h-dvh bg-[#F6F8FC] flex items-center justify-center px-4 py-4">
      <section className="w-full max-w-[400px] overflow-hidden rounded-2xl border border-[#E5EAF3] bg-white shadow-[0_18px_48px_rgba(16,29,73,0.08)]">
        {/* Encabezado azul compacto */}
        <div className="bg-gradient-to-r from-[#101D49] via-[#2457E8] to-[#5935D8] px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="rounded-lg bg-white/15 p-1.5">
              <BookOpen size={18} />
            </div>
            <span className="text-base font-bold tracking-[0.18em]">NEXUS</span>
          </div>
        </div>

        <div className="px-6 py-5">
          {(mode === 'login' || mode === 'register') && (
            <>
              <div className="mb-4">
                <h1 className="text-xl font-bold tracking-tight text-[#101D49]">
                  {mode === 'register' ? 'Crear cuenta' : 'Bienvenido'}
                </h1>
                <p className="mt-0.5 text-sm text-slate-500">
                  {mode === 'register'
                    ? 'Empieza a planificar en NEXUS'
                    : 'Ingresa a tu espacio de planificación'}
                </p>
              </div>

              {googleActionButton}

              <div className="my-4 flex items-center gap-3 text-xs text-slate-400">
                <span className="h-px flex-1 bg-slate-200" />
                <span>O continúa con tu correo</span>
                <span className="h-px flex-1 bg-slate-200" />
              </div>

              <form onSubmit={submitAuth} className="space-y-3">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-600">Correo electrónico</span>
                  <span className="relative block">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                      required
                      type="email"
                      autoComplete="email"
                      className={`${inputClass} pl-9`}
                      placeholder="usuario@correo.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </span>
                </label>

                <label className="block">
                  <span className="mb-1 flex items-center justify-between gap-2 text-xs font-semibold text-slate-600">
                    <span>Contraseña</span>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('forgot')}
                        className="font-semibold text-[#2457E8] hover:underline"
                      >
                        ¿Olvidaste tu contraseña?
                      </button>
                    )}
                  </span>
                  <span className="relative block">
                    <LockKeyhole className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                      required
                      minLength={mode === 'register' ? 10 : 1}
                      type="password"
                      autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                      className={`${inputClass} pl-9`}
                      placeholder={mode === 'register' ? 'Mínimo 10 caracteres' : 'Tu contraseña'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </span>
                </label>

                {mode === 'register' && (
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-slate-600">Confirmar contraseña</span>
                    <span className="relative block">
                      <LockKeyhole className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                      <input
                        required
                        minLength={10}
                        type="password"
                        autoComplete="new-password"
                        className={`${inputClass} pl-9`}
                        placeholder="Repite tu contraseña"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                      />
                    </span>
                  </label>
                )}

                <button
                  type="submit"
                  disabled={busy || googleBusy}
                  className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-[#2457E8] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-60"
                >
                  {busy && <LoaderCircle className="animate-spin" size={16} />}
                  {busy
                    ? mode === 'register'
                      ? 'Creando cuenta…'
                      : 'Ingresando…'
                    : mode === 'register'
                      ? 'Crear cuenta'
                      : 'Iniciar sesión'}
                </button>
              </form>

              <p className="mt-4 text-center text-xs text-slate-500">
                {mode === 'register' ? '¿Ya tienes una cuenta?' : '¿No tienes una cuenta?'}{' '}
                <button
                  type="button"
                  onClick={() => switchMode(mode === 'register' ? 'login' : 'register')}
                  className="font-semibold text-[#2457E8] hover:underline"
                >
                  {mode === 'register' ? 'Iniciar sesión' : 'Crear cuenta'}
                </button>
              </p>
            </>
          )}

          {mode === 'forgot' && (
            passwordRecoveryEnabled ? (
              <form onSubmit={submitForgotPassword} className="space-y-3.5">
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-[#101D49]">Recuperar contraseña</h1>
                  <p className="mt-0.5 text-sm text-slate-500">Te enviaremos un enlace válido por 30 minutos.</p>
                </div>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-600">Correo electrónico</span>
                  <span className="relative block">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                      required
                      type="email"
                      autoComplete="email"
                      className={`${inputClass} pl-9`}
                      placeholder="usuario@correo.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </span>
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2457E8] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-60"
                >
                  {busy && <LoaderCircle className="animate-spin" size={16} />}
                  {busy ? 'Enviando…' : 'Enviar enlace'}
                </button>
                <p className="text-center text-xs text-slate-500">
                  <button type="button" onClick={() => switchMode('login')} className="font-semibold text-[#2457E8] hover:underline">
                    Volver a iniciar sesión
                  </button>
                </p>
              </form>
            ) : (
              <div className="space-y-4">
                <div>
                  <h1 className="text-xl font-bold tracking-tight text-[#101D49]">Recuperar acceso</h1>
                  <p className="mt-1.5 text-sm leading-5 text-slate-600">
                    La recuperación por correo estará disponible próximamente.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E5EAF3] bg-[#F6F8FC] p-3.5 text-xs leading-5 text-slate-600">
                  Si tu cuenta está vinculada a Google, inicia sesión con Google y gestiona tu contraseña desde <strong className="text-[#101D49]">Mi perfil</strong>.
                </div>

                {googleActionButton}

                <p className="text-center text-xs text-slate-500">
                  <button type="button" onClick={() => switchMode('login')} className="font-semibold text-[#2457E8] hover:underline">
                    Volver a iniciar sesión
                  </button>
                </p>
              </div>
            )
          )}

          {mode === 'reset' && (
            resetTokenChecking ? (
              <div className="flex flex-col items-center gap-3 py-6 text-center text-sm text-slate-600">
                <LoaderCircle className="h-6 w-6 animate-spin text-[#2457E8]" />
                Validando enlace…
              </div>
            ) : resetCompleted ? (
              <div className="space-y-4 text-center">
                <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <CheckCircle2 size={22} />
                </div>
                <div>
                  <h1 className="text-lg font-bold text-[#101D49]">Contraseña actualizada</h1>
                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    Se cerraron las sesiones anteriores por seguridad. Ya puedes iniciar sesión.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="flex w-full items-center justify-center rounded-xl bg-[#2457E8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
                >
                  Iniciar sesión
                </button>
              </div>
            ) : resetTokenError ? (
              <div className="space-y-3.5 text-center">
                <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-5 text-red-700">
                  {resetTokenError}
                </p>
                <button
                  type="button"
                  onClick={() => switchMode('forgot')}
                  className="flex w-full items-center justify-center rounded-xl bg-[#2457E8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
                >
                  Solicitar otro enlace
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-xs font-semibold text-slate-600 hover:underline"
                >
                  Volver a iniciar sesión
                </button>
              </div>
            ) : (
              <form onSubmit={submitResetPassword} className="space-y-3">
                <div className="mb-1">
                  <h1 className="text-xl font-bold tracking-tight text-[#101D49]">Nueva contraseña</h1>
                  <p className="mt-0.5 text-sm text-slate-500">Define una contraseña de al menos 10 caracteres.</p>
                </div>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-600">Nueva contraseña</span>
                  <span className="relative block">
                    <LockKeyhole className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                      required
                      minLength={10}
                      type="password"
                      autoComplete="new-password"
                      className={`${inputClass} pl-9`}
                      placeholder="Mínimo 10 caracteres"
                      value={resetPasswordValue}
                      onChange={(e) => setResetPasswordValue(e.target.value)}
                    />
                  </span>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-slate-600">Confirmar nueva contraseña</span>
                  <span className="relative block">
                    <LockKeyhole className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                      required
                      minLength={10}
                      type="password"
                      autoComplete="new-password"
                      className={`${inputClass} pl-9`}
                      placeholder="Repite la contraseña"
                      value={resetPasswordConfirm}
                      onChange={(e) => setResetPasswordConfirm(e.target.value)}
                    />
                  </span>
                </label>
                <button
                  type="submit"
                  disabled={busy}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2457E8] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-60"
                >
                  {busy && <LoaderCircle className="animate-spin" size={16} />}
                  {busy ? 'Guardando…' : 'Guardar nueva contraseña'}
                </button>
              </form>
            )
          )}

          {authNotice && !resetCompleted && (
            <p role="status" className="mt-3.5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs leading-5 text-emerald-700">
              <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
              <span>{authNotice}</span>
            </p>
          )}
          {error && (
            <div role="alert" aria-live="assertive" className="mt-3.5 space-y-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-5 text-red-700">
              <p>{error}</p>
              {needsVerificationEmail && (
                <button
                  type="button"
                  disabled={resendBusy}
                  onClick={() => handlePublicResendVerification(needsVerificationEmail)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#2457E8] hover:bg-blue-50 disabled:opacity-60"
                >
                  {resendBusy ? <LoaderCircle className="animate-spin" size={13} /> : <Mail size={13} />}
                  {resendBusy ? 'Reenviando…' : 'Reenviar correo de verificación'}
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Modal de éxito tras registro (desarrollo vs producción) */}
      {registerModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="registro-exito-titulo"
          className="fixed inset-0 z-[130] flex items-center justify-center bg-[#101D49]/40 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-[360px] rounded-2xl border border-[#E5EAF3] bg-white p-6 text-center shadow-2xl">
            <div className={`mx-auto flex h-12 w-12 items-center justify-center rounded-full ${
              registerModal.devBypass
                ? 'bg-emerald-50 text-emerald-600'
                : registerModal.emailSent
                  ? 'bg-blue-50 text-[#2457E8]'
                  : 'bg-amber-50 text-amber-600'
            }`}>
              {registerModal.devBypass ? <CheckCircle2 size={24} /> : <Mail size={24} />}
            </div>

            <h2 id="registro-exito-titulo" className="mt-4 text-lg font-bold text-[#101D49]">
              {registerModal.devBypass ? '¡Cuenta creada correctamente!' : '¡Tu cuenta fue creada!'}
            </h2>

            <p className="mt-2 text-sm leading-5 text-slate-600">
              {registerModal.devBypass
                ? 'Tu cuenta de NEXUS está lista. Ya puedes ingresar a tu espacio de planificación.'
                : registerModal.emailSent
                  ? 'Revisa tu correo para activar tu cuenta.'
                  : 'No pudimos enviar el correo de activación en este momento. Intenta reenviarlo más tarde.'}
            </p>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleContinueAfterRegister}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#2457E8] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {busy && <LoaderCircle className="animate-spin" size={16} />}
                {registerModal.devBypass ? 'Continuar' : 'Entendido'}
              </button>

              {!registerModal.devBypass && (
                <button
                  type="button"
                  disabled={resendBusy}
                  onClick={() => handlePublicResendVerification(registerModal.email)}
                  className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#2457E8] hover:bg-blue-50 disabled:opacity-60"
                >
                  {resendBusy && <LoaderCircle className="animate-spin" size={13} />}
                  {resendBusy ? 'Reenviando…' : 'Reenviar correo de verificación'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
