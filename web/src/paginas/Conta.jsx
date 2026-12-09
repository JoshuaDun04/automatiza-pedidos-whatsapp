import { useEffect, useState } from 'react';
import { api } from '../api';
import { formatarWhatsapp } from '../formatos';

// Minha conta (todos) + Equipe (só o dono).
export default function Conta({ usuario, aoAtualizarLogin }) {
  return (
    <div className="pagina-conta">
      <MeusDados usuario={usuario} aoAtualizarLogin={aoAtualizarLogin} />
      <TrocarSenha aoAtualizarLogin={aoAtualizarLogin} />
      {usuario.papel === 'dono' && <NovoCodigoRecuperacao />}
      {usuario.papel === 'dono' && <Equipe usuario={usuario} />}
    </div>
  );
}

function Mensagem({ mensagem }) {
  if (!mensagem) return null;
  return <p className={mensagem.erro ? 'erro' : 'sucesso-texto'}>{mensagem.erro || mensagem.ok}</p>;
}

// Executa a ação e guarda a mensagem de sucesso ou erro.
function useAcao() {
  const [mensagem, setMensagem] = useState(null);
  const [enviando, setEnviando] = useState(false);
  async function executar(acao, sucesso) {
    setMensagem(null);
    setEnviando(true);
    try {
      await acao();
      if (sucesso) setMensagem({ ok: sucesso });
    } catch (e) {
      setMensagem({ erro: e.message });
    } finally {
      setEnviando(false);
    }
  }
  return { mensagem, setMensagem, enviando, executar };
}

function MeusDados({ usuario, aoAtualizarLogin }) {
  const [form, setForm] = useState({ nome: usuario.nome, whatsapp: usuario.whatsapp || '', email: usuario.email || '' });
  const { mensagem, enviando, executar } = useAcao();
  const alterar = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));
  return (
    <form
      className="cartao formulario"
      onSubmit={(e) => {
        e.preventDefault();
        executar(async () => aoAtualizarLogin({ usuario: await api.patch('/conta/eu', form) }), 'Dados salvos.');
      }}
    >
      <h1>Minha conta</h1>
      <p className="suave">{usuario.papel === 'dono' ? 'Dono' : 'Equipe'}. Você entra com o WhatsApp ou o e-mail abaixo.</p>
      <label>Nome<input value={form.nome} onChange={alterar('nome')} required /></label>
      <label>WhatsApp<input value={form.whatsapp} onChange={alterar('whatsapp')} inputMode="tel" placeholder="(92) 99999-0000" /></label>
      <label>E-mail<input type="email" value={form.email} onChange={alterar('email')} /></label>
      <Mensagem mensagem={mensagem} />
      <button className="botao primario" disabled={enviando}>Salvar</button>
    </form>
  );
}

function TrocarSenha({ aoAtualizarLogin }) {
  const [atual, setAtual] = useState('');
  const [nova, setNova] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const { mensagem, setMensagem, enviando, executar } = useAcao();
  return (
    <form
      className="cartao formulario"
      onSubmit={(e) => {
        e.preventDefault();
        if (nova !== confirmacao) return setMensagem({ erro: 'As senhas novas não são iguais' });
        executar(async () => {
          aoAtualizarLogin(await api.post('/conta/senha', { atual, nova }));
          setAtual('');
          setNova('');
          setConfirmacao('');
        }, 'Senha trocada. Os outros aparelhos vão pedir login de novo.');
      }}
    >
      <h2>Trocar senha</h2>
      <label>Senha atual<input type="password" value={atual} onChange={(e) => setAtual(e.target.value)} autoComplete="current-password" required /></label>
      <label>
        Senha nova
        <input type="password" value={nova} onChange={(e) => setNova(e.target.value)} minLength={8} autoComplete="new-password" required />
        <small className="suave">Pelo menos 8 caracteres.</small>
      </label>
      <label>Repita a senha nova<input type="password" value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} autoComplete="new-password" required /></label>
      <Mensagem mensagem={mensagem} />
      <button className="botao primario" disabled={enviando}>Trocar senha</button>
    </form>
  );
}

