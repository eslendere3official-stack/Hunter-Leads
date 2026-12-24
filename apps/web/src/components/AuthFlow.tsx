import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Check, LoaderCircle, Sparkles } from 'lucide-react';
import type { Viewer } from '@hunter-leads/shared';
import { authClient } from '../lib/auth-client';
import { getAuthConfig, getViewer } from '../lib/api';

// El mapa pesa: se descarga después de entrar.
const App = lazy(() => import('../App').then((module) => ({ default: module.App })));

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
            Elige un lugar en el mapa, descubre qué le falta a cada negocio y
            prepara una propuesta a su medida.
          </p>
        </div>
        <ul>
          <li><Check size={15} /> Tus datos solo los ves tú</li>
          <li><Check size={15} /> Cada negocio sigue donde lo dejaste</li>
          <li><Check size={15} /> Tú revisas cada mensaje antes de enviarlo</li>
        </ul>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <span className="eyebrow">Beta privada</span>
          <h2>{mode === 'login' ? 'Bienvenido de nuevo' : 'Crea tu cuenta'}</h2>
          <p>
            {mode === 'login'
              ? 'Continúa donde dejaste tu prospección.'
              : 'Solo necesitas tu nombre, tu correo y una contraseña.'}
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

  return (
    <Suspense fallback={<LoadingScreen label="Cargando el mapa…" />}>
      <App
        onSignOut={async () => {
          await authClient.signOut();
          setViewer(undefined);
          await refetch();
        }}
        onViewerChange={setViewer}
        viewer={viewer}
      />
    </Suspense>
  );
}
