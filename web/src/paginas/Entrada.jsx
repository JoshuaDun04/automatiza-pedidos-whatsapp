import { useEffect, useState } from 'react';
import { api } from '../api';

// Tudo o que acontece antes de entrar no painel: primeiro acesso, login,
// "esqueci a senha" e recuperação com o código anotado no cadastro.
export default function Entrada({ aoEntrar }) {
  const [estado, setEstado] = useState(null);
  const [tela, setTela] = useState('login');
  const [identificador, setIdentificador] = useState('');
  // Depois do cadastro ou de usar o código de recuperação, mostra o código
  // novo antes de entrar.
  const [codigoParaAnotar, setCodigoParaAnotar] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    api.get('/conta/estado').then(setEstado).catch((e) => setErro(e.message));
  }, []);

  const irPara = (novaTela) => () => setTela(novaTela);

  function entrarMostrandoCodigo(resposta) {
    if (resposta.codigoRecuperacao) setCodigoParaAnotar(resposta);
    else aoEntrar(resposta);
  }

  if (!estado) {
    return <Moldura>{erro ? <p className="erro">{erro}</p> : <p className="suave">Carregando…</p>}</Moldura>;
  }
  if (codigoParaAnotar) {
    return <CodigoRecuperacao codigo={codigoParaAnotar.codigoRecuperacao} aoContinuar={() => aoEntrar(codigoParaAnotar)} />;
  }
  if (estado.precisaConfigurar) {
    return estado.podeConfigurarAqui
      ? <PrimeiroAcesso aoCriar={entrarMostrandoCodigo} />
      : (
        <Moldura titulo="Primeiro acesso">
          <p>Este sistema ainda não tem conta.</p>
          <p className="suave">
            Crie a conta do dono no computador onde o AutomatiZA está instalado (atalho AutomatiZA na área
            de trabalho). Depois disso, dá para entrar por aqui.
          </p>
        </Moldura>
      );
  }
  if (tela === 'esqueci') {
    return <EsqueciSenha envio={estado.envio} identificador={identificador} setIdentificador={setIdentificador} aoEntrar={aoEntrar} aoUsarRecuperacao={irPara('recuperar')} aoVoltar={irPara('login')} />;
  }
  if (tela === 'recuperar') {
    return <Recuperar identificador={identificador} setIdentificador={setIdentificador} aoEntrar={entrarMostrandoCodigo} aoVoltar={irPara('login')} />;
  }
  return <Login identificador={identificador} setIdentificador={setIdentificador} aoEntrar={aoEntrar} aoEsqueci={irPara('esqueci')} />;
}

function Moldura({ titulo, children, aoEnviar }) {
  const Conteudo = aoEnviar ? 'form' : 'div';
  return (
    <div className="tela-login">
      <Conteudo className="cartao login" onSubmit={aoEnviar}>
        <div>
          <div className="marca">🍽️ AutomatiZA</div>
          {titulo && <h1>{titulo}</h1>}
        </div>
        {children}
      </Conteudo>
    </div>
  );
}

// Envia o formulário e mostra o erro da API, se houver.
function useEnvio(acao) {
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  async function enviar(e) {
    e.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      await acao();
    } catch (err) {
      setErro(err.message);
    } finally {
      setEnviando(false);
    }
  }
  return { erro, setErro, enviando, enviar };
}

function CampoSenhaNova({ senha, setSenha, confirmacao, setConfirmacao, rotulo = 'Senha' }) {
  return (
    <>
      <label>
        {rotulo}
        <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} minLength={8} autoComplete="new-password" required />
        <small className="suave">Pelo menos 8 caracteres.</small>
      </label>
      <label>
        Repita a senha
        <input type="password" value={confirmacao} onChange={(e) => setConfirmacao(e.target.value)} autoComplete="new-password" required />
      </label>
    </>
  );
}

