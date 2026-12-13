import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import IframePage, { PageLoader } from "../components/IframePage";

export default function PagamentoFinal() {
  const navigate = useNavigate();
  const [processing, setProcessing] = useState(false);

  // O iframe pede a navegação via postMessage (sem recarregar o site inteiro),
  // assim o loader da próxima etapa assume sem um segundo "carregando" visível.
  useEffect(() => {
    const onMsg = (e) => {
      if (e.data && e.data.type === "dr-processing") setProcessing(true);
      if (e.data && e.data.type === "dr-navigate" && e.data.to === "/pagamento-cartao") {
        navigate(e.data.to);
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, [navigate]);

  return (
    <>
    <IframePage
      src="/pagamento-final.html"
      title="Confirmação do pedido - Rio Carnaval 2027"
      testId="pagamento-final-iframe"
      subtitle="Carregando o resumo do seu pedido"
    />
    {processing && <PageLoader solid subtitle="Aguarde enquanto processamos seu pedido" />}
    </>
  );
}
