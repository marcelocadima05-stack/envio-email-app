const H = { marginTop: 32, fontSize: 18, letterSpacing: 1 };
const UL = {};

export default function TheTownInfo() {
  return (
    <div className="tt-info">
      <style>{".tt-info p{margin:0 0 14px;line-height:1.6}.tt-info img{max-width:100%}.tt-info ul{list-style:disc;margin:0 0 14px;padding-left:22px}.tt-info li{margin:0 0 8px;line-height:1.6;display:list-item}"}</style>
      <h3 style={{ ...H, marginTop: 0 }}>Venda geral The Town Card</h3>
      <p>A venda geral do The Town Card começa em 15/12, às 12h, exclusivamente através do site Ticketmaster.com.br.</p>
      <p>O The Town Club não é válido como ingresso para acesso ao festival.</p>

      <h3 style={H}>Setores:</h3>
      <p>Escolha qual setor do seu The Town Card combina mais com você:</p>
      <img
        src="/the-town/mapa.jpg"
        alt="Mapa dos setores do The Town: Pista, VIP e Pista Premium. Imagem meramente ilustrativa."
        data-testid="thetown-sector-map"
        style={{ display: "block", width: "100%", maxWidth: 640, height: "auto", margin: "16px 0 20px", borderRadius: 4 }}
      />
      <p><strong>Pista:</strong> para viver o festival no meio da galera, na pista.</p>
      <p><strong>Pista Premium:</strong> para viver o festival ainda mais perto dos seus artistas favoritos! A Pista Premium do The Town 2027 oferece uma vista privilegiada da lateral frontal dos palcos Skyline e The One, além de bares e banheiros exclusivos para tornar sua experiência ainda mais especial. Conheça essa nova área do festival em thetown.com.br.</p>
      <p><strong>VIP:</strong> para viver o festival com mais conforto, exclusividade e elevar sua experiência. A área VIP do The Town oferece vista privilegiada para o palco Skyline e toda a Cidade da Música, open bar e open food durante todo o dia, ambiente climatizado e áreas de repouso, shuttle diretamente para o festival e muito mais. Conheça mais sobre essa área em thetown.com.br.</p>

      <h3 style={H}>The Town Card</h3>
      <p>Ingresso válido para um dia de festival, sem data pré-definida. Você garante seu lugar agora e escolhe depois o dia em que quer ir. Na venda do The Town Card, você já poderá escolher entre três categorias por setores de ingresso: Pista, Pista Premium e Área VIP.</p>

      <h3 style={H}>The Town Club</h3>
      <p>É um programa de fidelidade que oferece aos seus associados benefícios exclusivos para aproveitar ainda mais o The Town 2027, como credencial exclusiva e outras vantagens especiais.</p>
      <p>Conheça o The Town Club, suas categorias e benefícios em club.thetown.com.br</p>

      <h3 style={H}>Clientes Mercado Pago</h3>
      <p>Clientes que efetuarem a compra com o cartão de crédito Mercado Pago terão direito a 15% de desconto nos ingressos na modalidade inteira e parcelamento em até 8x sem juros. As condições promocionais estão sujeitas ao regulamento da venda do The Town Card, disponível em https://thetown.com.br/</p>
      <p>O desconto não é cumulativo com outros descontos e não se aplica às modalidades de meia-entrada asseguradas pela legislação aplicável, para as quais será válido exclusivamente o benefício de parcelamento em até 8x sem juros. Consulte as condições de meia entrada em https://thetown.com.br/pt/faq/. A concessão do cartão de crédito Mercado Pago está sujeita à aprovação. As condições promocionais estão sujeitas à disponibilidade de ingressos, de limite de crédito e à aprovação da transação.</p>
      <p>Durante o processo de compra, selecione o tipo de ingresso Mercado Pago e efetue a compra utilizando seu cartão de crédito Mercado Pago.</p>

      <h3 style={H}>Formas de pagamento</h3>
      <p>Cartão de Crédito ou PIX.</p>
      <p>Clientes que efetuarem o pagamento com o cartão de crédito Mercado Pago têm 15% de desconto na compra de ingressos (não cumulativos com a meia-entrada) e poderão parcelar sua compra em até 8x sem juros. Nos demais cartões aceitos, o pagamento poderá ser feito em até 6x sem juros.</p>
      <p>Não são aceitos cartões de crédito empresariais ou corporativos.</p>
      <p>Para pagamento com PIX, basta utilizar o QR Code apresentado na tela final do processo de compra e realizar o pagamento. O prazo para efetuar a compra é de 10 minutos após a geração do código para pagamento. Os ingressos estarão garantidos e disponíveis apenas após a confirmação do pagamento. Para mais detalhes sobre transações com PIX, consulte a Central de Ajuda.</p>

      <h3 style={H}>Classificação Etária</h3>
      <p>A classificação etária do evento é de 16 (dezesseis) anos. A entrada de menores de 16 (dezesseis) anos será permitida desde que estejam acompanhados pelos pais ou por pessoa maior de 18 (dezoito) anos, que deverá portar “Termo de responsabilidade do acompanhante” que estará disponível no link “Informações sobre menores”, no site de compras do The Town 2027, acompanhado de cópia do documento de identificação do pai, mãe ou representante legal. Esta determinação, assim como a classificação etária, está sujeita a alteração nos termos do Alvará a ser expedido pelo Juízo de Direito da Vara da Infância, da Juventude e do Idoso.</p>

      <h3 style={H}>Ingressos para PcD</h3>
      <p>Durante o processo de compra, selecione seus ingressos de meia-entrada, clique em “Continuar” para ser redirecionado para a próxima etapa onde deve informar os tipos de meia-entrada que deseja. Ao escolher a categoria “Pessoas com Deficiência”, você deverá fornecer os dados do beneficiário e poderá adicionar um ingresso para acompanhante + os dados desta pessoa.</p>
      <p>Os valores dos ingressos do tipo meia-entrada serão apresentados e você poderá avançar com a conclusão do pagamento.</p>
      <p>Recomendamos que a compra dos ingressos para a Pessoa com Deficiência e seu acompanhante sejam realizados no mesmo momento e em mesmo pedido, garantindo que permaneçam juntos no setor durante toda a apresentação.</p>

      <h3 style={H}>Sobre o The Town 2027</h3>
      <p><strong>Data:</strong> 04, 05, 06, 11 e 12 de Setembro de 2027</p>
      <p><strong>Local:</strong> Cidade da Música - Interlagos</p>
      <p>Dos mesmos criadores do Rock in Rio, o The Town já nasceu gigante. Sua primeira edição, em setembro de 2023, entrou para a história e conquistou seu espaço no calendário oficial de eventos de São Paulo. Em 2025, o festival retornou ao Autódromo de Interlagos para uma segunda edição inesquecível, consolidando sua presença na cidade e seu lugar entre os maiores festivais do país.</p>
      <p>Em apenas duas edições, o The Town reuniu 920 mil pessoas na Cidade da Música, realizou mais de 200 shows e gerou mais de 50 mil empregos, reforçando sua grandiosidade e seu impacto cultural, econômico e social.</p>
      <p>Agora, o festival se prepara para escrever mais um capítulo dessa história. A terceira edição já tem data marcada: 4, 5, 6, 11 e 12 de setembro de 2027, mais uma vez no Autódromo de Interlagos, em São Paulo.</p>

      <h3 style={H}>Outras Informações</h3>
      <ul style={UL}>
        <li>Atenção: cada ingresso dá direito a uma entrada única, não sendo possível retornar caso deixe o local do evento.</li>
        <li>Se você precisar de informações sobre meia-entrada, consulte a Central de Ajuda.</li>
        <li>Para auxílio sobre perfil/cadastro, consulte a Central de Ajuda.</li>
        <li>As informações sobre o processo de compra estão disponíveis na Central de Ajuda.</li>
        <li>Para acessar informações sobre o Ingresso Seguro e a cobertura oferecida, consulte a Central de Ajuda.</li>
      </ul>

      <h2 style={{ marginTop: 40, fontSize: 28, fontWeight: 700 }} data-testid="thetown-what-is-title">The Town 2027 - The Town Card</h2>
      <h3 style={{ ...H, marginTop: 20, fontSize: 20 }}>O que é o The Town Card?</h3>
      <p data-testid="thetown-what-is-text">O The Town Card é um ingresso de edição limitada, válido para um dia do festival, sem data pré-definida. Você garante seu lugar agora e escolhe depois o dia em que quer ir. Cada The Town Card corresponde a um ingresso, válido para um único acesso ao festival, no setor escolhido no momento da compra.</p>
      <p>A venda será limitada e estará sujeita à disponibilidade.</p>
      <p>Durante o período de troca, você poderá escolher livremente entre qualquer um dos dias do festival. Após esse prazo, a escolha ficará sujeita à disponibilidade de ingressos para cada data. Fique ligado! Em breve, divulgaremos as datas e todas as orientações para a escolha do seu dia.</p>
    </div>
  );
}
