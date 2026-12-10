import { Navigate, useParams } from "react-router-dom";
import CamaroteLayout from "./CamaroteLayout";

const HERO = { image: "/img/rio-carnaval-hero.gif" };

const DAYS = [
  { key: "07-02", label: "07/02/2027 - Domingo", subtitle: "1ª noite do Grupo Especial" },
  { key: "08-02", label: "08/02/2027 - Segunda-Feira", subtitle: "2ª noite do Grupo Especial" },
  { key: "09-02", label: "09/02/2027 - Terça-Feira", subtitle: "3ª noite do Grupo Especial" },
  { key: "13-02", label: "13/02/2027 - Sábado", subtitle: "Desfile das Campeãs" },
];

const POR_SETOR = (sectors, kind) => (prefix) =>
  sectors.flatMap((n) => [
    { id: `${prefix}-s${n}-int`, label: `Setor ${n} · ${kind} · Inteira`, price: 250 },
    { id: `${prefix}-s${n}-meia`, label: `Setor ${n} · ${kind} · Meia-entrada`, price: 125 },
  ]);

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

const H3 = { marginTop: 32, fontSize: 18, letterSpacing: 2 };
const UL = { margin: "4px 0 0 0", paddingLeft: 20, lineHeight: 1.9 };
const TH = { textAlign: "left", padding: "8px 12px", background: "#f1f3f8", fontSize: 13, borderBottom: "1px solid #dfe3ec" };
const TD = { padding: "8px 12px", fontSize: 14, borderBottom: "1px solid #eef0f4" };

const PriceTable = ({ rows }) => (
  <div style={{ overflowX: "auto", maxWidth: 560 }} data-testid="ingresso-price-table">
    <table style={{ borderCollapse: "collapse", width: "100%", background: "#fff", border: "1px solid #dfe3ec" }}>
      <thead>
        <tr><th style={TH}>SETOR</th><th style={TH}>LOCALIZAÇÃO</th><th style={TH}>INTEIRA</th><th style={TH}>MEIA-ENTRADA</th></tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r[0]}><td style={TD}>{r[0]}</td><td style={TD}>{r[1]}</td><td style={TD}>R$ 250,00</td><td style={TD}>R$ 125,00</td></tr>
        ))}
      </tbody>
    </table>
  </div>
);

const FrisaTable = () => (
  <div style={{ overflowX: "auto", maxWidth: 560 }} data-testid="ingresso-price-table">
    <table style={{ borderCollapse: "collapse", width: "100%", background: "#fff", border: "1px solid #dfe3ec" }}>
      <thead>
        <tr><th style={TH}>SETORES</th><th style={TH}>POSIÇÃO NA AVENIDA</th><th style={TH}>VALOR DA FRISA (6 PESSOAS)</th></tr>
      </thead>
      <tbody>
        <tr><td style={TD}>06 e 07</td><td style={TD}>Meio da avenida</td><td style={TD}>R$ 7.000,00 a R$ 10.200,00</td></tr>
        <tr><td style={TD}>03, 05 e 11</td><td style={TD}>Intermediária</td><td style={TD}>R$ 4.000,00 a R$ 7.500,00</td></tr>
        <tr><td style={TD}>12 e 13</td><td style={TD}>Final da avenida</td><td style={TD}>R$ 1.835,00 a R$ 3.500,00</td></tr>
      </tbody>
    </table>
  </div>
);

const Row = ({ k, children }) => (<li><strong>{k}:</strong> {children}</li>);

