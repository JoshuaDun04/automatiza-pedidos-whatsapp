import { useEffect, useState } from 'react';
import { api, abrirEventos, fecharEventos, definirAoExpirarLogin, obterToken, salvarToken, useEvento } from './api';
import { liberarSom, somLiberado, tocarAvisoPedido } from './som';
import Entrada from './paginas/Entrada';
import Conta from './paginas/Conta';
import Pedidos from './paginas/Pedidos';
import Cozinha from './paginas/Cozinha';
import NovoPedido from './paginas/NovoPedido';
import Cardapio from './paginas/Cardapio';
import Configuracoes from './paginas/Configuracoes';
import WhatsApp from './paginas/WhatsApp';

// somenteDono: a equipe não vê a página (a API também recusa).
const PAGINAS = {
  pedidos: { titulo: 'Pedidos', componente: Pedidos },
  cozinha: { titulo: 'Cozinha', componente: Cozinha },
  novo: { titulo: 'Novo pedido', componente: NovoPedido },
  cardapio: { titulo: 'Cardápio', componente: Cardapio },
  config: { titulo: 'Configurações', componente: Configuracoes, somenteDono: true },
  whatsapp: { titulo: 'WhatsApp', componente: WhatsApp },
  conta: { titulo: 'Conta e equipe', componente: Conta },
};

function paginasDo(usuario) {
  return Object.fromEntries(Object.entries(PAGINAS).filter(([, p]) => !p.somenteDono || usuario.papel === 'dono'));
}

function paginaDaUrl(paginas) {
  const nome = window.location.hash.replace(/^#\/?/, '');
  return paginas[nome] ? nome : 'pedidos';
}

export default function App() {
  // undefined = conferindo o login salvo; null = precisa entrar.
  const [usuario, setUsuario] = useState(obterToken() ? undefined : null);

  useEffect(() => {
    definirAoExpirarLogin(() => {
      salvarToken(null);
      setUsuario(null);
    });
    if (obterToken()) api.get('/conta/eu').then(setUsuario).catch(() => setUsuario((u) => (u === undefined ? null : u)));
  }, []);

  // Login novo (troca de senha) ou dados atualizados da conta.
  function atualizarLogin({ token, usuario: novo }) {
    if (token) {
      salvarToken(token);
      fecharEventos(); // o canal de eventos usa o token: reabre com o novo
      abrirEventos();
    }
    if (novo) setUsuario(novo);
  }

  if (usuario === undefined) return <div className="tela-login"><p className="suave">Carregando…</p></div>;
  if (!usuario) {
    return (
      <Entrada
        aoEntrar={({ token, usuario: quem }) => {
          salvarToken(token);
          liberarSom(); // o clique em "Entrar" já libera o som dos avisos
          setUsuario(quem);
        }}
      />
    );
  }
  return (
    <Painel
      usuario={usuario}
      aoAtualizarLogin={atualizarLogin}
      aoSair={() => {
        salvarToken(null);
        setUsuario(null);
      }}
    />
  );
}

function Painel({ usuario, aoAtualizarLogin, aoSair }) {
  const paginas = paginasDo(usuario);
  const [pagina, setPagina] = useState(() => paginaDaUrl(paginas));
  const [whatsapp, setWhatsapp] = useState(null);
  const [comSom, setComSom] = useState(somLiberado);

  useEffect(() => {
    abrirEventos();
    api.get('/whatsapp').then(setWhatsapp).catch(() => {});
    const aoMudarUrl = () => setPagina(paginaDaUrl(paginasDo(usuario)));
    window.addEventListener('hashchange', aoMudarUrl);
    return () => {
      window.removeEventListener('hashchange', aoMudarUrl);
      fecharEventos();
    };
  }, []);

  useEvento('whatsapp', setWhatsapp);
  useEvento('pedido', ({ acao }) => {
    if (acao === 'criado') tocarAvisoPedido();
  });

  const { componente: Pagina } = paginas[pagina] || PAGINAS.pedidos;
  const conectado = whatsapp?.estado === 'conectado';

  return (
    <div className={`painel pagina-${pagina}`}>
      <header className="topo">
        <div className="marca">🍽️ AutomatiZA</div>
        <nav>
          {Object.entries(paginas).map(([nome, { titulo }]) => (
            <a key={nome} href={`#/${nome}`} className={nome === pagina ? 'ativo' : ''}>
              {titulo}
              {nome === 'whatsapp' && <span className={`bolinha ${conectado ? 'ok' : 'alerta'}`} title={conectado ? 'Conectado' : 'Desconectado'} />}
            </a>
          ))}
        </nav>
        <div className="topo-acoes">
          {!comSom && (
            <button type="button" className="botao pequeno alerta" onClick={async () => setComSom(await liberarSom())}>
              🔇 Ativar som
            </button>
          )}
          <span className="usuario-atual">{usuario.nome}</span>
          <button type="button" className="botao pequeno fantasma" onClick={aoSair}>Sair</button>
        </div>
      </header>
      <main className="conteudo">
        <Pagina whatsapp={whatsapp} usuario={usuario} aoAtualizarLogin={aoAtualizarLogin} />
      </main>
    </div>
  );
}
