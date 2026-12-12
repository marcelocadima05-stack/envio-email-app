import { useEffect, useState } from "react";
import axios from "axios";
import { Key, Send, CheckCircle2, Home as HomeIcon, Mail } from "lucide-react";
import { useAdminAuth, adminHeaders } from "../../context/AdminAuthContext";
import EmailSettingsCard from "./EmailSettingsCard";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const FONT = '"Averta","Mulish","Helvetica Neue",Helvetica,Arial,sans-serif';

function Card({ icon: Icon, title, subtitle, children }) {
  return (
    <div className="bg-white rounded-md shadow-sm p-6 mb-6">
      <div className="flex items-center gap-3 mb-1">
        <Icon size={20} style={{ color: "var(--tm-blue)" }} />
        <h2 className="font-bold" style={{ fontSize: "18px", color: "rgb(51,51,51)" }}>
          {title}
        </h2>
      </div>
      <p className="text-[13px] text-gray-600 mb-5">{subtitle}</p>
      {children}
    </div>
  );
}

function Label({ children }) {
  return <span className="text-[13px] font-bold text-gray-700 block mb-1.5">{children}</span>;
}

const TABS = [
  { id: "home", label: "Página Inicial", icon: HomeIcon },
  { id: "pix", label: "Chave PIX", icon: Key },
  { id: "telegram", label: "Telegram", icon: Send },
  { id: "email", label: "E-mail", icon: Mail },
];

const input =
  "w-full border border-gray-300 rounded-md px-3 py-2.5 text-[14px] focus:outline-none focus:border-[var(--tm-blue)]";