const COMMON_INFO = (limitCpf, pagamento) => (
  <>
    <h3 style={H3}>INFORMAÇÕES</h3>
    <ul style={UL}>
      <Row k="Apresentação">07, 08 e 09 de fevereiro de 2027. As seis escolas melhor colocadas retornam à Sapucaí para o Desfile das Campeãs, no dia 13 de fevereiro.</Row>
      <Row k="Abertura dos portões">a definir.</Row>
      <Row k="Horário">a definir.</Row>
      <Row k="Local">Sambódromo da Marquês de Sapucaí.</Row>
      <Row k="Endereço">R. Marquês de Sapucaí - Santo Cristo, Rio de Janeiro - RJ, 20220-007.</Row>
      <Row k="Taxa de serviço online">sem taxa.</Row>
      <Row k="Limite de ingressos por CPF">{limitCpf}</Row>
      <Row k="Para compras online">{pagamento}</Row>
    </ul>
    <h3 style={H3}>CLASSIFICAÇÃO</h3>
    <p>Crianças com <strong>5 anos de idade ou mais</strong> deverão portar ingresso para acessar o Sambódromo nos dias de evento. Crianças menores de 5 anos sem ingresso não têm direito a assento, devendo ficar no colo do responsável durante o evento. Menores de 16 anos devem estar acompanhados dos pais ou responsáveis legais para acessar qualquer setor do Sambódromo. Sujeito a alteração por decisão judicial.</p>
    <h3 style={H3}>PESSOAS COM DEFICIÊNCIA</h3>
    <p>Os setores com acessibilidade são: <strong>02, 04, 06 e 08</strong> do lado par e <strong>13 térreo</strong>. Pessoas com deficiência também podem adquirir nos demais setores, desde que não tenham mobilidade reduzida e necessidade de acesso apenas por elevadores.</p>
    <p>Recomendamos que a compra dos ingressos para a pessoa com deficiência e seu acompanhante seja feita no mesmo momento e dentro do mesmo pedido, garantindo que permaneçam juntos no setor durante todo o desfile. Não será possível realizar qualquer tipo de troca após a finalização do pagamento.</p>
    <h3 style={H3}>REGRAS LIESA</h3>
    <p>Os ingressos são <strong>nominais e intransferíveis</strong>. O cliente pode ser retirado do evento, sem direito a reembolso, caso ingresse ou permaneça no local sem o devido credenciamento, caso tente ultrapassar os limites de acesso, como a pista de desfile do Sambódromo, ou adote conduta incompatível com a ética e respeito ao próximo.</p>
    <p>Outras informações: Central Liesa de Atendimento, (21) 3190-2100.</p>
    <p>Carnaval oficial organizado pela Liga Independente das Escolas de Samba do Rio de Janeiro (Liesa).</p>
  </>
);

const LIMITE_INDIVIDUAL = (
  <>4 ingressos por CPF, no total. O comprador escolhe livremente a quais dias os ingressos se referem, respeitando o limite.</>
);
const MEIA_INFO = (
  <>
    <h3 style={H3}>MEIA-ENTRADA</h3>
    <p>Será permitida <strong>1 meia-entrada por CPF</strong>. Como o ingresso é nominal e vinculado ao CPF de quem vai utilizá-lo, a meia-entrada é sempre emitida no documento da pessoa que tem direito ao benefício — estudantes, pessoas com deficiência, pessoas com 60 anos ou mais e jovens de baixa renda, conforme a legislação vigente (Lei 12.933/2013 e Lei 10.741/2003). É obrigatória a apresentação de documento comprobatório original, com foto, na entrada do evento.</p>
  </>
);

