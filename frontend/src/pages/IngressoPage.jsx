import { Navigate, useParams } from "react-router-dom";
import CamaroteLayout from "./CamaroteLayout";

const HERO = { image: "/img/rio-carnaval-hero.gif" };

const DAYS = [
  { key: "07-02", label: "07/02/2027 - Domingo", subtitle: "1ª noite do Grupo Especial" },
  { key: "08-02", label: "08/02/2027 - Segunda-Feira", subtitle: "2ª noite do Grupo Especial" },
  { key: "09-02", label: "09/02/2027 - Terça-Feira", subtitle: "3ª noite do Grupo Especial" },
  { key: "13-02", label: "13/02/2027 - Sábado", subtitle: "Desfile das Campeãs" },
];

const INTEIRA_MEIA = (prefix) => [
  { id: `${prefix}-int`, label: "Inteira", price: 250 },
  { id: `${prefix}-meia`, label: "Meia-entrada", price: 125 },
];

// Frisas: faixa de preço por setor, interpolada entre Fila D (mais barata) e Fila A (mais cara).
const FRISA_TIERS = [
  { key: "s12-13", sectors: "Setores 12 e 13", prices: { D: 1835, C: 2390, B: 2945, A: 3500 } },
  { key: "s03-05-11", sectors: "Setores 03, 05 e 11", prices: { D: 4000, C: 5170, B: 6330, A: 7500 } },
  { key: "s06-07", sectors: "Setores 06 e 07", prices: { D: 7000, C: 8070, B: 9130, A: 10200 } },
];
const FRISA_TICKETS = (prefix) =>
  FRISA_TIERS.flatMap((t) =>
    ["A", "B", "C", "D"].map((f) => ({
      id: `${prefix}-${t.key}-${f.toLowerCase()}`,
      label: `Frisa Fila ${f} · ${t.sectors} (até 6 pessoas)`,
      price: t.prices[f],
    }))
  );

const buildDates = (slug, sector, ticketsFor) =>
  DAYS.map((d) => ({
    id: `${slug}-${d.key}`,
    label: `${d.label}`,
    subtitle: d.subtitle,
    sector,
    tickets: ticketsFor(`${slug}-${d.key}`),
  }));

const COMMON_RULES = (
  <>
    <h3 style={{ marginTop: 32, fontSize: 18, letterSpacing: 2 }}>INFORMAÇÕES</h3>
    <ul style={{ margin: "4px 0 0 0", paddingLeft: 20, lineHeight: 1.9 }}>
      <li><strong>Datas:</strong> 07, 08, 09 e 13 de fevereiro de 2027.</li>
      <li><strong>Local:</strong> Sambódromo da Marquês de Sapucaí — R. Marquês de Sapucaí, Santo Cristo, Rio de Janeiro - RJ.</li>
      <li><strong>Valores:</strong> por noite, sem taxa de serviço.</li>
      <li><strong>Formas de pagamento:</strong> PIX.</li>
    </ul>
    <h3 style={{ marginTop: 32, fontSize: 18, letterSpacing: 2 }}>REGRAS LIESA</h3>
    <p>O cliente pode ser retirado do evento, sem direito a reembolso, caso ingresse ou permaneça no local sem o devido credenciamento, caso tente ultrapassar os limites de acesso, como a pista de desfile do Sambódromo, ou adote conduta incompatível com a ética e respeito ao próximo.</p>
    <p>Carnaval oficial organizado pela Liga Independente das Escolas de Samba do Rio de Janeiro (Liesa).</p>
  </>
);

const MEIA_INFO = (
  <p>
    A <strong>meia-entrada</strong> é válida para os beneficiários previstos na legislação vigente (Lei 12.933/2013 e Lei 10.741/2003) e exige a apresentação de documento comprobatório original, com foto, na entrada do evento.
  </p>
);

