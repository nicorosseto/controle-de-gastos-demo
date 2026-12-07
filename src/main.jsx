import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import PrivateApp from "./PrivateApp.jsx";
import { apiRequest } from "./api.js";
import { consumeResetNotice, resetPortfolio, signIn } from "./portfolio/api.js";
import { path, route, replace, defaultMonth } from "./portfolio/routes.js";
import "./styles.css";

function pageKind() {
  const pathname = path();
  return pathname.startsWith("/previa") ? "preview" : "daily";
}

function Portfolio() {
  const [kind, setKind] = useState(pageKind);
  const [message, setMessage] = useState("");
  const resetDialog = useRef(null);
  useEffect(() => {
    if (consumeResetNotice()) setMessage("Demonstração reiniciada. Os dados fictícios iniciais foram restaurados.");
  }, []);
  useEffect(() => {
    const update = () => {
      if (!location.hash || location.hash.startsWith("#/")) setKind(pageKind());
    };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  async function downloadCsv() {
    try {
      const csv = await apiRequest("/api/export.csv");
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = "lancamentos-ficticios.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage("CSV fictício preparado.");
    } catch (failure) { setMessage(failure.message); }
  }
  return <>
    <nav className="portfolio-tools" aria-label="Recursos do portfólio">
      <strong>Portfólio · dados fictícios</strong>
      <a href={route(`/mes/${defaultMonth}`)}>Painel</a>
      <button type="button" onClick={downloadCsv}>Baixar CSV</button>
      <button type="button" onClick={() => resetDialog.current.showModal()}>Reiniciar demonstração</button>
      {message && <span role="status">{message}</span>}
    </nav>
    <dialog ref={resetDialog} className="portfolio-reset" aria-labelledby="portfolio-reset-title" aria-describedby="portfolio-reset-description">
      <h2 id="portfolio-reset-title">Reiniciar demonstração?</h2>
      <p id="portfolio-reset-description">Suas alterações de teste serão apagadas e os lançamentos fictícios iniciais serão restaurados.</p>
      <div className="portfolio-reset-actions">
        <button type="button" className="secondary" onClick={() => resetDialog.current.close()}>Cancelar</button>
        <button type="button" className="primary" onClick={resetPortfolio}>Reiniciar</button>
      </div>
    </dialog>
    {kind === "preview" ? <App key={kind} /> : <PrivateApp key={kind} />}
  </>;
}

if (["/", "/importar", "/historico"].includes(path())) {
  signIn(false);
  replace(`/mes/${defaultMonth}`);
}
createRoot(document.getElementById("root")).render(<React.StrictMode><Portfolio /></React.StrictMode>);

if ("serviceWorker" in navigator) void navigator.serviceWorker.register("./sw.js").catch(() => {});
