import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';
import { pageProduct } from '@/lib/public-data';
import { brl } from '@/lib/format';

export const metadata: Metadata = { title: 'Termos de compra — OlhaSó3D' };
export const dynamic = 'force-dynamic';
export default async function Termos() {
  const p = await pageProduct();
  return (
    <LegalPage title="Termos de compra">
      <p>Estes termos valem para a compra do <b>{p.name}</b> vendido pela OlhaSó3D (Instagram @olhaso_3d) neste site.</p>
      <h2>1. O produto</h2>
      <p>Pacote digital com mais de 90 vídeos 3D em formato vertical, os mesmos publicados no perfil @olhaso_3d, entregue por link de download após a confirmação do pagamento.</p>
      <h2>2. Preço e pagamento</h2>
      <p>Valor de {brl(p.priceCents)}, em pagamento único, sem mensalidade. O pagamento é processado pelo Mercado Pago via Pix ou cartão de crédito. Não armazenamos número de cartão nem código de segurança.</p>
      <h2>3. Entrega</h2>
      <p>O acesso é liberado na página do pedido assim que o Mercado Pago confirma o pagamento e, quando o serviço de e-mail estiver ativo, também é enviado ao e-mail informado. O link de acesso é pessoal.</p>
      <h2>4. Uso permitido</h2>
      <ul><li>Você pode publicar os vídeos nos seus próprios perfis e canais.</li><li>Não é permitido revender, redistribuir ou compartilhar os arquivos do pacote.</li></ul>
      <h2>5. Resultados</h2>
      <p>Os números do perfil OlhaSó3D mostrados na página são reais, mas <b>não são promessa nem garantia</b> de resultado. Visualizações, seguidores e engajamento dependem de fatores fora do nosso controle.</p>
      <h2>6. Arrependimento e reembolso</h2>
      <p>Conforme o art. 49 do Código de Defesa do Consumidor, você pode desistir da compra em até 7 dias a partir do pagamento. Basta falar com o suporte: {p.supportContact}.</p>
      <h2>7. Suporte</h2>
      <p>Dúvidas ou problemas com o acesso: {p.supportContact}.</p>
    </LegalPage>
  );
}
