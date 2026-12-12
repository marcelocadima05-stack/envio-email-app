import IframePage from "../components/IframePage";

/**
 * Ticketmaster-style homepage (real site HTML provided by the user, trimmed
 * down to: busca, banner, Experiências (só Rio Carnaval) e rodapé). Lives at "/"
 * and is NOT tracked as an "acesso" — only event pages are.
 */
export default function Home() {
  return (
    <IframePage
      src="/home.html"
      title="Ticketmaster Brasil"
      testId="home-iframe"
      showLoader={false}
    />
  );
}