const PAGES = {
  "arquibancadas-pares": {
    name: "Arquibancadas",
    title: "Rio Carnaval 2027 | Arquibancadas Lado Par",
    subtitle: "Setores 02, 04, 06, 08 e 10 · Grupo Especial",
    sector: "Setores 02, 04, 06, 08 e 10",
    poster: "/ing-cards/arq1.jpg",
    dates: buildDates("arq-par", "Lado par · Lugar livre", POR_SETOR(["02", "04", "06", "08", "10"], "Arquibancada")),
    info: (
      <>
        <p><strong>Arquibancadas — Setores 02, 04, 06, 08 e 10.</strong> É o lado par da Sapucaí e concentra alguns dos setores mais disputados do Sambódromo — Setores 06, 08 e 10, bem no coração da avenida, perto dos recuos de bateria e das cabines de jurados. Lugar livre, sem assento marcado.</p>
        <p>Valores fixos de <strong>R$ 250,00</strong> (inteira) e <strong>R$ 125,00</strong> (meia-entrada) por noite de desfile, sem taxa de serviço.</p>
        <h3 style={H3}>PREÇOS</h3>
        <PriceTable rows={[["SETOR 02", "PAR"], ["SETOR 04", "PAR"], ["SETOR 06", "PAR"], ["SETOR 08", "PAR"], ["SETOR 10", "PAR"]]} />
        {MEIA_INFO}
        {COMMON_INFO(LIMITE_INDIVIDUAL, "PIX.")}
      </>
    ),
  },
  "arquibancadas-impares": {
    name: "Arquibancadas",
    title: "Rio Carnaval 2027 | Arquibancadas Lado Ímpar",
    subtitle: "Setores 03, 05, 07 e 11 · Grupo Especial",
    sector: "Setores 03, 05, 07 e 11",
    poster: "/ing-cards/arq2.jpg",
    dates: buildDates("arq-imp", "Lado ímpar · Lugar livre", POR_SETOR(["03", "05", "07", "11"], "Arquibancada")),
    info: (
      <>
        <p><strong>Arquibancadas — Setores 03, 05, 07 e 11.</strong> É o lado ímpar da avenida, também com excelente visão do desfile — em especial o Setor 07, que fica bem no meio da Sapucaí. Lugar livre, sem assento marcado.</p>
        <p>Valores fixos de <strong>R$ 250,00</strong> (inteira) e <strong>R$ 125,00</strong> (meia-entrada) por noite de desfile, sem taxa de serviço.</p>
        <h3 style={H3}>PREÇOS</h3>
        <PriceTable rows={[["SETOR 03", "ÍMPAR"], ["SETOR 05", "ÍMPAR"], ["SETOR 07", "ÍMPAR"], ["SETOR 11", "ÍMPAR"]]} />
        {MEIA_INFO}
        {COMMON_INFO(LIMITE_INDIVIDUAL, "PIX.")}
      </>
    ),
  },
  "cadeiras-individuais": {
    name: "Cadeiras Individuais",
    title: "Rio Carnaval 2027 | Cadeiras Individuais 12",
    subtitle: "Setor 12 · Grupo Especial",
    sector: "Setor 12",
    poster: "/ing-cards/cadeiras.jpg",
    dates: buildDates("cad", "Setor 12 · Cadeira individual", POR_SETOR(["12"], "Cadeira individual")),
    info: (
      <>
        <p><strong>Cadeiras Individuais — Setor 12.</strong> Fica na parte final da avenida, perto da dispersão e da Praça da Apoteose. Diferente da arquibancada, aqui você tem uma cadeira individual numerada para assistir ao desfile.</p>
        <p>Valores fixos de <strong>R$ 250,00</strong> (inteira) e <strong>R$ 125,00</strong> (meia-entrada) por noite de desfile, sem taxa de serviço.</p>
        <h3 style={H3}>PREÇOS</h3>
        <PriceTable rows={[["SETOR 12", "PAR"]]} />
        {MEIA_INFO}
        {COMMON_INFO(LIMITE_INDIVIDUAL, "PIX.")}
      </>
    ),
  },
  frisas: {
    name: "Frisas",
    title: "Rio Carnaval 2027 | Frisas",
    subtitle: "Setores 03, 05, 06, 07, 11, 12 e 13 · Grupo Especial",
    sector: "Setores 03, 05, 06, 07, 11, 12 e 13",
    poster: "/ing-cards/frisas.jpg",
    dates: buildDates("fri", "Frisas · Setores 03, 05, 06, 07, 11, 12 e 13", FRISA_TICKETS),
    info: (
      <>
        <p><strong>Frisas — Setores 03, 05, 06, 07, 11, 12 e 13.</strong> As frisas comportam <strong>seis pessoas por noite</strong> e custam de <strong>R$ 1.835,00 a R$ 10.200,00</strong>, conforme a proximidade da pista. Valor fechado para a frisa inteira, sem taxa de serviço. Não há meia-entrada para frisas.</p>
        <h3 style={H3}>COMO FUNCIONA A VENDA</h3>
        <ul style={UL}>
          <li>O limite é de <strong>uma frisa por CPF, por dia de desfile</strong>.</li>
          <li>O pagamento das frisas é <strong>exclusivamente via PIX</strong>.</li>
          <li>As vendas permanecem abertas até o esgotamento.</li>
        </ul>
        <h3 style={H3}>PREÇOS</h3>
        <FrisaTable />
        <h3 style={H3}>COMO O VALOR É DEFINIDO</h3>
        <p>O preço da frisa muda por dois critérios combinados: o <strong>Setor</strong> (posição ao longo da avenida) e a <strong>Fila</strong> (altura em relação à pista).</p>
        <p><strong>Por Fila (da mais cara para a mais barata):</strong></p>
        <ul style={UL}>
          <li><strong>Fila A:</strong> colada na grade da pista, no nível do chão — você fica de frente para os componentes e carros alegóricos.</li>
          <li><strong>Fila B:</strong> um degrau acima da Fila A, com visão ligeiramente elevada e muito confortável.</li>
          <li><strong>Fila C:</strong> um degrau acima da Fila B.</li>
          <li><strong>Fila D:</strong> a última fileira de frisas, logo abaixo da arquibancada.</li>
        </ul>
        <p style={{ marginTop: 16 }}><strong>Por Setor (do mais caro para o mais barato):</strong></p>
        <ul style={UL}>
          <li><strong>Setores 06 e 07:</strong> bem no meio da avenida, o coração do desfile, perto dos jurados.</li>
          <li><strong>Setores 03, 05 e 11:</strong> os setores 03 e 05 ficam mais perto do início do desfile; o setor 11 é mais próximo do segundo recuo da bateria e da reta final.</li>
          <li><strong>Setores 12 e 13:</strong> parte final da avenida, perto da dispersão e da Apoteose. Dividindo por 6 pessoas, saem a partir de R$ 305,83 por pessoa.</li>
        </ul>
        {COMMON_INFO(<>1 frisa por CPF, por dia de desfile.</>, "PIX (pagamento exclusivo para frisas).")}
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
      pageTitle={page.title}
      pageSubtitle={page.subtitle}
      dates={page.dates}
      info={page.info}
      venueLabel={`${page.name} — ${page.sector}`}
      eventTitle="Rio Carnaval 2027"
      placeholderText={{ title: "Escolha uma data disponível", hint: "Escolha uma data da lista para ver os valores." }}
    />
  );
}