function NovoCodigoRecuperacao() {
  const [senha, setSenha] = useState('');
  const [codigo, setCodigo] = useState(null);
  const { mensagem, enviando, executar } = useAcao();
  return (
    <form
      className="cartao formulario"
      onSubmit={(e) => {
        e.preventDefault();
        executar(async () => {
          setCodigo((await api.post('/conta/codigo-recuperacao', { senha })).codigoRecuperacao);
          setSenha('');
        });
      }}
    >
      <h2>Código de recuperação</h2>
      <p className="suave">Perdeu o código anotado no cadastro? Gere um novo. O antigo deixa de valer.</p>
      {codigo ? (
        <>
          <code className="codigo-recuperacao">{codigo}</code>
          <p className="suave">Anote em um lugar seguro. Ele não aparece de novo.</p>
        </>
      ) : (
        <>
          <label>Confirme sua senha<input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" required /></label>
          <Mensagem mensagem={mensagem} />
          <button className="botao fantasma" disabled={enviando}>Gerar novo código</button>
        </>
      )}
    </form>
  );
}

function Equipe({ usuario }) {
  const [equipe, setEquipe] = useState(null);
  const [form, setForm] = useState({ nome: '', whatsapp: '', email: '', senha: '' });
  const { mensagem, setMensagem, enviando, executar } = useAcao();
  const alterar = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));

  const carregar = () => api.get('/equipe').then(setEquipe).catch((e) => setMensagem({ erro: e.message }));
  useEffect(() => {
    carregar();
  }, []);

  async function remover(pessoa) {
    if (!window.confirm(`Remover ${pessoa.nome} da equipe? Essa pessoa não vai mais conseguir entrar no painel.`)) return;
    executar(async () => {
      await api.delete(`/equipe/${pessoa.id}`);
      await carregar();
    }, `${pessoa.nome} saiu da equipe.`);
  }

  async function definirSenha(pessoa) {
    const senha = window.prompt(`Senha nova para ${pessoa.nome} (pelo menos 8 caracteres):`);
    if (!senha) return;
    executar(() => api.post(`/equipe/${pessoa.id}/senha`, { senha }), `Senha de ${pessoa.nome} trocada. Passe a senha nova para a pessoa.`);
  }

  return (
    <div className="cartao formulario">
      <h2>Equipe</h2>
      <p className="suave">Quem pode entrar no painel. A equipe vê pedidos, cozinha e cardápio, mas não muda as configurações.</p>
      {!equipe && <p className="suave">Carregando…</p>}
      {equipe && (
        <ul className="lista-equipe">
          {equipe.map((pessoa) => (
            <li key={pessoa.id}>
              <div className="pessoa">
                <strong>{pessoa.nome}</strong> {pessoa.papel === 'dono' && <span className="etiqueta">Dono</span>}
                <div className="suave">{[pessoa.whatsapp && formatarWhatsapp(pessoa.whatsapp), pessoa.email].filter(Boolean).join(' · ')}</div>
              </div>
              {pessoa.id !== usuario.id && pessoa.papel !== 'dono' && (
                <div className="acoes">
                  <button type="button" className="botao pequeno fantasma" onClick={() => definirSenha(pessoa)}>Nova senha</button>
                  <button type="button" className="botao pequeno fantasma perigo" onClick={() => remover(pessoa)}>Remover</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <form
        className="formulario-equipe"
        onSubmit={(e) => {
          e.preventDefault();
          executar(async () => {
            await api.post('/equipe', form);
            setForm({ nome: '', whatsapp: '', email: '', senha: '' });
            await carregar();
          }, `Cadastro de ${form.nome} feito. Passe a senha para a pessoa entrar.`);
        }}
      >
        <h2>Cadastrar alguém</h2>
        <label>Nome<input value={form.nome} onChange={alterar('nome')} required /></label>
        <label>WhatsApp<input value={form.whatsapp} onChange={alterar('whatsapp')} inputMode="tel" placeholder="(92) 99999-0000" /></label>
        <label><span>E-mail <span className="suave">(opcional se tiver WhatsApp)</span></span><input type="email" value={form.email} onChange={alterar('email')} /></label>
        <label>
          Senha inicial
          <input value={form.senha} onChange={alterar('senha')} minLength={8} autoComplete="off" required />
          <small className="suave">A pessoa pode trocar depois em "Minha conta".</small>
        </label>
        <Mensagem mensagem={mensagem} />
        <button className="botao primario" disabled={enviando}>Cadastrar</button>
      </form>
    </div>
  );
}