const PAGES = {
  "arquibancadas-pares": {
    name: "Arquibancadas",
    sector: "Setores 02, 04, 06, 08 e 10",
    poster: "/ing-cards/arq1.jpg",
    dates: buildDates("arq-par", "Setores 02, 04, 06, 08 e 10 · Arquibancada", INTEIRA_MEIA),
    info: (
      <>
        <p><strong>Arquibancadas — Setores 02, 04, 06, 08 e 10.</strong> É o lado par da Sapucaí e concentra alguns dos setores mais disputados do Sambódromo — Setores 06, 08 e 10, bem no coração da avenida, perto dos recuos de bateria e das cabines de jurados.</p>
        <p><strong>Valores (por noite, sem taxa de serviço):</strong> Inteira R$ 250,00 · Meia-entrada R$ 125,00.</p>
        {MEIA_INFO}
        {COMMON_RULES}
      </>
    ),
  },
  "arquibancadas-impares": {
    name: "Arquibancadas",
    sector: "Setores 03, 05, 07 e 11",
    poster: "/ing-cards/arq2.jpg",
    dates: buildDates("arq-imp", "Setores 03, 05, 07 e 11 · Arquibancada", INTEIRA_MEIA),
    info: (
      <>
        <p><strong>Arquibancadas — Setores 03, 05, 07 e 11.</strong> É o lado ímpar da avenida, também com excelente visão do desfile — em especial o Setor 07, que fica bem no meio da Sapucaí.</p>
        <p><strong>Valores (por noite, sem taxa de serviço):</strong> Inteira R$ 250,00 · Meia-entrada R$ 125,00.</p>
        {MEIA_INFO}
        {COMMON_RULES}
      </>
    ),
  },
  "cadeiras-individuais": {
    name: "Cadeiras Individuais",
    sector: "Setor 12",
    poster: "/ing-cards/cadeiras.jpg",
    dates: buildDates("cad", "Setor 12 · Cadeira individual", INTEIRA_MEIA),
    info: (
      <>
        <p><strong>Cadeiras Individuais — Setor 12.</strong> Fica na parte final da avenida, perto da dispersão e da Praça da Apoteose. Diferente da arquibancada, aqui você tem uma cadeira individual para assistir ao desfile.</p>
        <p><strong>Valores (por noite, sem taxa de serviço):</strong> Inteira R$ 250,00 · Meia-entrada R$ 125,00.</p>
        {MEIA_INFO}
        {COMMON_RULES}
      </>
    ),
  },
  frisas: {
    name: "Frisas",
    sector: "Setores 03, 05, 06, 07, 11, 12 e 13",
    poster: "/ing-cards/frisas.jpg",
    dates: buildDates("fri", "Frisas · Setores 03, 05, 06, 07, 11, 12 e 13", FRISA_TICKETS),
    info: (
      <>
        <p><strong>Frisas — Setores 03, 05, 06, 07, 11, 12 e 13.</strong> O valor é fechado para a frisa inteira, com até 6 pessoas, e vai de <strong>R$ 1.835,00 a R$ 10.200,00</strong> por noite, sem taxa de serviço. Não há meia-entrada para frisas.</p>
        <h3 style={{ marginTop: 32, fontSize: 18, letterSpacing: 2 }}>COMO O VALOR É DEFINIDO</h3>
        <p>O preço da frisa muda por dois critérios combinados: o <strong>Setor</strong> (posição ao longo da avenida) e a <strong>Fila</strong> (altura em relação à pista).</p>
        <p><strong>Por Fila (da mais cara para a mais barata):</strong></p>
        <ul style={{ margin: "4px 0 0 0", paddingLeft: 20, lineHeight: 1.9 }}>
          <li><strong>Fila A:</strong> colada na grade da pista, no nível do chão — você fica de frente para os componentes e carros alegóricos.</li>
          <li><strong>Fila B:</strong> um degrau acima da Fila A, com visão ligeiramente elevada e muito confortável.</li>
          <li><strong>Fila C:</strong> um degrau acima da Fila B.</li>
          <li><strong>Fila D:</strong> a última fileira de frisas, logo abaixo da arquibancada.</li>
        </ul>
        <p style={{ marginTop: 16 }}><strong>Por Setor (do mais caro para o mais barato):</strong></p>
        <ul style={{ margin: "4px 0 0 0", paddingLeft: 20, lineHeight: 1.9 }}>
          <li><strong>Setores 06 e 07 (R$ 7.000 a R$ 10.200):</strong> bem no meio da avenida, o coração do desfile, perto dos jurados.</li>
          <li><strong>Setores 03, 05 e 11 (R$ 4.000 a R$ 7.500):</strong> setores 03 e 05 ficam mais perto do início do desfile; o setor 11 é mais próximo do segundo recuo da bateria e da reta final.</li>
          <li><strong>Setores 12 e 13 (R$ 1.835 a R$ 3.500):</strong> parte final da avenida, perto da dispersão e da Apoteose. Dividindo por 6 pessoas, saem a partir de R$ 305,83 por pessoa.</li>
        </ul>
        {COMMON_RULES}
      </>
    ),
  },
};

export default function IngressoPage() {
  const { slug } = useParams();
  const page = PAGES[slug];
  if (!page) return <Navigate to="/" replace />;
  return (
    <CamaroteLayout
      key={slug}
      name={page.name}
      slug={slug}
      hero={HERO}
      posterImage={page.poster}
      dates={page.dates}
      info={page.info}
      venueLabel={`${page.name} — ${page.sector}`}
      eventTitle="Rio Carnaval 2027"
      placeholderText={{ title: "Escolha uma data disponível", hint: "Escolha uma data da lista para ver os valores." }}
    />
  );
}
