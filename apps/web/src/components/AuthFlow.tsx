import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Check, LoaderCircle, ShieldCheck, Sparkles } from 'lucide-react';
import type { OnboardingRequest, Viewer } from '@hunter-leads/shared';
import { App } from '../App';
import { authClient } from '../lib/auth-client';
import { completeOnboarding, getAuthConfig, getViewer } from '../lib/api';

function LoadingScreen({ label }: { label: string }) {
  return (
    <main className="auth-loading">
      <div className="brand-mark"><Sparkles size={20} /></div>
      <LoaderCircle className="spin" size={21} />
      <span>{label}</span>
    </main>
  );
}

function AuthScreen({ onAuthenticated }: { onAuthenticated: () => Promise<void> }) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loading, setLoading] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [passwordSignupEnabled, setPasswordSignupEnabled] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    void getAuthConfig()
      .then((config) => {
        setGoogleEnabled(config.googleAuthEnabled);
        setPasswordSignupEnabled(config.passwordSignupEnabled);
      })
      .catch(() => {
        setGoogleEnabled(false);
        setPasswordSignupEnabled(false);
      });
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(undefined);
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email') ?? '');
    const password = String(data.get('password') ?? '');

    try {
      const result =
        mode === 'register'
          ? await authClient.signUp.email({
              name: String(data.get('name') ?? ''),
              email,
              password,
            })
          : await authClient.signIn.email({ email, password });

      if (result.error) {
        setError(
          mode === 'register'
            ? 'No pudimos crear la cuenta. Comprueba que tu correo tenga una invitación activa.'
            : 'No pudimos iniciar sesión. Revisa tus datos e inténtalo de nuevo.',
        );
        return;
      }

      await onAuthenticated();
    } catch {
      setError('No pudimos conectar con el servidor. Inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogle = async () => {
    setError(undefined);
    try {
      const result = await authClient.signIn.social({
        provider: 'google',
        callbackURL: window.location.origin,
      });
      if (result.error) {
        setError('No pudimos iniciar sesión con Google. Verifica tu invitación.');
      }
    } catch {
      setError('No pudimos conectar con Google. Inténtalo de nuevo.');
    }
  };

  return (
    <main className="auth-page">
      <section className="auth-story">
        <div className="auth-brand">
          <div className="brand-mark"><Sparkles size={19} /></div>
          <strong>Hunter <span>Leads</span></strong>
        </div>
        <div>
          <span className="eyebrow">Prospección B2B inteligente</span>
          <h1>Convierte negocios locales en oportunidades reales.</h1>
          <p>
            Descubre, califica y acompaña cada lead desde una sola plataforma,
            sin perder el contexto de tu trabajo comercial.
          </p>
        </div>
        <ul>
          <li><Check size={15} /> Datos aislados por espacio de trabajo</li>
          <li><Check size={15} /> Historial persistente de leads</li>
          <li><Check size={15} /> Integraciones protegidas en el servidor</li>
        </ul>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <span className="eyebrow">Beta privada</span>
          <h2>{mode === 'login' ? 'Bienvenido de nuevo' : 'Crea tu cuenta'}</h2>
          <p>
            {mode === 'login'
              ? 'Continúa donde dejaste tu prospección.'
              : 'Empieza creando tu espacio profesional.'}
          </p>

          {googleEnabled ? (
            <button className="google-button" onClick={handleGoogle} type="button">
              <span>G</span> Continuar con Google
            </button>
          ) : null}

          {googleEnabled ? <div className="auth-divider"><span>o con correo</span></div> : null}

          <form className="auth-form" onSubmit={handleSubmit}>
            {mode === 'register' ? (
              <label>
                <span>Nombre</span>
                <input autoComplete="name" name="name" required minLength={2} />
              </label>
            ) : null}
            <label>
              <span>Correo electrónico</span>
              <input autoComplete="email" name="email" required type="email" />
            </label>
            <label>
              <span>Contraseña</span>
              <input
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={8}
                name="password"
                required
                type="password"
              />
              {mode === 'register' ? <small>Mínimo 8 caracteres.</small> : null}
            </label>
            {error ? <div className="form-error" role="alert">{error}</div> : null}
            <button className="primary-button primary-button--wide" disabled={loading} type="submit">
              {loading ? <LoaderCircle className="spin" size={16} /> : <ArrowRight size={16} />}
              {loading ? 'Procesando…' : mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}
            </button>
          </form>

          {passwordSignupEnabled ? (
            <button
              className="auth-switch"
              onClick={() => {
                setMode((current) => current === 'login' ? 'register' : 'login');
                setError(undefined);
              }}
              type="button"
            >
              {mode === 'login' ? '¿Tienes una invitación? Regístrate' : '¿Ya tienes cuenta? Inicia sesión'}
            </button>
          ) : null}
        </div>
      </section>
    </main>
  );
}

