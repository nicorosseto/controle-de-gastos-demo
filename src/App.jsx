import { path as currentPath, push } from "./portfolio/routes.js";
import MonthEvolution from "./components/MonthEvolution.jsx";
import { readAccountIcon, saveAccountIcon } from "./account-icons.js";
import EntryComposer from "./components/EntryComposer.jsx";
import { readDraft, clearDraft } from "./draft.js";
import MonthCopy from "./components/MonthCopy.jsx";
import MonthDelete from "./components/MonthDelete.jsx";
import TransferGroupForm from "./components/TransferGroupForm.jsx";
import { apiRequest } from "./api.js";
import { retractEntryComposer } from "./components/entry-composer-motion.js";
import EntryList from "./components/EntryList.jsx";
import { useEffect, useRef, useState } from "react";
import {
  Wallet,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Search,
  SlidersHorizontal,
} from "lucide-react";
import {
  loadPreview,
  monthLabel,
  PERIOD,
  previewMonth,
  shiftMonth,
  types,
} from "./preview/fixtures.js";
import { summarize } from "./preview/summary.js";
import EntryForm from "./components/EntryForm.jsx";
import StartupScreen from "./components/StartupScreen.jsx";
import MonthPanel, { MonthSummary } from "./components/MonthPanel.jsx";
import { overdue, validPeriod } from "./domain/ledger.js";

