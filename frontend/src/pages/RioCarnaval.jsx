import IframePage from "../components/IframePage";

/**
 * Renders the Rio Carnaval 2027 event (user-uploaded HTML, served statically
 * from /public/rio-carnaval.html). Lives at "/event/rio-carnaval".
 * Access logging is handled globally by <VisitTracker />.
 */
export default function RioCarnaval() {
  return (
    <IframePage
      src="/rio-carnaval.html"
      title="Rio Carnaval 2027"
      testId="riocarnaval-iframe"
      showLoader={false}
    />
  );
}
