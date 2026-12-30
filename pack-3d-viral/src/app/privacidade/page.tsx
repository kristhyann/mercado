import type { Metadata } from 'next';
import { LegalPage } from '@/components/LegalPage';
import { pageProduct } from '@/lib/public-data';

export const metadata: Metadata = { title: 'Política de privacidade — OlhaSó3D' };
export const dynamic = 'force-dynamic';
export default async function Privacidade() {
  const p = await pageProduct();
  return (
    <LegalPage title="Política de privacidade">
      <p>Esta política explica como a OlhaSó3D trata seus dados pessoais, de acordo com a Lei Geral de Proteção de Dados (Lei 13.709/2018).</p>
      <h2>Dados coletados</h2>
      <ul><li>Nome e e-mail informados no checkout.</li><li>Dados do pagamento retornados pelo Mercado Pago (status, valor, forma de pagamento e identificador da transação).</li><li>Endereço IP, de forma temporária e cifrada (hash), apenas para limitar tentativas abusivas.</li></ul>
      <p>Os dados do cartão são digitados em campos seguros do Mercado Pago e não passam pelos nossos servidores. Não armazenamos número de cartão nem CVV.</p>
      <h2>Para que usamos</h2>
      <ul><li>Processar o pagamento e liberar o acesso ao produto.</li><li>Enviar o e-mail de acesso e prestar suporte.</li><li>Cumprir obrigações legais e prevenir fraudes.</li></ul>
      <h2>Compartilhamento</h2>
      <p>Compartilhamos dados apenas com os serviços necessários para a compra: Mercado Pago (pagamento), Google Firebase (banco de dados) e o provedor de e-mail. Não vendemos seus dados.</p>
      <h2>Guarda e segurança</h2>
      <p>Os dados ficam em banco de dados protegido, acessível apenas pelo servidor e pela administração do site. Mantemos os registros de compra pelo prazo exigido por lei.</p>
      <h2>Seus direitos</h2>
      <p>Você pode pedir acesso, correção ou exclusão dos seus dados, salvo quando a lei exigir a guarda. Fale com: {p.supportContact}.</p>
    </LegalPage>
  );
}
