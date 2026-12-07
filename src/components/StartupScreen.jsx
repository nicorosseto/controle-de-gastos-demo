import { useEffect, useState } from "react";
import { Wallet, LockKeyhole } from "lucide-react";

export default function StartupScreen({ onRetry, message = "Conferindo seu acesso" }) {
  const [delayed, setDelayed] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDelayed(true), 15_000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <main className="startup" aria-labelledby="startup-title">
      <header className="startup-top">
        <div className="startup-brand"><Wallet aria-hidden="true" /><span>Controle de Gastos</span></div>
        <span className="startup-private"><LockKeyhole aria-hidden="true" />Acesso privado</span>
      </header>
      <div className="startup-shell">
        <section className="startup-intro">
          <p className="startup-eyebrow">CLAREZA PARA O SEU MÊS</p>
          <h1 id="startup-title">Um momento.<br /><span>Seu espaço já vai abrir.</span></h1>
          <p className="startup-description">Organize o mês.<br />Planeje com calma.</p>
          <div className="startup-status" role="status" aria-live="polite">
            <span className="startup-indicator" aria-hidden="true" />
            <div><p>{message}</p><p>{delayed ? "Está demorando um pouco. Você pode tentar novamente." : "Só um instante para continuar."}</p></div>
          </div>
          {delayed && onRetry && <div className="startup-recovery"><button className="startup-retry" onClick={onRetry}>Tentar novamente</button></div>}
        </section>
        <div className="startup-visual" aria-hidden="true">
          <div className="startup-orbit startup-orbit-outer" /><div className="startup-orbit startup-orbit-inner" />
          <div className="startup-wallet"><svg viewBox="0 0 120 120" fill="none"><rect x="17" y="30" width="82" height="65" rx="16" fill="#153d32" /><path d="M24 35v-6a9 9 0 0 1 9-9h53v15" stroke="#153d32" strokeWidth="5" strokeLinejoin="round" /><path d="M18 43h80" stroke="#356456" strokeWidth="2" /><rect x="72" y="54" width="34" height="23" rx="7" fill="#b8d9cd" /><circle cx="84" cy="65.5" r="3" fill="#153d32" /></svg></div>
          <div className="startup-spark startup-spark-one" /><div className="startup-spark startup-spark-two" />
          <div className="startup-note"><span className="startup-note-mark"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M6 18 18 6M6 6h12v12" /></svg></span><p>Mais clareza.<br /><strong>Mais tranquilidade.</strong></p></div>
          <div className="startup-chart"><i /><i /><i /><i /><i /><i /></div>
        </div>
      </div>
      <footer className="startup-footer"><span>Seu acesso continua protegido.</span><span>Um mês de cada vez.</span></footer>
    </main>
  );
}