function Login({ identificador, setIdentificador, aoEntrar, aoEsqueci }) {
  const [senha, setSenha] = useState('');
  const { erro, enviando, enviar } = useEnvio(async () => {
    aoEntrar(await api.post('/login', { identificador, senha }));
  });
  return (
    <Moldura titulo="Entrar" aoEnviar={enviar}>
      <label>
        E-mail ou WhatsApp
        <input value={identificador} onChange={(e) => setIdentificador(e.target.value)} autoComplete="username" autoFocus required />
      </label>
      <label>
        Senha
        <input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="current-password" required />
      </label>
      {erro && <p className="erro">{erro}</p>}
      <button className="botao primario" disabled={enviando}>{enviando ? 'Entrando…' : 'Entrar'}</button>
      <button type="button" className="link" onClick={aoEsqueci}>Esqueci minha senha</button>
    </Moldura>
  );
}

function PrimeiroAcesso({ aoCriar }) {
  const [form, setForm] = useState({ nome: '', whatsapp: '', email: '' });
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const alterar = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));
  const { erro, setErro, enviando, enviar } = useEnvio(async () => {
    if (senha !== confirmacao) return setErro('As senhas não são iguais');
    aoCriar(await api.post('/conta/primeiro-acesso', { ...form, senha }));
  });
  return (
    <Moldura titulo="Criar a conta do dono" aoEnviar={enviar}>
      <p className="suave">Bem-vindo! Crie a conta de quem administra o restaurante. Depois você cadastra a equipe.</p>
      <label>Seu nome<input value={form.nome} onChange={alterar('nome')} autoComplete="name" autoFocus required /></label>
      <label>
        WhatsApp
        <input value={form.whatsapp} onChange={alterar('whatsapp')} placeholder="(92) 99999-0000" inputMode="tel" autoComplete="tel" />
        <small className="suave">Recebe o código se você esquecer a senha, e uma cópia dos pedidos.</small>
      </label>
      <label>
        <span>E-mail <span className="suave">(opcional)</span></span>
        <input type="email" value={form.email} onChange={alterar('email')} autoComplete="email" />
      </label>
      <CampoSenhaNova senha={senha} setSenha={setSenha} confirmacao={confirmacao} setConfirmacao={setConfirmacao} />
      {erro && <p className="erro">{erro}</p>}
      <button className="botao primario" disabled={enviando}>{enviando ? 'Criando…' : 'Criar conta'}</button>
    </Moldura>
  );
}

