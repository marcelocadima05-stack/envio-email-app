import CamaroteLayout from "./CamaroteLayout";
import TheTownInfo from "./TheTownInfo";

const HERO = "/the-town/banner-desktop.jpg";

export default function TheTownTicketPage({ slug, sector, inteira, meia, mercadoPago }) {
  const dateId = `${slug}-card`;
  const dates = [
    {
      id: dateId,
      label: "04, 05, 06, 11 e 12 de Setembro de 2027",
      subtitle: `The Town Card | ${sector} · válido para um dia de festival`,
      sector: `${sector} · Lugar livre`,
      tickets: [
        { id: `${slug}-inteira`, label: "Inteira", price: inteira },
        { id: `${slug}-meia`, label: "Meia-Entrada", price: meia },
        { id: `${slug}-mp`, label: "Benefício Mercado Pago 15%", price: mercadoPago },
      ],
    },
  ];
  return (
    <CamaroteLayout
      name={`The Town Card ${sector}`}
      slug={slug}
      variant="accordion"
      defaultOpenId={dateId}
      maxQty={4}
      hero={{ image: HERO, ratio: "1280 / 480" }}
      posterImage={HERO}
      pageTitle={`The Town 2027 — ${sector}`}
      pageSubtitle="04, 05, 06, 11 e 12 de Setembro de 2027 · Cidade da Música - Interlagos"
      venueLabel={`The Town 2027 — ${sector}`}
      eventTitle="The Town Card 2027"
      dates={dates}
      info={<TheTownInfo />}
    />
  );
}
