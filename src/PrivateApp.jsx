import { useEffect, useState, useCallback } from "react";
import { Wallet } from "lucide-react";
import App from "./App.jsx";
import { apiRequest } from "./api.js";
import { defaultMonth, path, replace, route } from "./portfolio/routes.js";
import { signIn } from "./portfolio/api.js";
import StartupScreen from "./components/StartupScreen.jsx";
const accessDeniedMessage =
  "Acesso negado ou login cancelado. Use somente a conta autorizada.";
export default function PrivateApp() {
  const [session, setSession] = useState(null),
    [setupPending, setSetupPending] = useState(false),
    [canRememberDevice, setCanRememberDevice] = useState(false),
    [rememberDevice, setRememberDevice] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    const loginError = new URLSearchParams(location.hash.split("?")[1]).get("erro");
    apiRequest("/api/config")
      .then((config) => {
        if (active) setCanRememberDevice(config.canRememberDevice === true);
        if (!config.loginConfigured) {
          if (active) {
            setSetupPending(true);
            setLoading(false);
          }
          return null;
        }
        return apiRequest("/api/session");
      })
      .then((data) => {
        if (active && data) {
          setSession(data);
          setLoading(false);
          if (!path().startsWith("/mes/"))
            replace(
              (sessionStorage.getItem("cg_return")?.startsWith("/mes/") ? sessionStorage.getItem("cg_return") : null) ||
                `/mes/${defaultMonth}`,
            );
        }
      })
      .catch((e) => {
        if (active) {
          if (path().startsWith("/mes/"))
            sessionStorage.setItem("cg_return", path());
          if (e.status === 401)
            replace("/entrar");
          setError(
            e.status === 401
              ? loginError === "acesso"
                ? accessDeniedMessage
                : loginError === "lembrar"
                  ? "Não foi possível lembrar este aparelho. Você pode entrar com a opção desmarcada."
                  : ""
              : "Não foi possível verificar a sessão. Tente novamente.",
          );
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  const expired = useCallback(
    (message = "Sua sessão expirou. Entre novamente.") => {
      if (path().startsWith("/mes/"))
        sessionStorage.setItem("cg_return", path());
      replace("/entrar");
      setSession(null);
      setRememberDevice(false);
      setError(message);
    },
    [],
  );
  if (loading)
    return (
      <StartupScreen key={attempt} onRetry={() => setAttempt((value) => value + 1)} />
    );
  if (session) {
    return <App backend={session} onExpired={expired} />;
  }

  return (
    <main className="login-page">
      <Wallet size={38} />
      <h1>Controle de Gastos</h1>
      <p>Seu mês financeiro, em um lugar privado.</p>
      {(error || location.hash.includes("erro=")) && (
        <p className="notice error" role="alert">
          {error || accessDeniedMessage}
        </p>
      )}
      {setupPending ? (
        <p role="status" className="notice warning">
          Servidor em configuração. Login e acesso financeiro ainda não estão
          habilitados.
        </p>
      ) : (
        <>
          {canRememberDevice && (
            <label className="remember-device">
              <input type="checkbox" checked={rememberDevice} onChange={(e) => setRememberDevice(e.target.checked)} />
              <span>Lembrar este aparelho <small>Entre novamente após 7 dias sem uso.</small></span>
            </label>
          )}
          <button type="button" className="primary" onClick={() => {
            signIn(rememberDevice);
            setLoading(true);
            setAttempt((count) => count + 1);
          }}>Entrar com conta fictícia</button>
        </>
      )}
      <button
        className="secondary"
        onClick={() => {
          setLoading(true);
          setAttempt((x) => x + 1);
        }}
      >
        Tentar verificar sessão novamente
      </button>
      <a className="text-button" href={route("/previa/mes/2026-11")}>
        Conhecer a demonstração fictícia
      </a>
      <p className="muted">
        Sessão simulada. Todos os registros são fictícios e ficam neste navegador.
      </p>
    </main>
  );
}