function EsqueciSenha({ envio, identificador, setIdentificador, aoEntrar, aoUsarRecuperacao, aoVoltar }) {
  const [enviadoPor, setEnviadoPor] = useState(null);
  const [codigo, setCodigo] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const semEnvio = !envio.whatsapp && !envio.email;

  const pedir = useEnvio(async () => {
    const resposta = await api.post('/conta/esqueci', { identificador });
    setEnviadoPor(resposta.envio);
  });
  const redefinir = useEnvio(async () => {
    if (senha !== confirmacao) return redefinir.setErro('As senhas não são iguais');
    aoEntrar(await api.post('/conta/redefinir', { identificador, codigo, senha }));
  });

  if (semEnvio) {
    return (
      <Moldura titulo="Esqueci minha senha">
        <p>O WhatsApp do sistema está desconectado e o envio de e-mail não está configurado.</p>
        <p className="suave">Use o código de recuperação que você anotou ao criar a conta. Se for alguém da equipe, peça ao dono para definir uma senha nova.</p>
        <button type="button" className="botao primario" onClick={aoUsarRecuperacao}>Usar código de recuperação</button>
        <button type="button" className="link" onClick={aoVoltar}>Voltar</button>
      </Moldura>
    );
  }

  if (!enviadoPor) {
    const canais = [envio.whatsapp && 'WhatsApp', envio.email && 'e-mail'].filter(Boolean).join(' e ');
    return (
      <Moldura titulo="Esqueci minha senha" aoEnviar={pedir.enviar}>
        <p className="suave">Vamos mandar um código de 6 dígitos por {canais} para o contato cadastrado na sua conta.</p>
        <label>
          E-mail ou WhatsApp da conta
          <input value={identificador} onChange={(e) => setIdentificador(e.target.value)} autoFocus required />
        </label>
        {pedir.erro && <p className="erro">{pedir.erro}</p>}
        <button className="botao primario" disabled={pedir.enviando}>{pedir.enviando ? 'Enviando…' : 'Enviar código'}</button>
        <button type="button" className="link" onClick={aoUsarRecuperacao}>Tenho o código de recuperação</button>
        <button type="button" className="link" onClick={aoVoltar}>Voltar</button>
      </Moldura>
    );
  }

  return (
    <Moldura titulo="Digite o código" aoEnviar={redefinir.enviar}>
      <p className="suave">
        Se existir uma conta com esse contato, o código chega em instantes pelo WhatsApp
        {enviadoPor.email && ' ou e-mail'} cadastrado. Ele vale por 10 minutos.
      </p>
      <label>
        Código
        <input value={codigo} onChange={(e) => setCodigo(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus required />
      </label>
      <CampoSenhaNova rotulo="Senha nova" senha={senha} setSenha={setSenha} confirmacao={confirmacao} setConfirmacao={setConfirmacao} />
      {redefinir.erro && <p className="erro">{redefinir.erro}</p>}
      <button className="botao primario" disabled={redefinir.enviando}>{redefinir.enviando ? 'Salvando…' : 'Trocar senha e entrar'}</button>
      <button type="button" className="link" onClick={() => setEnviadoPor(null)}>Não recebi, enviar de novo</button>
      <button type="button" className="link" onClick={aoUsarRecuperacao}>Usar código de recuperação</button>
    </Moldura>
  );
}

function Recuperar({ identificador, setIdentificador, aoEntrar, aoVoltar }) {
  const [codigoRecuperacao, setCodigoRecuperacao] = useState('');
  const [senha, setSenha] = useState('');
  const [confirmacao, setConfirmacao] = useState('');
  const { erro, setErro, enviando, enviar } = useEnvio(async () => {
    if (senha !== confirmacao) return setErro('As senhas não são iguais');
    aoEntrar(await api.post('/conta/recuperar', { identificador, codigoRecuperacao, senha }));
  });
  return (
    <Moldura titulo="Código de recuperação" aoEnviar={enviar}>
      <p className="suave">É o código de 16 letras e números que apareceu quando a conta foi criada.</p>
      <label>
        E-mail ou WhatsApp da conta
        <input value={identificador} onChange={(e) => setIdentificador(e.target.value)} required />
      </label>
      <label>
        Código de recuperação
        <input value={codigoRecuperacao} onChange={(e) => setCodigoRecuperacao(e.target.value)} placeholder="abcd-efgh-jkmn-pqrs" autoComplete="off" required />
      </label>
      <CampoSenhaNova rotulo="Senha nova" senha={senha} setSenha={setSenha} confirmacao={confirmacao} setConfirmacao={setConfirmacao} />
      {erro && <p className="erro">{erro}</p>}
      <button className="botao primario" disabled={enviando}>{enviando ? 'Salvando…' : 'Trocar senha e entrar'}</button>
      <button type="button" className="link" onClick={aoVoltar}>Voltar</button>
    </Moldura>
  );
}

export function CodigoRecuperacao({ codigo, aoContinuar, textoBotao = 'Entrar no painel' }) {
  const [anotei, setAnotei] = useState(false);
  const [copiado, setCopiado] = useState(false);
  async function copiar() {
    try {
      await navigator.clipboard.writeText(codigo);
      setCopiado(true);
    } catch {
      // navegador sem acesso à área de transferência: o código está na tela
    }
  }
  return (
    <Moldura titulo="Anote seu código de recuperação">
      <p className="suave">
        Se você esquecer a senha e o WhatsApp ou o e-mail não funcionarem, este código troca a senha.
        Ele aparece só agora. Guarde em um lugar seguro, fora do computador.
      </p>
      <code className="codigo-recuperacao">{codigo}</code>
      <button type="button" className="botao fantasma" onClick={copiar}>{copiado ? 'Copiado ✓' : 'Copiar código'}</button>
      <label className="caixa-marcar">
        <input type="checkbox" checked={anotei} onChange={(e) => setAnotei(e.target.checked)} />
        Anotei o código em um lugar seguro
      </label>
      <button type="button" className="botao primario" disabled={!anotei} onClick={aoContinuar}>{textoBotao}</button>
    </Moldura>
  );
}
