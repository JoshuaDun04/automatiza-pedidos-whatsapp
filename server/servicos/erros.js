// Erro causado por dados inválidos de quem chamou (vira HTTP 400 na API).
class ErroValidacao extends Error {}

// Senha ou código errado: além do 400, conta para o limite de tentativas.
class ErroCredencial extends ErroValidacao {}

class NaoEncontrado extends Error {}

module.exports = { ErroValidacao, ErroCredencial, NaoEncontrado };
