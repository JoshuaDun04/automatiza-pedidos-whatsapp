// Carregado antes de cada arquivo de teste (node --import): banco em memória,
// sem arquivo de log e sem WhatsApp. Cada arquivo roda em um processo próprio,
// então cada um começa com um banco limpo (com o cardápio de exemplo).
process.env.ARQUIVO_BANCO = ':memory:';
process.env.LOG = 'desligado';
process.env.WHATSAPP = 'desligado';
process.env.PAINEL_SENHA = 'senha-de-teste';
process.env.SEGREDO_SESSAO = 'segredo-de-teste';
