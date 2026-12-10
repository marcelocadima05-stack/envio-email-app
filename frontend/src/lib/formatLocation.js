const UF = {
  acre: "AC", alagoas: "AL", amapa: "AP", amazonas: "AM", bahia: "BA", ceara: "CE",
  "distrito federal": "DF", "espirito santo": "ES", goias: "GO", maranhao: "MA",
  "mato grosso": "MT", "mato grosso do sul": "MS", "minas gerais": "MG", para: "PA",
  paraiba: "PB", parana: "PR", pernambuco: "PE", piaui: "PI", "rio de janeiro": "RJ",
  "rio grande do norte": "RN", "rio grande do sul": "RS", rondonia: "RO", roraima: "RR",
  "santa catarina": "SC", "sao paulo": "SP", sergipe: "SE", tocantins: "TO",
};

const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function formatLocation(loc) {
  const raw = String(loc || "").trim();
  if (!raw || /desconhecid/i.test(raw) || /^[\d.:a-f]+$/i.test(raw)) return "—";
  const sep = raw.includes("/") ? "/" : raw.includes(",") ? "," : null;
  if (!sep) return raw;
  const [city, region] = raw.split(sep).map((p) => p.trim());
  if (!region) return city;
  if (norm(region).startsWith(norm(city))) return region;
  const uf = region.length === 2 ? region.toUpperCase() : UF[norm(region)] || region;
  return `${city}, ${uf}`;
}
