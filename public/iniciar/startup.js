const appUrl = new URL("../#/entrar", location.href).href;
const healthUrl = new URL("../health.json", location.href).href;
const screen = document.querySelector(".startup");
const title = document.querySelector("#startup-status-title");
const detail = document.querySelector("#startup-status-detail");
const recovery = document.querySelector("#startup-recovery");
let generation = 0;
let retryTimer;
let hintTimer;
let request;
function stop() {
  generation++;
  clearTimeout(retryTimer);
  clearTimeout(hintTimer);
  request?.abort();
}
function start() {
  stop();
  const current = generation;
  const deadline = performance.now() + 120_000;
  screen.dataset.state = "loading";
  title.textContent = "Preparando seu acesso";
  detail.textContent = "Estamos conectando ao aplicativo.";
  recovery.hidden = true;
  hintTimer = setTimeout(() => {
    detail.textContent = "A primeira abertura pode demorar um pouco. Pode aguardar aqui.";
  }, 15_000);
  function unavailable() {
    stop();
    screen.dataset.state = "error";
    title.textContent = "Ainda não foi possível conectar";
    detail.textContent = navigator.onLine
      ? "A espera demorou mais que o previsto. Tente novamente para continuar."
      : "Você está sem conexão. Reconecte e tente novamente.";
    recovery.hidden = false;
  }
  async function check() {
    if (current !== generation) return;
    const remaining = deadline - performance.now();
    if (remaining <= 0) return unavailable();
    const controller = new AbortController();
    request = controller;
    const timeout = setTimeout(() => controller.abort(), Math.min(10_000, remaining));
    let ready = false;
    try {
      const response = await fetch(healthUrl, {
        credentials: "omit",
        cache: "no-store",
        signal: controller.signal,
      });
      if (response.ok && response.headers.get("content-type")?.includes("application/json")) {
        const data = await response.json();
        ready = data.ok === true;
      }
    } catch {
      // A sleeping service, a timeout, or an offline network must never imply readiness.
    } finally {
      clearTimeout(timeout);
    }
    if (current !== generation) return;
    if (ready) {
      stop();
      title.textContent = "Tudo pronto para continuar";
      detail.textContent = "Abrindo seu acesso…";
      window.location.replace(appUrl);
      return;
    }
    if (performance.now() >= deadline) return unavailable();
    retryTimer = setTimeout(check, 3000);
  }
  check();
}
document.querySelector("#startup-retry").addEventListener("click", start);
window.addEventListener("pagehide", stop);
start();
