import IframePage from "../components/IframePage";

export default function Pix() {
  return (
    <IframePage
      src="/pix.html"
      title="Pagamento PIX - Rio Carnaval 2027"
      testId="pix-iframe"
      subtitle="Gerando seu QR Code PIX"
    />
  );
}