function OnboardingScreen({
  viewer,
  onComplete,
}: {
  viewer: Viewer;
  onComplete: (viewer: Viewer) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError(undefined);
    const data = new FormData(event.currentTarget);
    const input: OnboardingRequest = {
      workspaceName: String(data.get('workspaceName') ?? ''),
      displayName: String(data.get('displayName') ?? ''),
      brandName: String(data.get('brandName') ?? ''),
      contactEmail: String(data.get('contactEmail') ?? ''),
      specialties: String(data.get('specialties') ?? '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
      experience: String(data.get('experience') ?? ''),
    };

    try {
      onComplete(await completeOnboarding(input));
    } catch {
      setError('No pudimos crear el espacio de trabajo. Revisa los campos.');
      setLoading(false);
    }
  };

  return (
    <main className="onboarding-page">
      <section className="onboarding-card">
        <div className="onboarding-heading">
          <div className="brand-mark"><ShieldCheck size={20} /></div>
          <div>
            <span className="eyebrow">Configuración inicial</span>
            <h1>Prepara tu espacio profesional.</h1>
            <p>Este contexto mantiene tus datos aislados y personaliza las propuestas futuras.</p>
          </div>
        </div>
        <form className="onboarding-form" onSubmit={handleSubmit}>
          <label><span>Nombre del espacio</span><input defaultValue={`${viewer.user.name} · Leads`} name="workspaceName" required /></label>
          <label><span>Nombre visible</span><input defaultValue={viewer.user.name} name="displayName" required /></label>
          <label><span>Marca profesional</span><input name="brandName" placeholder="Ej. AM Digital Studio" required /></label>
          <label><span>Correo de contacto</span><input defaultValue={viewer.user.email} name="contactEmail" required type="email" /></label>
          <label className="form-field--wide"><span>Especialidades</span><input name="specialties" placeholder="React, WordPress, SEO Local" required /></label>
          <label className="form-field--wide"><span>Experiencia y enfoque</span><textarea minLength={20} name="experience" placeholder="Describe los servicios que puedes entregar de forma honesta…" required rows={5} /></label>
          {error ? <div className="form-error form-field--wide" role="alert">{error}</div> : null}
          <button className="primary-button form-field--wide" disabled={loading} type="submit">
            {loading ? <LoaderCircle className="spin" size={16} /> : <ArrowRight size={16} />}
            {loading ? 'Creando espacio…' : 'Entrar a Hunter Leads'}
          </button>
        </form>
      </section>
    </main>
  );
}

export function AuthFlow() {
  const { data: session, isPending, refetch } = authClient.useSession();
  const [viewer, setViewer] = useState<Viewer>();
  const [viewerLoading, setViewerLoading] = useState(false);
  const [viewerError, setViewerError] = useState(false);

  const refreshSession = async () => {
    await refetch();
  };

  useEffect(() => {
    if (!session?.user) {
      setViewer(undefined);
      return;
    }
    setViewerLoading(true);
    setViewerError(false);
    void getViewer()
      .then(setViewer)
      .catch(() => setViewerError(true))
      .finally(() => setViewerLoading(false));
  }, [session?.user.id]);

  if (isPending) return <LoadingScreen label="Comprobando sesión…" />;
  if (!session?.user) return <AuthScreen onAuthenticated={refreshSession} />;
  if (viewerLoading || !viewer) {
    return viewerError ? (
      <main className="auth-loading">
        <strong>No pudimos cargar tu espacio.</strong>
        <button className="secondary-button" onClick={() => window.location.reload()} type="button">Reintentar</button>
      </main>
    ) : <LoadingScreen label="Cargando tu espacio…" />;
  }
  if (!viewer.workspace || !viewer.profile) {
    return <OnboardingScreen onComplete={setViewer} viewer={viewer} />;
  }

  return (
    <App
      onSignOut={async () => {
        await authClient.signOut();
        setViewer(undefined);
        await refetch();
      }}
      onViewerChange={setViewer}
      viewer={viewer}
    />
  );
}
