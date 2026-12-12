import { useEffect, useState } from "react";
import axios from "axios";
import { Mail } from "lucide-react";
import { useAdminAuth, adminHeaders } from "../../context/AdminAuthContext";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const input =
  "w-full border border-gray-300 rounded-md px-3 py-2.5 text-[14px] focus:outline-none focus:border-[var(--tm-blue)]";

function Label({ children }) {
  return <span className="text-[13px] font-bold text-gray-700 block mb-1.5">{children}</span>;
}

export default function EmailSettingsCard() {
  const { token } = useAdminAuth();
  const [provider, setProvider] = useState("emergent");
  const [apiKey, setApiKey] = useState("");
  const [fromEmail, setFromEmail] = useState("");
  const [fromName, setFromName] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [defaultName, setDefaultName] = useState("");
  const [testTo, setTestTo] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [autoOn, setAutoOn] = useState(true);

  useEffect(() => {
    axios
      .get(`${API}/admin/email`, { headers: adminHeaders(token) })
      .then((r) => {
        const d = r.data;
        setProvider(d.provider || "emergent");
        setApiKey(d.resend_api_key_masked || "");
        setFromEmail(d.from_email || "");
        setFromName(d.from_name || "");
        setReplyTo(d.reply_to || "");
        setDefaultName(d.default_from_name || "");
        setAutoOn(d.auto_reminder_enabled !== false);
      })
      .catch(() => {});
  }, [token]);

  const save = async () => {
    setMsg("");
    try {
      await axios.post(
        `${API}/admin/email`,
        { provider, resend_api_key: apiKey.trim(), from_email: fromEmail, from_name: fromName, reply_to: replyTo },
        { headers: adminHeaders(token) }
      );
      setMsg("✅ Configuração de e-mail salva. Já vale para os próximos envios.");
      return true;
    } catch (e) {
      setMsg(`❌ ${e?.response?.data?.detail || "Falha ao salvar"}`);
      return false;
    }
  };

  const test = async () => {
    setBusy(true);
    setMsg("");
    try {
      if (!(await save())) return;
      const r = await axios.post(`${API}/admin/email/test`, { to: testTo.trim() }, { headers: adminHeaders(token) });
      setMsg(`✅ E-mail de teste enviado via ${r.data.via}. Confira a caixa de entrada.`);
    } catch (e) {
      const d = e?.response?.data?.detail;
      setMsg(`❌ ${typeof d === "string" ? d : "Informe um e-mail válido para o teste"}`);
    } finally {
      setBusy(false);
    }
  };

  const isResend = provider === "resend";

  const toggleAuto = async () => {
    const next = !autoOn;
    setAutoOn(next);
    try {
      await axios.post(`${API}/admin/email/auto-reminder`, { enabled: next }, { headers: adminHeaders(token) });
    } catch (e) {
      setAutoOn(!next);
      setMsg("Não foi possível alterar o envio automático.");
    }
  };

  return (
    <div className="bg-white rounded-md shadow-sm p-6 mb-6" data-testid="email-settings-card">
      <div className="flex items-center gap-3 mb-1">
        <Mail size={20} style={{ color: "var(--tm-blue)" }} />
        <h2 className="font-bold" style={{ fontSize: "18px", color: "rgb(51,51,51)" }}>
          Configuração de E-mail
        </h2>
      </div>
      <p className="text-[13px] text-gray-600 mb-5">
        Define como os e-mails de reserva, ingressos e lembrete são enviados aos clientes. Você pode trocar a chave quando quiser — vale a partir do próximo envio.
      </p>

      <div className="flex items-center justify-between gap-4 mb-5 p-3 rounded-md" style={{ backgroundColor: "#f5f3ff", border: "1px solid #ddd6fe" }}>
        <div>
          <div className="text-[14px] font-bold" style={{ color: "rgb(51,51,51)" }}>Envio automático de lembrete</div>
          <div className="text-[12px] text-gray-600">Envia 1 lembrete de pagamento 20 min após o pedido, para quem ainda não gerou o PIX.</div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={autoOn}
          onClick={toggleAuto}
          className="shrink-0 relative rounded-full transition-colors"
          style={{ width: 52, height: 28, backgroundColor: autoOn ? "#16a34a" : "#9ca3af" }}
          data-testid="auto-reminder-toggle"
          title={autoOn ? "Ativado" : "Desativado"}
        >
          <span className="absolute top-[3px] rounded-full bg-white transition-all" style={{ width: 22, height: 22, left: autoOn ? 27 : 3 }} />
        </button>
      </div>

      <div className="mb-4">
        <Label>Provedor de envio</Label>
        <select value={provider} onChange={(e) => setProvider(e.target.value)} className={input} data-testid="email-provider-select">
          <option value="emergent">Chave provisória (padrão do sistema)</option>
          <option value="resend">Minha conta Resend (chave própria)</option>
        </select>
      </div>

      {isResend ? (
        <>
          <div className="mb-4">
            <Label>Chave API do Resend</Label>
            <input
              type="text"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className={input}
              placeholder="re_xxxxxxxxxxxxxxxxxxxxxxxx"
              autoComplete="off"
              data-testid="email-apikey-input"
            />
            <p className="text-[12px] text-gray-500 mt-1">
              Crie em resend.com → API Keys. Para trocar, cole a nova chave aqui e salve. Se deixar como está (com •), a chave atual é mantida.
            </p>
          </div>
          <div className="mb-4">
            <Label>E-mail remetente</Label>
            <input
              type="text"
              value={fromEmail}
              onChange={(e) => setFromEmail(e.target.value)}
              className={input}
              placeholder="ingressos@seudominio.com.br"
              data-testid="email-from-input"
            />
            <p className="text-[12px] text-gray-500 mt-1">Precisa ser de um domínio verificado na sua conta Resend.</p>
          </div>
          <div className="mb-4">
            <Label>Nome do remetente</Label>
            <input
              type="text"
              value={fromName}
              onChange={(e) => setFromName(e.target.value)}
              className={input}
              placeholder={defaultName}
              data-testid="email-fromname-input"
            />
            <p className="text-[12px] text-gray-500 mt-1">Aparece na caixa de entrada do cliente. Vazio = “{defaultName}”.</p>
          </div>
        </>
      ) : (
        <p className="text-[12px] text-gray-500 mb-4" data-testid="email-emergent-note">
          Enviando com a chave provisória, com o nome “{defaultName}”. O nome do remetente só pode ser personalizado ao usar sua própria conta Resend.
        </p>
      )}

      <div className="mb-5">
        <Label>Responder para (opcional)</Label>
        <input
          type="text"
          value={replyTo}
          onChange={(e) => setReplyTo(e.target.value)}
          className={input}
          placeholder="suporte@seudominio.com.br"
          data-testid="email-replyto-input"
        />
      </div>

      <div className="flex flex-wrap gap-3 items-center">
        <button
          type="button"
          onClick={save}
          className="text-white font-semibold rounded-md"
          style={{ backgroundColor: "var(--tm-blue)", padding: "10px 20px", fontSize: "14px" }}
          data-testid="email-save"
        >
          Salvar Configurações
        </button>
        <input
          type="email"
          value={testTo}
          onChange={(e) => setTestTo(e.target.value)}
          className={input}
          style={{ maxWidth: 240 }}
          placeholder="seu@email.com (para teste)"
          data-testid="email-test-to"
        />
        <button
          type="button"
          onClick={test}
          disabled={busy || !testTo.trim()}
          className="font-semibold rounded-md disabled:opacity-60"
          style={{ backgroundColor: "#16a34a", color: "#fff", padding: "10px 20px", fontSize: "14px" }}
          data-testid="email-test"
        >
          {busy ? "Enviando…" : "Enviar e-mail de teste"}
        </button>
      </div>
      {msg && <p className="mt-3 text-[13px] text-gray-700" data-testid="email-msg">{msg}</p>}
    </div>
  );
}