export default function AdminSettings() {
  const { token } = useAdminAuth();

  // PIX
  const [pixKey, setPixKey] = useState("");
  const [merchantName, setMerchantName] = useState("TICKETMASTER BRASIL");
  const [merchantCity, setMerchantCity] = useState("SAO PAULO");
  const [pixMsg, setPixMsg] = useState("");

  // Telegram
  const [botToken, setBotToken] = useState("");
  const [chatId, setChatId] = useState("");
  const [tgEnabled, setTgEnabled] = useState(true);
  const [tgMsg, setTgMsg] = useState("");
  const [testing, setTesting] = useState(false);

  // Home (página inicial)
  const [homeTitle, setHomeTitle] = useState("Rio Carnaval 2027");
  const [homeDate, setHomeDate] = useState("07, 08, 09 e 13 de Fevereiro de 2027");
  const [homeStatus, setHomeStatus] = useState("VENDAS ABERTAS");
  const [homeMsg, setHomeMsg] = useState("");

  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState(() => localStorage.getItem("admin_settings_tab") || "home");
  const changeTab = (id) => {
    setTab(id);
    localStorage.setItem("admin_settings_tab", id);
  };

  useEffect(() => {
    const h = adminHeaders(token);
    Promise.all([
      axios.get(`${API}/admin/payment`, { headers: h }).then((r) => r.data).catch(() => ({})),
      axios.get(`${API}/admin/telegram`, { headers: h }).then((r) => r.data).catch(() => ({})),
      axios.get(`${API}/admin/home`, { headers: h }).then((r) => r.data).catch(() => ({})),
    ])
      .then(([p, t, hm]) => {
        setPixKey(p.pix_key || "");
        setMerchantName(p.merchant_name || "TICKETMASTER BRASIL");
        setMerchantCity(p.merchant_city || "SAO PAULO");
        setBotToken(t.bot_token || "");
        setChatId(t.chat_id || "");
        setTgEnabled(t.enabled !== false); // default to enabled if missing
        if (hm.event_title) setHomeTitle(hm.event_title);
        if (hm.event_date) setHomeDate(hm.event_date);
        if (hm.status_text) setHomeStatus(hm.status_text);
      })
      .finally(() => setLoading(false));
  }, [token]);

  const savePix = async () => {
    setPixMsg("");
    await axios.post(
      `${API}/admin/payment`,
      { pix_key: pixKey.trim(), merchant_name: merchantName.trim() || "TICKETMASTER BRASIL", merchant_city: merchantCity.trim() || "SAO PAULO" },
      { headers: adminHeaders(token) }
    );
    setPixMsg("Chave PIX salva com sucesso.");
    setTimeout(() => setPixMsg(""), 3500);
  };

  const saveTg = async () => {
    setTgMsg("");
    await axios.post(
      `${API}/admin/telegram`,
      { bot_token: botToken.trim(), chat_id: chatId.trim(), enabled: tgEnabled },
      { headers: adminHeaders(token) }
    );
    setTgMsg("Configuração do Telegram salva.");
    setTimeout(() => setTgMsg(""), 3500);
  };

  // Toggle on/off: saves immediately so the admin doesn't have to click "Salvar".
  const toggleTgEnabled = async (next) => {
    setTgEnabled(next);
    setTgMsg("");
    try {
      await axios.post(
        `${API}/admin/telegram`,
        { bot_token: botToken.trim(), chat_id: chatId.trim(), enabled: next },
        { headers: adminHeaders(token) }
      );
      setTgMsg(next ? "✅ Notificações do Telegram ativadas." : "⛔ Notificações do Telegram pausadas.");
      setTimeout(() => setTgMsg(""), 3500);
    } catch (e) {
      // revert on failure
      setTgEnabled(!next);
      setTgMsg(`❌ ${e?.response?.data?.detail || "Falha ao salvar"}`);
    }
  };

  const testTg = async () => {
    setTesting(true);
    setTgMsg("");
    try {
      await axios.post(`${API}/admin/telegram/test`, {}, { headers: adminHeaders(token) });
      setTgMsg("✅ Mensagem de teste enviada. Confira seu Telegram.");
    } catch (e) {
      setTgMsg(`❌ ${e?.response?.data?.detail || "Falha ao enviar teste"}`);
    } finally {
      setTesting(false);
      setTimeout(() => setTgMsg(""), 6000);
    }
  };

  const saveHome = async () => {
    setHomeMsg("");
    await axios.post(
      `${API}/admin/home`,
      {
        event_title: homeTitle.trim() || "Rio Carnaval 2027",
        event_date: homeDate.trim() || "07, 08, 09 e 13 de Fevereiro de 2027",
        status_text: homeStatus.trim() || "VENDAS ABERTAS",
      },
      { headers: adminHeaders(token) }
    );
    setHomeMsg("Página inicial atualizada.");
    setTimeout(() => setHomeMsg(""), 3500);
  };

  return (
    <div className="px-3 py-4 md:px-8 md:py-8 max-w-[820px]" style={{ fontFamily: FONT }}>
      <h1 className="font-bold mb-6" style={{ fontSize: "24px", color: "rgb(51,51,51)" }}>
        Configurações
      </h1>

      {loading ? (
        <div className="h-40 bg-white rounded-md animate-pulse" />
      ) : (
        <>
          <div
            className="flex gap-1 mb-6 border-b border-gray-300 overflow-x-auto"
            role="tablist"
            data-testid="settings-tabs"
          >
            {TABS.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => changeTab(id)}
                  data-testid={`settings-tab-${id}`}
                  className="inline-flex items-center gap-2 whitespace-nowrap font-semibold text-[14px] px-4 py-3 -mb-px border-b-2 transition-colors"
                  style={{
                    borderColor: active ? "var(--tm-blue)" : "transparent",
                    color: active ? "var(--tm-blue)" : "rgb(90,90,90)",
                    background: "transparent",
                  }}
                >
                  <Icon size={16} /> {label}
                </button>
              );
            })}
          </div>

          {tab === "home" && (
          <Card
            icon={HomeIcon}
            title="Página Inicial"
            subtitle="Informações do evento exibidas na home e nas páginas internas."
          >
            <div className="mb-4">
              <Label>Título do evento</Label>
              <input
                type="text"
                value={homeTitle}
                onChange={(e) => setHomeTitle(e.target.value)}
                className={input}
                placeholder="Rio Carnaval 2027"
                data-testid="home-title-input"
              />
            </div>
            <div className="mb-4">
              <Label>Data do evento</Label>
              <input
                type="text"
                value={homeDate}
                onChange={(e) => setHomeDate(e.target.value)}
                className={input}
                placeholder="07, 08, 09 e 13 de Fevereiro de 2027"
                data-testid="home-date-input"
              />
            </div>
            <div className="mb-4">
              <Label>Status / chamada</Label>
              <input
                type="text"
                value={homeStatus}
                onChange={(e) => setHomeStatus(e.target.value)}
                className={input}
                placeholder="VENDAS ABERTAS"
                data-testid="home-status-input"
              />
            </div>
            <button
              type="button"
              onClick={saveHome}
              className="text-white font-semibold rounded-md"
              style={{ backgroundColor: "var(--tm-blue)", padding: "10px 20px", fontSize: "14px" }}
              data-testid="home-save"
            >
              Salvar Página Inicial
            </button>
            {homeMsg && (
              <span className="inline-flex items-center gap-1.5 ml-3 text-[13px] text-green-700">
                <CheckCircle2 size={14} /> {homeMsg}
              </span>
            )}
          </Card>
          )}

          {tab === "pix" && (
          <Card
            icon={Key}
            title="Chave PIX"
            subtitle="Chave PIX usada para gerar os códigos de pagamento exibidos aos clientes."
          >
            <div className="mb-4">
              <Label>Chave PIX (Aleatória, CPF, CNPJ, E-mail ou Telefone)</Label>
              <input
                type="text"
                value={pixKey}
                onChange={(e) => setPixKey(e.target.value)}
                className={input}
                placeholder="ex: 3a330cad-0e02-4588-96dc-b5d1f51b4138"
                data-testid="pix-key-input"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div>
                <Label>Nome do recebedor (até 25 caracteres)</Label>
                <input
                  type="text"
                  value={merchantName}
                  maxLength={25}
                  onChange={(e) => setMerchantName(e.target.value)}
                  className={input}
                  data-testid="pix-name-input"
                />
              </div>
              <div>
                <Label>Cidade (até 15 caracteres)</Label>
                <input
                  type="text"
                  value={merchantCity}
                  maxLength={15}
                  onChange={(e) => setMerchantCity(e.target.value)}
                  className={input}
                  data-testid="pix-city-input"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={savePix}
              className="text-white font-semibold rounded-md"
              style={{ backgroundColor: "var(--tm-blue)", padding: "10px 20px", fontSize: "14px" }}
              data-testid="pix-save"
            >
              Salvar Chave PIX
            </button>
            {pixMsg && (
              <span className="inline-flex items-center gap-1.5 ml-3 text-[13px] text-green-700">
                <CheckCircle2 size={14} /> {pixMsg}
              </span>
            )}
          </Card>
          )}

          {tab === "telegram" && (
          <Card
            icon={Send}
            title="Configuração do Telegram"
            subtitle="Configure o bot do Telegram para receber notificações em tempo real de novos pedidos."
          >
            {/* On/Off switch for notifications */}
            <div
              className="mb-5 flex items-center justify-between gap-3 p-3 rounded-md border"
              style={{ borderColor: tgEnabled ? "#bbf7d0" : "#fecaca", background: tgEnabled ? "#f0fdf4" : "#fef2f2" }}
              data-testid="tg-enabled-row"
            >
              <div>
                <div className="font-semibold text-[14px]" style={{ color: tgEnabled ? "#065f46" : "#991b1b" }}>
                  {tgEnabled ? "Notificações ativadas" : "Notificações pausadas"}
                </div>
                <div className="text-[12px] text-gray-600 mt-0.5">
                  {tgEnabled
                    ? "Novos pedidos e mudanças de status serão enviados ao Telegram."
                    : "Nenhuma mensagem será enviada ao Telegram enquanto estiver desativado."}
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={tgEnabled}
                onClick={() => toggleTgEnabled(!tgEnabled)}
                data-testid="tg-enabled-toggle"
                className="relative inline-flex shrink-0 rounded-full transition-colors"
                style={{
                  width: 48,
                  height: 26,
                  backgroundColor: tgEnabled ? "#16a34a" : "#9ca3af",
                  cursor: "pointer",
                  border: 0,
                  padding: 0,
                }}
              >
                <span
                  aria-hidden="true"
                  className="inline-block rounded-full bg-white shadow transition-transform"
                  style={{
                    width: 20,
                    height: 20,
                    transform: `translate(${tgEnabled ? 25 : 3}px, 3px)`,
                  }}
                />
              </button>
            </div>
            <div className="mb-4">
              <Label>Telegram Bot Token</Label>
              <input
                type="text"
                value={botToken}
                onChange={(e) => setBotToken(e.target.value)}
                className={input}
                placeholder="123456789:AAF-xxxxxxxxxxxxxxxxxxxxx"
                data-testid="tg-token-input"
              />
              <p className="text-[12px] text-gray-500 mt-1">
                Obtenha o token conversando com <b>@BotFather</b> no Telegram.
              </p>
            </div>
            <div className="mb-5">
              <Label>Chat ID (ou ID do grupo)</Label>
              <input
                type="text"
                value={chatId}
                onChange={(e) => setChatId(e.target.value)}
                className={input}
                placeholder="-1003742872851"
                data-testid="tg-chatid-input"
              />
              <p className="text-[12px] text-gray-500 mt-1">
                Adicione o bot ao grupo e envie /start. Para obter o ID do grupo, fale com <b>@getidsbot</b>.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={saveTg}
                className="text-white font-semibold rounded-md"
                style={{ backgroundColor: "var(--tm-blue)", padding: "10px 20px", fontSize: "14px" }}
                data-testid="tg-save"
              >
                Salvar Configurações
              </button>
              <button
                type="button"
                onClick={testTg}
                disabled={testing}
                className="font-semibold rounded-md disabled:opacity-60"
                style={{
                  backgroundColor: "#16a34a",
                  color: "#fff",
                  padding: "10px 20px",
                  fontSize: "14px",
                }}
                data-testid="tg-test"
              >
                {testing ? "Testando…" : "Testar conexão"}
              </button>
            </div>
            {tgMsg && <p className="mt-3 text-[13px] text-gray-700">{tgMsg}</p>}
          </Card>
          )}

          {tab === "email" && <EmailSettingsCard />}
        </>
      )}
    </div>
  );
}