function readLocation() {
  const match = currentPath().match(
    /^(?:\/previa)?\/mes\/(\d{4}-(?:0[1-9]|1[0-2]))(\/(?:lancamentos|evolucao))?$/,
  );
  return { period: match?.[1] || PERIOD, page: match?.[2] === "/evolucao" ? "evolution" : match?.[2] ? "list" : "panel" };
}
export default function App({ backend, onExpired }) {
  const [location, setLocation] = useState(readLocation);
  const [scenario, setScenario] = useState("sobra");
  const [data, setData] = useState([]);
  const [reference, setReference] = useState("");
  const [repasses, setRepasses] = useState([]);
  const [transferId, setTransferId] = useState();
  const [categories, setCategories] = useState([]);
  const [storageWarnings, setStorageWarnings] = useState([]);
  const [savedDraft] = useState(() => readDraft(backend?.subject));
  const [iconChoices, setIconChoices] = useState({});
  const changing = useRef(new Set());
  const [changingEntries, setChangingEntries] = useState(() => new Set());
  const [editing, setEditing] = useState(savedDraft?.baseEntry || null);
  const [composer, setComposer] = useState(() => {
    if (!savedDraft?.fields || savedDraft.baseEntry) return null;
    const { type } = savedDraft.fields;
    const period = savedDraft.fields.period?.split("/").reverse().join("-");
    if (!types[type] || !validPeriod(period)) return null;
    return { type: type === "salario" ? "reserva" : type, period };
  });
  const [loading, setLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [action, setAction] = useState(null);
  const actionKind = action?.kind;
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [type, setType] = useState("");
  const [category, setCategory] = useState("");
  const [offline, setOffline] = useState(!navigator.onLine);
  const [notice, setNotice] = useState("");
  const [noticeKind, setNoticeKind] = useState("success");
  const { period, page } = location;
  const inlineType = page === "panel" && composer?.period === period ? composer.type : null;
  const writeDisabled = backend?.writeEnabled === false;
  function openAction(kind, event, originId = event.currentTarget.id) {
    setAction({ kind, originId });
  }
  async function closeAction() {
    await retractEntryComposer(action.originId);
    setAction(null);
    document.getElementById(action.originId)?.focus();
  }
  useEffect(() => {
    const pop = () => {
      if (window.location.hash && !window.location.hash.startsWith("#/")) return;
      const next = readLocation();
      if (next.period !== period) setLoading(true);
      setLocation(next);
    };
    window.addEventListener("popstate", pop);
    window.addEventListener("hashchange", pop);
    return () => {
      window.removeEventListener("popstate", pop);
      window.removeEventListener("hashchange", pop);
    };
  }, [period]);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  const showMonth = page !== "evolution";
  useEffect(() => {
    if (!showMonth) return;
    let cancelled = false;
    (backend ? apiRequest(`/api/month/${period}`) : loadPreview(scenario, period))
      .then((items) => {
        if (!cancelled) {
          setError("");
          setData(backend ? items.entries : items);
          if (backend) {
            setCategories(items.categories);
            setReference(items.periods?.find((row) => row.id === period)?.reference || "");
            setRepasses(items.repasses || []);
          }
          setStorageWarnings(backend ? items.storageWarnings || [] : []);
          setLoading(false);
          setInitialized(true);
        }
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e.message);
          if (e.status === 401) onExpired?.();
          setLoading(false);
          setInitialized(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [scenario, reload, period, showMonth, backend, onExpired]);
  function navigate(nextPage, nextPeriod = period) {
    if (inlineType && (nextPage !== page || nextPeriod !== period)) {
      setNoticeKind("warning");
      setNotice("Salve ou cancele a linha aberta antes de mudar de tela ou mês.");
      return;
    }
    const path = `${backend ? "" : "/previa"}/mes/${nextPeriod}${nextPage === "list" ? "/lancamentos" : nextPage === "evolution" ? "/evolucao" : ""}`;
    if (nextPeriod !== period) setLoading(true);
    push(path);
    setLocation({ page: nextPage, period: nextPeriod });
    setNotice("");
  }
  function changeScenario(value) {
    setLoading(true);
    setError("");
    setScenario(value);
    setNotice("");
  }
  function retry() {
    setLoading(true);
    setError("");
    setScenario("sobra");
    setReload((x) => x + 1);
  }
  function clearFilters() {
    setSearch("");
    setStatus("");
    setType("");
    setCategory("");
  }
  async function finishMonthChange(message) {
    await closeAction();
    setLoading(true);
    setReload((value) => value + 1);
    clearFilters();
    setNoticeKind("success");
    setNotice(message);
  }
  const summary = summarize(data, period);
  const monthItems = data.filter((item) => item.period === period);
  const filtered = monthItems
    .filter(
      (item) =>
        item.description
          .toLocaleLowerCase("pt-BR")
          .includes(search.toLocaleLowerCase("pt-BR")) &&
        (!status || item.status === status) &&
        (!type || item.type === type) &&
        (!category || item.category === category),
    )
    .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
  const demoMonth = backend || scenario === "vazio" ? null : previewMonth(period);
  const consumptionReference = backend ? reference : demoMonth?.reference;
  function openPending() {
    if (inlineType) return navigate("list");
    clearFilters();
    setStatus("Pendente");
    navigate("list");
  }
  async function changeEntry(item, method) {
    if (writeDisabled || changing.current.has(item.id)) return;
    changing.current.add(item.id);
    setChangingEntries(new Set(changing.current));
    try {
      const income = ["salario", "reserva"].includes(item.type);
      const complete = ["Pago", "Recebido"].includes(item.status);
      const status = income
        ? complete ? "Previsto" : "Recebido"
        : complete ? "Pendente" : "Pago";
      const updated = await apiRequest(`/api/entries/${item.id}`, {
        method,
        body: method === "DELETE" ? { version: item.version } : { ...item, status, isInvoice: undefined },
        key: crypto.randomUUID(),
        csrf: backend.csrf,
      });
      if (method === "PUT" && updated.id === item.id) {
        setData((entries) => entries.map((entry) => entry.id === item.id
          ? { ...entry, ...updated, overdue: overdue(updated) }
          : entry));
      }
      setReload((value) => value + 1);
    } catch (failure) {
      setNoticeKind("error");
      setNotice(failure.message);
      if (failure.status === 401) onExpired?.();
    } finally {
      changing.current.delete(item.id);
      setChangingEntries(new Set(changing.current));
    }
  }
  const entryActions = backend ? {
    changingEntries,
    writeDisabled,
    onEdit: (item) => {
      setEditing(item);
      setNotice("");
    },
    onToggle: (item) => changeEntry(item, "PUT"),
    onDelete: (item) => {
      if (window.confirm(`Excluir “${item.description}”? O item deixará de compor os totais.`))
        return changeEntry(item, "DELETE");
    },
  } : {};
  async function logout() {
    try {
      await apiRequest("/api/logout", { method: "POST", csrf: backend.csrf });
      onExpired?.("Sessão encerrada.");
    } catch (failure) {
      if (failure.status === 401) onExpired?.();
      else {
        setNoticeKind("error");
        setNotice(failure.message);
      }
    }
  }
  async function closeComposer() {
    await retractEntryComposer(`add-entry-${inlineType}`);
    clearDraft(backend?.subject);
    setComposer(null);
  }
  function recordIcon(id, icon) {
    if (icon === null) return;
    saveAccountIcon(backend?.subject, id, icon);
    setIconChoices((choices) => ({ ...choices, [id]: icon }));
  }
  async function closeEditing() {
    const originId = `edit-entry-${editing.id}`;
    await retractEntryComposer(originId);
    clearDraft(backend?.subject);
    setEditing(null);
    document.getElementById(originId)?.focus();
  }
  async function saveEditing(item, key, icon) {
    try {
      await apiRequest(`/api/entries/${editing.id}`, {
        method: "PUT", body: item, key, csrf: backend.csrf,
      });
    } catch (failure) {
      if (failure.status === 401) onExpired?.();
      throw failure;
    }
    recordIcon(editing.id, icon);
    await closeEditing();
    setReload((value) => value + 1);
    if (item.period !== period) navigate(page, item.period);
    setNoticeKind("success");
    setNotice("Lançamento gravado e confirmado.");
  }
  async function saveInline(item, key, icon) {
    let saved;
    if (backend) {
      try {
        const entry = await apiRequest("/api/entries", {
          method: "POST", body: item, key, csrf: backend.csrf,
        });
        const category = categories.find(({ id }) => id === entry.categoryId)?.name || "Sem categoria";
        saved = { ...entry, category };
      } catch (failure) {
        if (failure.status === 401) onExpired?.();
        throw failure;
      }
    } else {
      saved = { ...item, id: crypto.randomUUID() };
    }
    recordIcon(saved.id, icon);
    await closeComposer();
    setData((items) => items.some(({ id }) => id === saved.id) ? items : [...items, saved]);
    if (backend) setReload((value) => value + 1);
    setNoticeKind("success");
    setNotice(backend ? "Lançamento gravado e confirmado." : "Lançamento adicionado à demonstração.");
  }
  const activeFilters = [search, status, type && types[type], category].filter(
    Boolean,
  );
  if (page === "evolution")
    return <MonthEvolution key={period} backend={backend} onExpired={onExpired} period={period} onBack={() => navigate("panel")} onPeriodChange={(month) => navigate("evolution", month)} />;
  if (backend && loading && !initialized)
    return <StartupScreen key={reload} message="Preparando seu mês" onRetry={retry} />;
  const monthActions = backend && !loading && !error && (
    <div className="month-actions">
      <button className="secondary" disabled={!!inlineType} id="open-copy"
        onClick={(event) => openAction("copy", event)}>Copiar mês anterior</button>
      <button className="secondary" type="button" id="manage-month" popoverTarget="manage-month-actions"
        disabled={!!inlineType || writeDisabled || !monthItems.length}>Gerenciar <ChevronDown size={15} aria-hidden="true" /></button>
      <div id="manage-month-actions" popover="auto" className="month-actions-menu" aria-label="Gerenciar lançamentos">
        {[
          ["delete-selected", "Excluir lançamentos"],
          ["delete-all", "Limpar lançamentos do mês"],
        ].map(([kind, label]) => <button type="button" key={kind} className="secondary" id={`open-${kind}`}
          onClick={(event) => {
            event.currentTarget.parentElement.hidePopover();
            openAction(kind, event, "manage-month");
          }}>{label}</button>)}
      </div>
    </div>
  );
  return (
    <div className="p26-panel">
      <a href="#conteudo" className="skip-link">
        Pular para conteúdo
      </a>
      <div className="app-shell daily-shell">
        <main id="conteudo">
          <div className="period-toolbar panel-period">
            <div className="period-heading">
              <div className="panel-heading-label">
                <h1>{page === "panel" ? "Painel do mês" : "Lançamentos"}</h1>
                {!backend && <span>· Dados fictícios</span>}
              </div>
              <h2 className="period-title">{monthLabel(period)}</h2>
              {!loading && !error && validPeriod(consumptionReference) && (
                <p className="panel-reference">Referência de consumo · {monthLabel(consumptionReference)}</p>
              )}
            </div>
            <div className="panel-period-controls">
              <div className="month-switch">
                <button
                  className="icon-button"
                  aria-label="Mês anterior"
                  onClick={() => navigate(page, shiftMonth(period, -1))}
                >
                  <ChevronLeft size={18} />
                </button>
                <label htmlFor="selected-month" className="sr-only">Mês de pagamento</label>
                <select
                  id="selected-month"
                  value={period}
                  onChange={(event) => navigate(page, event.target.value)}
                >
                  {Array.from({ length: 25 }, (_, i) =>
                    shiftMonth(period, i - 12),
                  ).map((value) => (
                    <option key={value} value={value}>
                      {monthLabel(value)}
                    </option>
                  ))}
                </select>
                <button
                  className="icon-button"
                  aria-label="Próximo mês"
                  onClick={() => navigate(page, shiftMonth(period, 1))}
                >
                  <ChevronRight size={18} />
                </button>
              </div>
              {backend && <button type="button" className="logout-button" onClick={logout}>Sair</button>}
              {page === "panel" && <button type="button" className="secondary"
                disabled={!!inlineType} onClick={() => navigate("evolution")}>Evolução mensal</button>}
              {page === "list" && <button type="button" className="secondary" onClick={() => navigate("panel")}>Voltar ao painel</button>}
              {monthActions}
            </div>
          </div>
          {!backend && (
            <aside
              className="demo-controls"
              aria-label="Controles da demonstração"
            >
              <span>
                <strong>Explore a prévia</strong>
                <small>Sem login e sem conexão com planilhas.</small>
              </span>
              <label>
                Cenário
                <select
                  value={scenario}
                  disabled={!!inlineType}
                  onChange={(e) => changeScenario(e.target.value)}
                >
                  <option value="sobra">Mês com sobra</option>
                  <option value="falta">Mês com falta</option>
                  <option value="vazio">Sem lançamentos</option>
                  <option value="erro">Erro de carregamento</option>
                </select>
              </label>
            </aside>
          )}
          {offline && (
            <p role="status" className="notice warning">
              {backend
                ? "Sem conexão. Reconecte para atualizar os lançamentos ou salvar alterações."
                : "Sem conexão. A prévia continua visível; nenhuma gravação será confirmada."}
            </p>
          )}
          {notice && (
            <p
              role={noticeKind === "error" ? "alert" : "status"}
              className={`notice ${noticeKind}`}
            >
              {notice}
            </p>
          )}
          {!loading && !error && storageWarnings.map((warning) => <p role="status" className="notice warning" key={warning}>{warning}</p>)}
          {loading ? (
            <div className="empty" role="status">
              {backend ? "Carregando o mês…" : "Carregando a demonstração…"}
            </div>
          ) : error ? (
            <div role="alert" className="empty">
              <h2>Não foi possível abrir o mês</h2>
              <p>{error}</p>
              <button className="primary" onClick={retry}>
                Tentar novamente
              </button>
              {backend?.canInitialize && (
                <button
                  className="secondary"
                  onClick={async () => {
                    if (
                      !window.confirm(
                        `Preparar as abas da planilha ${backend.initializationTarget || "de homologação"}? A planilha deve estar vazia. Isso cria somente a estrutura, sem importar lançamentos.`,
                      )
                    )
                      return;
                    try {
                      await apiRequest("/api/setup", {
                        method: "POST",
                        csrf: backend.csrf,
                      });
                      retry();
                    } catch (e) {
                      setError(e.message);
                    }
                  }}
                >
                  Preparar planilha {backend.initializationTarget || "de homologação"}
                </button>
              )}
            </div>
          ) : page === "panel" ? (
            <MonthPanel
              key={`panel:${period}`}
              period={period}
              subject={backend?.subject}
              iconChoices={iconChoices}
              summary={summary}
              entries={monthItems}
              repasses={backend ? repasses : demoMonth?.repasses || []}
              onManageTransfer={backend && ((id, event) => {
                setTransferId(id);
                openAction("transfer", event);
              })}
              writeDisabled={writeDisabled}
              entryActions={entryActions}
              onPending={openPending}
              inlineType={inlineType}
              onStart={(type) => {
                if (composer && composer.period !== period && !window.confirm("Descartar o rascunho do outro mês e abrir um novo formulário?")) return;
                clearDraft(backend?.subject);
                setNotice("");
                setComposer({ type, period });
              }}
              inlineForm={inlineType && (
                <EntryForm
                  period={period}
                  offline={offline}
                  real={!!backend}
                  subject={backend?.subject}
                  categories={categories}
                  inlineType={inlineType}
                  writeDisabled={writeDisabled}
                  onAdd={saveInline}
                  onCancel={closeComposer}
                />
              )}
            />
          ) : (
            <>
              <div className="month-panel">
                <MonthSummary summary={summary} onPending={openPending} />
              </div>
              <section className="records">
                <div className="section-heading">
                  <div>
                    <h2>Todos os lançamentos</h2>
                    <p className="muted">
                      Os filtros alteram a lista; os totais acima continuam sendo do mês.
                    </p>
                  </div>
                  <span className="count">{filtered.length} registros</span>
                </div>
                <div className="search-row">
                  <label className="search">
                    <Search size={18} />
                    <input
                      aria-label="Buscar por descrição"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Buscar por descrição"
                    />
                  </label>
                  <button
                    className="secondary"
                    id="open-filters" onClick={(event) => openAction("filters", event)}
                  >
                    <SlidersHorizontal size={17} />
                    Filtros
                  </button>
                </div>
                {activeFilters.length > 0 && (
                  <div className="filter-chips">
                    {activeFilters.map((value) => (
                      <span key={value}>{value}</span>
                    ))}
                    <button className="text-button" onClick={clearFilters}>
                      Limpar filtros
                    </button>
                  </div>
                )}
                {filtered.length ? (
                  <EntryList items={filtered} subject={backend?.subject} iconChoices={iconChoices} {...entryActions} />
                ) : (
                  <div className="empty">
                    <Wallet size={28} />
                    <h3>
                      {activeFilters.length
                        ? "Nenhum resultado para esses filtros"
                        : "Nenhum lançamento neste recorte"}
                    </h3>
                    {activeFilters.length > 0 && (
                      <button type="button" className="secondary" onClick={clearFilters}>Limpar filtros</button>
                    )}
                  </div>
                )}
              </section>
            </>
          )}
        </main>
      </div>
      {editing && <EntryComposer originId={`edit-entry-${editing.id}`} title="Editar lançamento">
        <EntryForm
          key={editing.id}
          period={period}
          offline={offline}
          real={!!backend}
          subject={backend?.subject}
          entry={editing}
          categories={categories}
          writeDisabled={writeDisabled}
          iconChoice={iconChoices[editing.id] ?? readAccountIcon(backend?.subject, editing.id)}
          onAdd={saveEditing}
          onCancel={closeEditing}
        />
      </EntryComposer>}
      {action && (
        <EntryComposer
          originId={action.originId}
          title={
            actionKind === "copy"
              ? "Copiar mês anterior"
                : actionKind === "delete-all"
                  ? "Limpar lançamentos do mês"
                  : actionKind === "delete-selected"
                    ? "Excluir lançamentos"
                : actionKind === "transfer"
                  ? transferId ? "Editar grupo de transferência" : "Novo grupo de transferência"
                  : "Filtrar lançamentos"
          }
          onClose={closeAction}
        >
          {actionKind === "copy" ? (
            <MonthCopy key={period} period={period} backend={backend} onExpired={onExpired}
              onCopied={() => finishMonthChange("Lançamentos copiados e confirmados no mês selecionado.")} />
          ) : ["delete-selected", "delete-all"].includes(actionKind) ? (
            <MonthDelete key={period} period={period} mode={actionKind === "delete-all" ? "all" : "selected"}
              backend={backend} onExpired={onExpired} onCancel={closeAction}
              onDeleted={({ count }) => finishMonthChange(`Exclusão concluída. Lançamentos apagados: ${count}.`)} />
          ) : actionKind === "transfer" ? (
            <TransferGroupForm key={`${period}:${transferId || "novo"}`} period={period} groupId={transferId} backend={backend}
              onExpired={onExpired} onCancel={closeAction}
              onSaved={(result) => finishMonthChange(result.kind === "repasse-delete"
                ? "Grupo excluído. As despesas continuam no mês."
                : "Grupo salvo. Os totais do mês continuam iguais.")} />
          ) : (
            <div className="entry-form">
              <label>
                Tipo
                <select value={type} onChange={(e) => setType(e.target.value)}>
                  <option value="">Todos</option>
                  {Object.entries(types).map(([key, value]) => (
                    <option key={key} value={key}>
                      {value}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Categoria
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                >
                  <option value="">Todas</option>
                  {[...new Set(monthItems.map((item) => item.category))].map(
                    (value) => (
                      <option key={value}>{value}</option>
                    ),
                  )}
                </select>
              </label>
              <label>
                Situação
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                >
                  <option value="">Todas</option>
                  {["Pendente", "Pago", "Previsto", "Recebido"].map((value) => (
                    <option key={value}>{value}</option>
                  ))}
                </select>
              </label>
              <button className="primary" onClick={closeAction}>
                Ver {filtered.length} registros
              </button>
              <button className="secondary" onClick={clearFilters}>
                Limpar filtros
              </button>
            </div>
          )}
        </EntryComposer>
      )}
    </div>
  );
}
