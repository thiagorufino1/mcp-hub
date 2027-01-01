export type AppLocale = "pt-BR" | "en";

export type TranslationKey =
  | "inspector.notification"
  | "inspector.protocolNote"
  | "inspector.subscribeNote"
  | "inspector.unsubscribe"
  | "inspector.subscribe"
  | "inspector.template"
  | "inspector.read"
  | "inspector.getPrompt"
  | "inspector.failed"
  | "inspector.result"
  | "inspector.approvalNote"
  | "inspector.approval"
  | "inspector.running"
  | "inspector.run"
  | "inspector.badJson"
  | "inspector.required"
  | "inspector.noArguments"
  | "inspector.arguments"
  | "inspector.toolOff"
  | "inspector.off"
  | "inspector.listErrors"
  | "inspector.instructions"
  | "inspector.serverInfo"
  | "inspector.protocol"
  | "inspector.info"
  | "inspector.prompts"
  | "inspector.resources"
  | "inspector.tools"
  | "inspector.empty"
  | "inspector.notConnected"
  | "inspector.enableFirst"
  | "inspector.disconnected"
  | "inspector.connected"
  | "inspector.disconnect"
  | "inspector.connect"
  | "inspector.server"
  | "inspector.addServer"
  | "inspector.description"
  | "log.source.inspector"
  | "log.source.chat"
  | "log.source.test"
  | "log.source.check"
  | "prompt.order"
  | "prompt.copyDefault"
  | "prompt.default"
  | "dictation.failed"
  | "dictation.network"
  | "dictation.denied"
  | "dictation.stop"
  | "dictation.listening"
  | "attach.tooMany"
  | "attach.tooLarge"
  | "attach.unsupported"
  | "auth.locked"
  | "mcp.signInAgain"
  | "mcp.needsAuth"
  | "image.label"
  | "image.load"
  | "models.add"
  | "models.empty"
  | "models.description"
  | "models.untested"
  | "models.inUse"
  | "models.name"
  | "models.namePlaceholder"
  | "models.select"
  | "models.manage"
  | "mcp.managerDescription"
  | "mcp.manage"
  | "mcp.status.disabled"
  | "mcp.status.testing"
  | "mcp.status.connecting"
  | "mcp.status.connected"
  | "mcp.status.error"
  | "mcp.status.untested"
  | "mcp.expand"
  | "mcp.enableToTest"
  | "mcp.enableToList"
  | "mcp.tools"
  | "mcp.col.tool"
  | "mcp.col.description"
  | "mcp.col.enabled"
  | "mcp.col.policy"
  | "mcp.col.details"
  | "mcp.inputSchema"
  | "mcp.outputSchema"
  | "mcp.noDescription"
  | "mcp.auth.none"
  | "play.selectAll"
  | "play.selectNone"
  | "play.about"
  | "play.copied"
  | "log.copy"
  | "log.copyAll"
  | "usage.description"
  | "usage.overTime"
  | "usage.empty"
  | "usage.table"
  | "usage.time"
  | "usage.model"
  | "usage.server"
  | "usage.all"
  | "usage.serverNote"
  | "usage.health"
  | "usage.firstToken"
  | "usage.toolCalls"
  | "usage.failures"
  | "usage.errors"
  | "about.description"
  | "about.purpose"
  | "backup.title"
  | "backup.description"
  | "backup.export"
  | "backup.exportNote"
  | "backup.passwordOptional"
  | "backup.password"
  | "backup.withSecrets"
  | "backup.withoutSecrets"
  | "backup.exported"
  | "backup.import"
  | "backup.importNote"
  | "backup.choose"
  | "backup.new"
  | "backup.replace"
  | "backup.restoreAllow"
  | "backup.replacePrompt"
  | "backup.usePrompt"
  | "backup.restoreSignIns"
  | "backup.trustAddresses"
  | "backup.confirmAddress"
  | "backup.preferences"
  | "backup.imported"
  | "backup.missing"
  | "backup.invalid"
  | "backup.newer"
  | "backup.wrongPassword"
  | "backup.passwordNeeded"
  | "diag.action"
  | "diag.title"
  | "diag.running"
  | "diag.copy"
  | "diag.details"
  | "diag.probableCause"
  | "diag.passed"
  | "diag.failed"
  | "diag.warning"
  | "diag.skipped"
  | "diag.step.configuration"
  | "diag.step.endpoint"
  | "diag.step.auth"
  | "diag.step.model"
  | "diag.step.streaming"
  | "diag.step.tools"
  | "diag.step.latency"
  | "diag.step.connection"
  | "diag.step.handshake"
  | "diag.step.capabilities"
  | "diag.step.resources"
  | "diag.step.prompts"
  | "diag.step.shutdown"
  | "diag.cause.timeout"
  | "diag.cause.certificate"
  | "diag.cause.command"
  | "diag.cause.unreachable"
  | "diag.cause.auth"
  | "diag.cause.notFound"
  | "diag.cause.rateLimit"
  | "about.features"
  | "about.providers"
  | "about.version"
  | "about.author"
  | "about.license"
  | "import.valid"
  | "import.empty"
  | "import.willRename"
  | "import.line"
  | "import.column"
  | "import.examples"
  | "import.example.http"
  | "import.example.httpNote"
  | "import.example.load"
  | "import.error.syntax"
  | "import.error.noServers"
  | "import.error.tooMany"
  | "import.error.notObject"
  | "import.error.missingTarget"
  | "import.error.both"
  | "import.error.command"
  | "import.error.args"
  | "import.error.env"
  | "import.error.headers"
  | "import.error.url"
  | "import.error.type"
  | "import.error.typeConflict"
  | "play.cancelled"
  | "play.usagePartial"
  | "play.usageUnknown"
  | "play.usageIncomplete"
  | "play.session"
  | "play.confirmTitle"
  | "play.confirmNote"
  | "play.promptEmpty"
  | "play.use"
  | "play.loading"
  | "play.thinking"
  | "chart.other"
  | "conversation.copy"
  | "conversation.you"
  | "conversation.assistant"
  | "conversation.tool"
  | "conversation.attachment"
  | "conversation.chart"
  | "chart.drawing"
  | "play.mcpHealth.off"
  | "play.mcpHealth.ok"
  | "play.mcpHealth.pending"
  | "play.mcpHealth.error"
  | "llm.fillAll"
  | "llm.field.apiKey"
  | "llm.field.model"
  | "llm.field.endpoint"
  | "llm.field.deployment"
  | "llm.field.apiVersion"
  | "llm.field.accessKeyId"
  | "llm.field.secretKey"
  | "llm.field.sessionToken"
  | "llm.field.region"
  | "llm.field.modelId"
  | "llm.field.baseUrl"
  | "play.playground"
  | "play.systemPrompt"
  | "play.usage"
  | "play.expand"
  | "play.collapse"
  | "play.promptOn"
  | "play.promptOff"
  | "play.requests"
  | "play.usageNote"
  | "play.repo"
  | "play.noTools"
  | "play.calls"
  | "play.logs"
  | "play.validating"
  | "play.models"
  | "play.mcp"
  | "play.newChat"
  | "play.inspect"
  | "play.close"
  | "play.noModel"
  | "play.addModel"
  | "play.addServer"
  | "play.noServers"
  | "play.tools"
  | "play.edit"
  | "play.remove"
  | "play.retest"
  | "play.enabled"
  | "play.ask"
  | "play.allow"
  | "play.mixed"
  | "mcp.group.read"
  | "mcp.group.write"
  | "play.block"
  | "play.allowOnce"
  | "play.deny"
  | "play.denied"
  | "play.running"
  | "play.done"
  | "play.failed"
  | "play.waiting"
  | "play.args"
  | "play.result"
  | "play.raw"
  | "play.copy"
  | "play.regenerate"
  | "play.placeholder"
  | "play.send"
  | "play.stop"
  | "play.attach"
  | "play.dictate"
  | "play.removeAttachment"
  | "play.noCalls"
  | "play.hello"
  | "play.listTools"
  | "play.tryTool"
  | "play.chart"
  | "theme.label"
  | "theme.light"
  | "theme.dark"
  | "theme.system"
  | "language.label"
  | "language.pt"
  | "language.en"
  | "sidebar.connected"
  | "sidebar.promptTitle"
  | "sidebar.addPrompt"
  | "sidebar.removePrompt"
  | "sidebar.promptDialogTitle"
  | "sidebar.promptDialogDescription"
  | "sidebar.promptField"
  | "sidebar.promptPlaceholder"
  | "sidebar.cancel"
  | "sidebar.save"
  | "sidebar.add"
  | "sidebar.test"
  | "sidebar.saving"
  | "sidebar.fillBeforeTest"
  | "sidebar.fillBeforeSave"
  | "sidebar.testFailed"
  | "sidebar.networkError"
  | "sidebar.saveFailed"
  | "sidebar.input"
  | "sidebar.output"
  | "sidebar.total"
  | "extras.prompts"
  | "extras.resources"
  | "extras.arguments"
  | "extras.insert"
  | "log.button"
  | "log.description"
  | "log.refresh"
  | "log.clear"
  | "log.routine"
  | "log.empty"
  | "import.button"
  | "import.description"
  | "import.file"
  | "import.confirm"
  | "import.close"
  | "import.done"
  | "import.unexpanded"
  // MCP Dialog
  | "mcp.editTitle"
  | "mcp.addTitle"
  | "mcp.description"
  | "mcp.name"
  | "mcp.transport"
  | "mcp.command"
  | "mcp.args"
  | "mcp.addArg"
  | "mcp.env"
  | "mcp.addEnv"
  | "mcp.addHeader"
  | "mcp.customHeaders"
  | "mcp.customHeadersHint"
  | "mcp.authentication"
  | "mcp.authenticationHint"
  | "mcp.appName"
  | "mcp.clientIdPlaceholder"
  | "mcp.scopePlaceholder"
  | "mcp.validating"
  | "mcp.sseUrlLabel"
  | "mcp.errorName"
  | "mcp.errorCommand"
  | "mcp.errorUrl"
  | "mcp.saveFailed"
  | "mcp.stdio.hint"
  | "mcp.sse.hint"
  | "mcp.http.hint"
  // LLM Dialog / Section
  | "llm.editTitle"
  | "llm.addTitle"
  | "llm.description"
  | "llm.provider"
  // Chat Shell
  | "chat.mcpConnectFailed"
  // Error Boundary
  | "error.title"
  | "error.retry";
  // Topbar

type TranslationTable = Record<TranslationKey, string>;

export const translations: Record<AppLocale, TranslationTable> = {
  "pt-BR": {
    "play.cancelled": "Cancelada",
    "play.usagePartial": "parcial",
    "play.usageUnknown": "consumo não informado",
    "play.usageIncomplete": "Parcial: houve resposta interrompida ou o provedor não informou o consumo de alguma chamada.",
    "play.session": "Sessão",
    "play.confirmTitle": "Remover?",
    "play.confirmNote": "Esta ação não pode ser desfeita.",
    "play.promptEmpty": "Nenhum prompt próprio. O padrão do app está em uso.",
    "play.use": "Usar",
    "play.loading": "Carregando…",
    "play.thinking": "Pensando…",
    "chart.other": "Outros",
    "conversation.copy": "Copiar conversa",
    "conversation.you": "Você",
    "conversation.assistant": "Assistente",
    "conversation.tool": "Ferramenta",
    "conversation.attachment": "Anexo",
    "conversation.chart": "Gráfico",
    "chart.drawing": "Desenhando gráfico…",
    "play.mcpHealth.off": "Desativado",
    "play.mcpHealth.ok": "Servidores conectados",
    "play.mcpHealth.pending": "Conectando…",
    "play.mcpHealth.error": "Falha na conexão",
    "llm.fillAll": "Preencha todos os campos para testar.",
    "llm.field.apiKey": "Chave de API",
    "llm.field.model": "Modelo",
    "llm.field.endpoint": "Endpoint",
    "llm.field.deployment": "Nome do deployment",
    "llm.field.apiVersion": "Versão da API",
    "llm.field.accessKeyId": "ID da chave de acesso",
    "llm.field.secretKey": "Chave de acesso secreta",
    "llm.field.sessionToken": "Token de sessão (só em credencial temporária)",
    "llm.field.region": "Região",
    "llm.field.modelId": "ID do modelo",
    "llm.field.baseUrl": "URL base",
    "play.playground": "Playground",
    "play.systemPrompt": "System Prompt",
    "play.usage": "Consumo",
    "play.expand": "Expandir menu",
    "play.collapse": "Recolher menu",
    "play.promptOn": "System Prompt ativo",
    "play.promptOff": "Prompt padrão",
    "play.requests": "Chamadas ao modelo",
    "play.usageNote": "Soma desde que a página foi aberta. Só conta o que o provedor informa.",
    "play.repo": "Repositório no GitHub",
    "play.noTools": "Nenhuma ferramenta disponível. Ative um servidor MCP.",
    "play.calls": "Chamadas",
    "play.logs": "Logs MCP",
    "play.validating": "Testando conexão…",
    "play.models": "Modelos",
    "play.mcp": "Servidores MCP",
    "play.newChat": "Nova conversa",
    "play.inspect": "Inspeção",
    "play.close": "Fechar",
    "play.noModel": "Escolher modelo",
    "play.addModel": "Adicione um modelo para começar a conversar.",
    "play.addServer": "Adicionar",
    "play.noServers": "Nenhum servidor ainda. Adicione o primeiro ou importe um mcp.json.",
    "play.tools": "ferramentas",
    "play.edit": "Editar",
    "play.remove": "Remover",
    "play.retest": "Testar de novo",
    "play.enabled": "Ativo",
    "play.ask": "Requer aprovação",
    "play.allow": "Permitir sempre",
    "play.mixed": "Personalizado",
    "mcp.group.read": "Ferramentas somente leitura",
    "mcp.group.write": "Ferramentas de gravação/exclusão",
    "play.block": "Bloquear",
    "play.allowOnce": "Permitir uma vez",
    "play.deny": "Negar",
    "play.denied": "Negada",
    "play.running": "Executando",
    "play.done": "Concluída",
    "play.failed": "Falhou",
    "play.waiting": "Aguardando aprovação",
    "play.args": "Argumentos",
    "play.result": "Resultado",
    "play.raw": "JSON bruto",
    "play.copy": "Copiar",
    "play.regenerate": "Gerar de novo",
    "play.placeholder": "Escreva uma mensagem…",
    "play.send": "Enviar",
    "play.stop": "Parar",
    "play.attach": "Anexar arquivo",
    "play.dictate": "Ditar",
    "play.removeAttachment": "Remover anexo",
    "play.noCalls": "Nenhuma ferramenta foi chamada nesta conversa.",
    "play.hello": "O que vamos testar?",
    "play.listTools": "Quais ferramentas você tem?",
    "play.tryTool": "Teste uma ferramenta e explique o resultado.",
    "play.chart": "Mostre um gráfico de exemplo.",
    "models.add": "Adicionar modelo",
    "models.empty": "Nenhum modelo configurado ainda.",
    "models.description": "Configurações de LLM salvas.",
    "models.untested": "Não testado",
    "models.inUse": "Em uso",
    "models.name": "Nome da configuração",
    "models.namePlaceholder": "Opcional. Se vazio, usa o nome do modelo.",
    "models.select": "Modelo",
    "models.manage": "Gerenciar modelos",
    "mcp.managerDescription": "Servidores, suas ferramentas e regras de aprovação.",
    "mcp.manage": "Gerenciar servidores MCP",
    "mcp.status.disabled": "Desativado",
    "mcp.status.testing": "Testando…",
    "mcp.status.connecting": "Conectando…",
    "mcp.status.connected": "Conectado",
    "mcp.status.error": "Falhou",
    "mcp.status.untested": "Não testado",
    "mcp.expand": "Mostrar detalhes",
    "mcp.enableToTest": "Ative o servidor para testá-lo",
    "mcp.enableToList": "Ative o servidor para listar as ferramentas.",
    "mcp.tools": "Ferramentas",
    "mcp.col.tool": "Ferramenta",
    "mcp.col.description": "Descrição",
    "mcp.col.enabled": "Ativa",
    "mcp.col.policy": "Aprovação",
    "mcp.col.details": "Detalhes",
    "mcp.inputSchema": "Schema de entrada",
    "mcp.outputSchema": "Schema de saída",
    "mcp.noDescription": "Sem descrição.",
    "mcp.auth.none": "Nenhuma",
    "play.selectAll": "Selecionar todos",
    "play.selectNone": "Selecionar nenhum",
    "play.about": "Sobre",
    "play.copied": "Copiado",
    "log.copy": "Copiar entrada",
    "log.copyAll": "Copiar o log completo",
    "usage.description": "Tokens usados nesta sessão. Nada é salvo.",
    "usage.overTime": "Ao longo do tempo",
    "usage.empty": "Nenhum consumo ainda.",
    "usage.table": "Ver como tabela",
    "usage.time": "Horário",
    "usage.model": "Modelo",
    "usage.server": "Servidor MCP",
    "usage.all": "Todos",
    "usage.serverNote": "Contam as requisições que chamaram ferramentas deste servidor.",
    "usage.health": "Diagnóstico",
    "usage.firstToken": "Primeiro token (média)",
    "usage.toolCalls": "Chamadas de ferramentas",
    "usage.failures": "Falhas de ferramentas",
    "usage.errors": "Erros",
    "about.description": "O que esta aplicação faz.",
    "about.purpose": "Uma aplicação local para testar LLMs com servidores MCP e ver o que acontece em cada chamada.",
    "backup.title": "Backup",
    "backup.description": "Guarde as configurações num arquivo e traga de volta depois de reiniciar.",
    "backup.export": "Exportar",
    "backup.exportNote": "Modelos, servidores MCP, ferramentas, políticas, System Prompt, idioma e tema.",
    "backup.passwordOptional": "Senha para incluir as chaves (mínimo 8)",
    "backup.password": "Senha do arquivo",
    "backup.withSecrets": "Chaves e segredos vão cifrados com a senha. Sem ela o arquivo não abre.",
    "backup.withoutSecrets": "Sem senha, nenhuma chave ou segredo vai para o arquivo.",
    "backup.exported": "Arquivo gerado.",
    "backup.import": "Importar",
    "backup.importNote": "Você vê o conteúdo antes. Os servidores entram desativados.",
    "backup.choose": "Escolher arquivo",
    "backup.new": "Novo",
    "backup.replace": "Substituir",
    "backup.restoreAllow": "Restaurar regras \"Sempre permitir\"",
    "backup.replacePrompt": "Substituir meu System Prompt",
    "backup.usePrompt": "Usar o System Prompt do arquivo",
    "backup.restoreSignIns": "Usar os logins (OAuth) salvos no arquivo",
    "backup.trustAddresses": "Conheço os endereços dos modelos e quero enviar as conversas para eles",
    "backup.confirmAddress": "O arquivo tem um modelo com endereço novo. Confira o endereço e confirme antes de importar.",
    "backup.preferences": "Restaurar idioma e tema",
    "backup.imported": "Importação concluída",
    "backup.missing": "Faltam chaves ou segredos em",
    "backup.invalid": "Este arquivo não é um backup válido.",
    "backup.newer": "O arquivo é de uma versão mais nova do app.",
    "backup.wrongPassword": "Senha incorreta ou arquivo alterado.",
    "backup.passwordNeeded": "Informe a senha do arquivo.",
    "diag.action": "Diagnosticar",
    "diag.title": "Diagnóstico",
    "diag.running": "Verificando cada etapa…",
    "diag.copy": "Copiar relatório",
    "diag.details": "Detalhes técnicos",
    "diag.probableCause": "Causa provável",
    "diag.passed": "Aprovado",
    "diag.failed": "Falhou",
    "diag.warning": "Atenção",
    "diag.skipped": "Não se aplica",
    "diag.step.configuration": "Configuração",
    "diag.step.endpoint": "Endereço do provedor",
    "diag.step.auth": "Autenticação",
    "diag.step.model": "Modelo ou deployment",
    "diag.step.streaming": "Streaming",
    "diag.step.tools": "Ferramentas",
    "diag.step.latency": "Latência",
    "diag.step.connection": "Conexão",
    "diag.step.handshake": "Handshake e versão do protocolo",
    "diag.step.capabilities": "Capacidades",
    "diag.step.resources": "Recursos",
    "diag.step.prompts": "Prompts",
    "diag.step.shutdown": "Encerramento",
    "diag.cause.timeout": "Não houve resposta no tempo limite.",
    "diag.cause.certificate": "O certificado TLS não foi aceito.",
    "diag.cause.command": "O comando não foi encontrado.",
    "diag.cause.unreachable": "Nada respondeu no endereço. Confira a URL e a rede.",
    "diag.cause.auth": "Chave ou token recusado, ou sem permissão.",
    "diag.cause.notFound": "Modelo, deployment ou caminho não encontrado.",
    "diag.cause.rateLimit": "Limite de uso ou cota atingido.",
    "about.features": "Converse com modelos de vários provedores e troque de modelo na mesma conversa.\nConecte servidores MCP via stdio, SSE ou Streamable HTTP, com suporte a OAuth e importação de mcp.json.\nUse ferramentas, prompts e recursos de vários servidores MCP na mesma conversa.\nAtive ou desative cada ferramenta e escolha quando suas chamadas exigem aprovação.\nVeja gráficos e tabelas nas respostas e envie anexos.\nExecute ferramentas MCP direto no Inspector, por formulário ou JSON, sem usar um modelo.\nInspecione os argumentos, resultados, erros e duração das chamadas MCP.\nAcompanhe os tokens usados e o tempo por resposta, com um gráfico de consumo da sessão.\nExporte e importe sua configuração, com as chaves protegidas por senha.\nDiagnostique a conexão de modelos e servidores MCP, etapa por etapa.",
    "about.providers": "Provedores de LLM",
    "about.version": "Versão",
    "about.author": "Autor",
    "about.license": "Licença",
    "import.valid": "Configuração válida",
    "import.empty": "Cole ou carregue um mcp.json.",
    "import.willRename": "já existe; será importado como",
    "import.line": "Linha",
    "import.column": "coluna",
    "import.examples": "Exemplos (servidor MCP Everything)",
    "import.example.http": "Streamable HTTP",
    "import.example.httpNote": "Antes, rode: npx -y @modelcontextprotocol/server-everything streamableHttp",
    "import.example.load": "Carregar",
    "import.error.syntax": "isto não é um JSON válido.",
    "import.error.noServers": "esperado um objeto \"mcpServers\" com pelo menos um servidor.",
    "import.error.tooMany": "são suportados até 40 servidores MCP.",
    "import.error.notObject": "o servidor precisa ser um objeto.",
    "import.error.missingTarget": "é obrigatório \"command\" (STDIO) ou \"url\" (HTTP).",
    "import.error.both": "use \"command\" ou \"url\", não os dois.",
    "import.error.command": "\"command\" precisa ser um texto não vazio.",
    "import.error.args": "\"args\" precisa ser uma lista de textos.",
    "import.error.env": "\"env\" precisa ser um objeto com valores de texto.",
    "import.error.headers": "\"headers\" precisa ser um objeto com valores de texto.",
    "import.error.url": "\"url\" precisa ser um endereço http ou https.",
    "import.error.type": "\"type\" precisa ser stdio, sse, streamable-http ou http.",
    "import.error.typeConflict": "\"type\" não combina com \"command\" ou \"url\".",
    "theme.label": "Tema",
    "theme.light": "Claro",
    "theme.dark": "Escuro",
    "theme.system": "Sistema",
    "language.label": "Idioma",
    "language.pt": "Português",
    "language.en": "Inglês",
    "sidebar.connected": "Conectado",
    "sidebar.promptTitle": "System Prompt",
    "sidebar.addPrompt": "Adicionar System Prompt",
    "sidebar.removePrompt": "Remover System Prompt",
    "sidebar.promptDialogTitle": "System Prompt",
    "sidebar.promptDialogDescription": "Defina o comportamento base enviado ao modelo antes da conversa.",
    "sidebar.promptField": "System Prompt",
    "sidebar.promptPlaceholder": "Ex.: mostre os dados de forma estruturada e priorize contexto de rede antes de diagnóstico individual.",
    "sidebar.cancel": "Cancelar",
    "sidebar.save": "Salvar",
    "sidebar.add": "Adicionar",
    "sidebar.test": "Testar",
    "sidebar.saving": "Salvando",
    "sidebar.fillBeforeTest": "Preencha todos os campos antes de testar.",
    "sidebar.fillBeforeSave": "Preencha todos os campos antes de salvar.",
    "sidebar.testFailed": "Falha ao conectar.",
    "sidebar.networkError": "Erro de rede ao testar a conexão.",
    "sidebar.saveFailed": "Não foi possível salvar a configuração.",
    "sidebar.input": "Entrada",
    "sidebar.output": "Saída",
    "sidebar.total": "Total",
    "extras.prompts": "Prompts",
    "extras.resources": "Recursos",
    "extras.arguments": "Preencha os argumentos.",
    "extras.insert": "Colocar na mensagem",
    "log.button": "Log MCP",
    "log.description": "Mensagens trocadas com o servidor, só na memória. Campos com senha ou token são mascarados, mas o conteúdo das respostas pode ter dados sensíveis.",
    "log.refresh": "Atualizar",
    "log.clear": "Limpar",
    "log.routine": "Mostrar verificações automáticas",
    "log.empty": "Nenhuma mensagem ainda.",
    "import.button": "Importar mcp.json",
    "import.description": "Escolha o arquivo ou cole o conteúdo. Os servidores entram desativados: ative um por um depois de revisar o comando ou a URL.",
    "import.file": "Escolher arquivo mcp.json",
    "import.confirm": "Importar",
    "import.close": "Fechar",
    "import.done": "Importado e pronto para ativar:",
    "import.unexpanded": "Contêm variáveis ${...} que o app não substitui. Edite antes de ativar:",
    // MCP Dialog
    "mcp.editTitle": "Editar servidor MCP",
    "mcp.addTitle": "Adicionar servidor MCP",
    "mcp.description": "Configure o nome, o transporte e os parâmetros de conexão do servidor MCP.",
    "mcp.name": "Nome",
    "mcp.transport": "Transporte",
    "mcp.command": "Comando executável",
    "mcp.args": "Lista de argumentos",
    "mcp.addArg": "Adicionar argumento",
    "mcp.env": "Variáveis de ambiente",
    "mcp.addEnv": "Adicionar variável de ambiente",
    "mcp.addHeader": "Adicionar cabeçalho",
    "mcp.customHeaders": "Cabeçalhos personalizados",
    "mcp.customHeadersHint": "Cabeçalhos opcionais enviados com requisições MCP remotas.",
    "mcp.authentication": "Autenticação",
    "mcp.authenticationHint": "Autenticação no navegador quando o servidor exigir.",
    "mcp.appName": "Nome do app",
    "mcp.clientIdPlaceholder": "opcional, para clientes pré-registrados",
    "mcp.scopePlaceholder": "opcional, separado por espaço",
    "mcp.validating": "Validando MCP…",
    "mcp.sseUrlLabel": "URL do endpoint SSE",
    "mcp.errorName": "Defina um nome para o servidor MCP.",
    "mcp.errorCommand": "Informe o comando do servidor MCP.",
    "mcp.errorUrl": "Informe a URL do servidor MCP.",
    "mcp.saveFailed": "Não foi possível validar o servidor MCP.",
    "mcp.stdio.hint": "Servidor MCP local executado via comando.",
    "mcp.sse.hint": "Endpoint remoto via Server-Sent Events.",
    "mcp.http.hint": "Servidor MCP via HTTP com streaming.",
    // LLM Dialog / Section
    "llm.editTitle": "Editar configuração de LLM",
    "llm.addTitle": "Adicionar LLM",
    "llm.description": "Escolha o provedor, informe as credenciais e teste a conexão antes de salvar.",
    "llm.provider": "Provedor",
    // Chat Shell
    "chat.mcpConnectFailed": "Falha ao conectar ao MCP.",
    // Error Boundary
    "error.title": "Algo deu errado",
    "error.retry": "Tentar novamente",
    // Topbar
    "image.label": "Imagem",
    "image.load": "Carregar de",
    "mcp.needsAuth": "A autorização expirou ou foi recusada. Entre novamente.",
    "mcp.signInAgain": "Entrar novamente",
    "auth.locked": "Acesso não autorizado. Abra o app pelo link mostrado no terminal.",
    "attach.unsupported": "formato não suportado. Use imagem, PDF ou arquivo de texto.",
    "attach.tooLarge": "maior que 5 MB.",
    "attach.tooMany": "no máximo 5 arquivos por mensagem.",
    "dictation.listening": "Ouvindo…",
    "dictation.stop": "Parar ditado",
    "dictation.denied": "O navegador não liberou o microfone. Permita o acesso nas configurações do site.",
    "dictation.network": "O serviço de reconhecimento de voz do navegador não respondeu.",
    "dictation.failed": "O ditado falhou.",
    "prompt.default": "System Prompt padrão",
    "prompt.copyDefault": "Copiar o System Prompt padrão",
    "prompt.order": "Enviado sempre, nesta ordem: este texto, depois o seu prompt, depois a lista dos servidores MCP em uso e suas ferramentas.",
    "log.source.check": "automático",
    "log.source.test": "manual",
    "log.source.chat": "chat",
    "log.source.inspector": "inspector",
    "inspector.description": "Teste o servidor MCP direto, sem modelo e sem gastar tokens.",
    "inspector.server": "Servidor",
    "inspector.addServer": "Adicionar servidor",
    "inspector.connect": "Conectar",
    "inspector.disconnect": "Desconectar",
    "inspector.connected": "Conectado",
    "inspector.disconnected": "Desconectado",
    "inspector.enableFirst": "Este servidor está desativado. Ative-o para inspecionar.",
    "inspector.notConnected": "Conecte-se ao servidor para ver o que ele oferece.",
    "inspector.empty": "O servidor não oferece nada aqui.",
    "inspector.tools": "Ferramentas",
    "inspector.resources": "Recursos",
    "inspector.prompts": "Prompts",
    "inspector.info": "Servidor",
    "inspector.protocol": "Protocolo",
    "inspector.serverInfo": "Informações do servidor",
    "inspector.instructions": "Instruções do servidor (conteúdo não confiável)",
    "inspector.listErrors": "Listagens que falharam",
    "inspector.off": "desativada",
    "inspector.toolOff": "Esta ferramenta está desativada e não pode ser executada.",
    "inspector.arguments": "Argumentos",
    "inspector.noArguments": "Sem argumentos.",
    "inspector.required": "obrigatório",
    "inspector.badJson": "Os argumentos precisam ser um objeto JSON válido.",
    "inspector.run": "Executar",
    "inspector.running": "Executando…",
    "inspector.approval": "Aprovar a execução?",
    "inspector.approvalNote": "Serão usados exatamente estes argumentos.",
    "inspector.result": "Resultado",
    "inspector.failed": "Falhou",
    "inspector.getPrompt": "Obter prompt",
    "inspector.read": "Ler recurso",
    "inspector.template": "template",
    "inspector.subscribe": "Assinar",
    "inspector.unsubscribe": "Cancelar assinatura",
    "inspector.subscribeNote": "Os avisos de mudança aparecem na aba Protocolo ao atualizar.",
    "inspector.protocolNote": "Só o que o Inspector gerou. Textos longos são cortados.",
    "inspector.notification": "Notificação",
  },
  en: {
    "play.playground": "Playground",
    "play.systemPrompt": "System Prompt",
    "play.cancelled": "Cancelled",
    "play.usagePartial": "partial",
    "play.usageUnknown": "usage not reported",
    "play.usageIncomplete": "Partial: a reply was stopped or the provider did not report the usage of a call.",
    "play.session": "Session",
    "play.confirmTitle": "Remove?",
    "play.confirmNote": "This cannot be undone.",
    "play.promptEmpty": "No custom prompt. The app default is in use.",
    "play.use": "Use",
    "play.loading": "Loading…",
    "play.thinking": "Thinking…",
    "chart.other": "Other",
    "conversation.copy": "Copy conversation",
    "conversation.you": "You",
    "conversation.assistant": "Assistant",
    "conversation.tool": "Tool",
    "conversation.attachment": "Attachment",
    "conversation.chart": "Chart",
    "chart.drawing": "Drawing chart…",
    "play.mcpHealth.off": "Disabled",
    "play.mcpHealth.ok": "Servers connected",
    "play.mcpHealth.pending": "Connecting…",
    "play.mcpHealth.error": "Connection failed",
    "llm.fillAll": "Fill in every field to test.",
    "llm.field.apiKey": "API key",
    "llm.field.model": "Model",
    "llm.field.endpoint": "Endpoint",
    "llm.field.deployment": "Deployment name",
    "llm.field.apiVersion": "API version",
    "llm.field.accessKeyId": "Access key ID",
    "llm.field.secretKey": "Secret access key",
    "llm.field.sessionToken": "Session token (temporary credentials only)",
    "llm.field.region": "Region",
    "llm.field.modelId": "Model ID",
    "llm.field.baseUrl": "Base URL",
    "play.usage": "Usage",
    "play.expand": "Expand sidebar",
    "play.collapse": "Collapse sidebar",
    "play.promptOn": "System Prompt active",
    "play.promptOff": "Default prompt",
    "play.requests": "Model requests",
    "play.usageNote": "Total since the page was opened. Only what the provider reports is counted.",
    "play.repo": "GitHub repository",
    "play.noTools": "No tools available. Enable an MCP server.",
    "play.calls": "Calls",
    "play.logs": "MCP logs",
    "play.validating": "Testing connection…",
    "play.models": "Models",
    "play.mcp": "MCP servers",
    "play.newChat": "New chat",
    "play.inspect": "Inspector",
    "play.close": "Close",
    "play.noModel": "Choose a model",
    "play.addModel": "Add a model to start chatting.",
    "play.addServer": "Add",
    "play.noServers": "No servers yet. Add one or import an mcp.json.",
    "play.tools": "tools",
    "play.edit": "Edit",
    "play.remove": "Remove",
    "play.retest": "Test again",
    "play.enabled": "Enabled",
    "play.ask": "Needs approval",
    "play.allow": "Always allow",
    "play.mixed": "Custom",
    "mcp.group.read": "Read-only tools",
    "mcp.group.write": "Write/delete tools",
    "play.block": "Block",
    "play.allowOnce": "Allow once",
    "play.deny": "Deny",
    "play.denied": "Denied",
    "play.running": "Running",
    "play.done": "Done",
    "play.failed": "Failed",
    "play.waiting": "Waiting for approval",
    "play.args": "Arguments",
    "play.result": "Result",
    "play.raw": "Raw JSON",
    "play.copy": "Copy",
    "play.regenerate": "Regenerate",
    "play.placeholder": "Write a message…",
    "play.send": "Send",
    "play.stop": "Stop",
    "play.attach": "Attach file",
    "play.dictate": "Dictate",
    "play.removeAttachment": "Remove attachment",
    "play.noCalls": "No tool was called in this conversation.",
    "play.hello": "What are we testing?",
    "play.listTools": "Which tools do you have?",
    "play.tryTool": "Try one tool and explain the result.",
    "play.chart": "Show a sample chart.",
    "models.add": "Add model",
    "models.empty": "No model configured yet.",
    "models.description": "Saved LLM configurations.",
    "models.untested": "Not tested",
    "models.inUse": "In use",
    "models.name": "Configuration name",
    "models.namePlaceholder": "Optional. The model name is used if empty.",
    "models.select": "Model",
    "models.manage": "Manage models",
    "mcp.managerDescription": "Servers, their tools and approval rules.",
    "mcp.manage": "Manage MCP servers",
    "mcp.status.disabled": "Disabled",
    "mcp.status.testing": "Testing…",
    "mcp.status.connecting": "Connecting…",
    "mcp.status.connected": "Connected",
    "mcp.status.error": "Failed",
    "mcp.status.untested": "Not tested",
    "mcp.expand": "Show details",
    "mcp.enableToTest": "Enable the server to test it",
    "mcp.enableToList": "Enable the server to list its tools.",
    "mcp.tools": "Tools",
    "mcp.col.tool": "Tool",
    "mcp.col.description": "Description",
    "mcp.col.enabled": "Enabled",
    "mcp.col.policy": "Approval policy",
    "mcp.col.details": "Details",
    "mcp.inputSchema": "Input schema",
    "mcp.outputSchema": "Output schema",
    "mcp.noDescription": "No description.",
    "mcp.auth.none": "None",
    "play.selectAll": "Select all",
    "play.selectNone": "Select none",
    "play.about": "About",
    "play.copied": "Copied",
    "log.copy": "Copy entry",
    "log.copyAll": "Copy full log",
    "usage.description": "Tokens used in this session. Nothing is saved.",
    "usage.overTime": "Over time",
    "usage.empty": "No usage yet.",
    "usage.table": "Show as table",
    "usage.time": "Time",
    "usage.model": "Model",
    "usage.server": "MCP server",
    "usage.all": "All",
    "usage.serverNote": "Counts the requests that called tools of this server.",
    "usage.health": "Health",
    "usage.firstToken": "First token (average)",
    "usage.toolCalls": "Tool calls",
    "usage.failures": "Tool failures",
    "usage.errors": "Errors",
    "about.description": "What this application does.",
    "about.purpose": "A local application to try LLMs with MCP servers and see what happens in each call.",
    "backup.title": "Backup",
    "backup.description": "Keep your settings in a file and bring them back after a restart.",
    "backup.export": "Export",
    "backup.exportNote": "Models, MCP servers, tools, policies, System Prompt, language and theme.",
    "backup.passwordOptional": "Password to include the keys (8 or more)",
    "backup.password": "File password",
    "backup.withSecrets": "Keys and secrets are encrypted with the password. The file does not open without it.",
    "backup.withoutSecrets": "Without a password, no key or secret goes into the file.",
    "backup.exported": "File created.",
    "backup.import": "Import",
    "backup.importNote": "You see the content first. Servers are added disabled.",
    "backup.choose": "Choose file",
    "backup.new": "New",
    "backup.replace": "Replace",
    "backup.restoreAllow": "Restore \"Always allow\" rules",
    "backup.replacePrompt": "Replace my System Prompt",
    "backup.usePrompt": "Use the file's System Prompt",
    "backup.restoreSignIns": "Use the sign-ins (OAuth) saved in the file",
    "backup.trustAddresses": "I know the model addresses and want conversations sent to them",
    "backup.confirmAddress": "The file has a model with a new address. Check it and confirm before importing.",
    "backup.preferences": "Restore language and theme",
    "backup.imported": "Import finished",
    "backup.missing": "Keys or secrets are missing in",
    "backup.invalid": "This file is not a valid backup.",
    "backup.newer": "The file is from a newer version of the app.",
    "backup.wrongPassword": "Wrong password, or the file was changed.",
    "backup.passwordNeeded": "Enter the file password.",
    "diag.action": "Diagnose",
    "diag.title": "Diagnosis",
    "diag.running": "Checking each stage…",
    "diag.copy": "Copy report",
    "diag.details": "Technical details",
    "diag.probableCause": "Probable cause",
    "diag.passed": "Passed",
    "diag.failed": "Failed",
    "diag.warning": "Warning",
    "diag.skipped": "Not applicable",
    "diag.step.configuration": "Configuration",
    "diag.step.endpoint": "Provider endpoint",
    "diag.step.auth": "Authentication",
    "diag.step.model": "Model or deployment",
    "diag.step.streaming": "Streaming",
    "diag.step.tools": "Tools",
    "diag.step.latency": "Latency",
    "diag.step.connection": "Connection",
    "diag.step.handshake": "Handshake and protocol version",
    "diag.step.capabilities": "Capabilities",
    "diag.step.resources": "Resources",
    "diag.step.prompts": "Prompts",
    "diag.step.shutdown": "Shutdown",
    "diag.cause.timeout": "No answer within the time limit.",
    "diag.cause.certificate": "The TLS certificate was not accepted.",
    "diag.cause.command": "The command was not found.",
    "diag.cause.unreachable": "Nothing answered at the address. Check the URL and the network.",
    "diag.cause.auth": "The key or token was refused, or lacks permission.",
    "diag.cause.notFound": "Model, deployment or path not found.",
    "diag.cause.rateLimit": "Rate limit or quota reached.",
    "about.features": "Chat with models from several providers and switch models in the same conversation.\nConnect MCP servers over stdio, SSE or Streamable HTTP, with OAuth and mcp.json import.\nUse tools, prompts and resources from several MCP servers in the same conversation.\nTurn each tool on or off and choose when its calls need approval.\nSee charts and tables in replies and send attachments.\nRun MCP tools directly in the Inspector, by form or JSON, without a model.\nInspect the arguments, results, errors and duration of MCP calls.\nFollow the tokens used and the time per reply, with a chart of the session usage.\nExport and import your configuration, with keys protected by a password.\nDiagnose the connection of models and MCP servers, step by step.",
    "about.providers": "LLM providers",
    "about.version": "Version",
    "about.author": "Author",
    "about.license": "License",
    "import.valid": "Valid configuration",
    "import.empty": "Paste or load an mcp.json.",
    "import.willRename": "already exists; it will be imported as",
    "import.line": "Line",
    "import.column": "column",
    "import.examples": "Examples (MCP Everything server)",
    "import.example.http": "Streamable HTTP",
    "import.example.httpNote": "First run: npx -y @modelcontextprotocol/server-everything streamableHttp",
    "import.example.load": "Load",
    "import.error.syntax": "this is not valid JSON.",
    "import.error.noServers": "an \"mcpServers\" object with at least one server is expected.",
    "import.error.tooMany": "up to 40 MCP servers are supported.",
    "import.error.notObject": "the server must be an object.",
    "import.error.missingTarget": "\"command\" (STDIO) or \"url\" (HTTP) is required.",
    "import.error.both": "use \"command\" or \"url\", not both.",
    "import.error.command": "\"command\" must be a non-empty text.",
    "import.error.args": "\"args\" must be a list of texts.",
    "import.error.env": "\"env\" must be an object with text values.",
    "import.error.headers": "\"headers\" must be an object with text values.",
    "import.error.url": "\"url\" must be an http or https address.",
    "import.error.type": "\"type\" must be stdio, sse, streamable-http or http.",
    "import.error.typeConflict": "\"type\" does not match \"command\" or \"url\".",
    "theme.label": "Theme",
    "theme.light": "Light",
    "theme.dark": "Dark",
    "theme.system": "System",
    "language.label": "Language",
    "language.pt": "Portuguese",
    "language.en": "English",
    "sidebar.connected": "Connected",
    "sidebar.promptTitle": "System Prompt",
    "sidebar.addPrompt": "Add System Prompt",
    "sidebar.removePrompt": "Remove System Prompt",
    "sidebar.promptDialogTitle": "System Prompt",
    "sidebar.promptDialogDescription": "Define the base behavior sent to the model before the conversation starts.",
    "sidebar.promptField": "System Prompt",
    "sidebar.promptPlaceholder": "Ex.: present data in structured form and prioritize network context before host-level diagnosis.",
    "sidebar.cancel": "Cancel",
    "sidebar.save": "Save",
    "sidebar.add": "Add",
    "sidebar.test": "Test",
    "sidebar.saving": "Saving",
    "sidebar.fillBeforeTest": "Fill every field before testing.",
    "sidebar.fillBeforeSave": "Fill every field before saving.",
    "sidebar.testFailed": "Connection failed.",
    "sidebar.networkError": "Network error while testing connection.",
    "sidebar.saveFailed": "Could not save configuration.",
    "sidebar.input": "Input",
    "sidebar.output": "Output",
    "sidebar.total": "Total",
    "extras.prompts": "Prompts",
    "extras.resources": "Resources",
    "extras.arguments": "Fill in the arguments.",
    "extras.insert": "Insert into message",
    "log.button": "MCP log",
    "log.description": "Messages exchanged with the server, kept in memory only. Password and token fields are masked, but response content may still hold sensitive data.",
    "log.refresh": "Refresh",
    "log.clear": "Clear",
    "log.routine": "Show automatic checks",
    "log.empty": "No messages yet.",
    "import.button": "Import mcp.json",
    "import.description": "Choose the file or paste its content. Servers are added disabled: enable each one after reviewing its command or URL.",
    "import.file": "Choose mcp.json file",
    "import.confirm": "Import",
    "import.close": "Close",
    "import.done": "Imported and ready to enable:",
    "import.unexpanded": "Contain ${...} variables the app does not expand. Edit them before enabling:",
    // MCP Dialog
    "mcp.editTitle": "Edit MCP server",
    "mcp.addTitle": "Add MCP server",
    "mcp.description": "Configure the server name, transport, and MCP connection parameters.",
    "mcp.name": "Name",
    "mcp.transport": "Transport",
    "mcp.command": "Executable command",
    "mcp.args": "Argument list",
    "mcp.addArg": "Add argument",
    "mcp.env": "Environment variables",
    "mcp.addEnv": "Add environment variable",
    "mcp.addHeader": "Add header",
    "mcp.customHeaders": "Custom headers",
    "mcp.customHeadersHint": "Optional headers sent with remote MCP requests.",
    "mcp.authentication": "Authentication",
    "mcp.authenticationHint": "Browser-based auth when the server requires it.",
    "mcp.appName": "App name",
    "mcp.clientIdPlaceholder": "optional, for pre-registered clients",
    "mcp.scopePlaceholder": "optional, space-separated",
    "mcp.validating": "Validating MCP…",
    "mcp.sseUrlLabel": "SSE endpoint URL",
    "mcp.errorName": "Set a name for the MCP server.",
    "mcp.errorCommand": "Provide the MCP server command.",
    "mcp.errorUrl": "Provide the MCP server URL.",
    "mcp.saveFailed": "Could not validate the MCP server.",
    "mcp.stdio.hint": "Local MCP server executed through a command.",
    "mcp.sse.hint": "Remote endpoint through Server-Sent Events.",
    "mcp.http.hint": "MCP server over HTTP with streaming.",
    // LLM Dialog / Section
    "llm.editTitle": "Edit LLM configuration",
    "llm.addTitle": "Add LLM",
    "llm.description": "Choose the provider, add credentials, and test the connection before saving.",
    "llm.provider": "Provider",
    // Chat Shell
    "chat.mcpConnectFailed": "Failed to connect to MCP.",
    // Error Boundary
    "error.title": "Something went wrong",
    "error.retry": "Try again",
    // Topbar
    "image.label": "Image",
    "image.load": "Load from",
    "mcp.needsAuth": "The authorization expired or was refused. Sign in again.",
    "mcp.signInAgain": "Sign in again",
    "auth.locked": "Not authorized. Open the app with the link shown in the terminal.",
    "attach.unsupported": "unsupported format. Use an image, a PDF or a text file.",
    "attach.tooLarge": "larger than 5 MB.",
    "attach.tooMany": "at most 5 files per message.",
    "dictation.listening": "Listening…",
    "dictation.stop": "Stop dictation",
    "dictation.denied": "The browser did not allow the microphone. Grant access in the site settings.",
    "dictation.network": "The browser's speech recognition service did not answer.",
    "dictation.failed": "Dictation failed.",
    "prompt.default": "Default System Prompt",
    "prompt.copyDefault": "Copy the default System Prompt",
    "prompt.order": "Always sent, in this order: this text, then your prompt, then the list of MCP servers in use and their tools.",
    "log.source.check": "automatic",
    "log.source.test": "manual",
    "log.source.chat": "chat",
    "log.source.inspector": "inspector",
    "inspector.description": "Test an MCP server directly, with no model and no tokens spent.",
    "inspector.server": "Server",
    "inspector.addServer": "Add server",
    "inspector.connect": "Connect",
    "inspector.disconnect": "Disconnect",
    "inspector.connected": "Connected",
    "inspector.disconnected": "Disconnected",
    "inspector.enableFirst": "This server is disabled. Enable it to inspect it.",
    "inspector.notConnected": "Connect to the server to see what it offers.",
    "inspector.empty": "The server offers nothing here.",
    "inspector.tools": "Tools",
    "inspector.resources": "Resources",
    "inspector.prompts": "Prompts",
    "inspector.info": "Server",
    "inspector.protocol": "Protocol",
    "inspector.serverInfo": "Server information",
    "inspector.instructions": "Server instructions (untrusted content)",
    "inspector.listErrors": "Lists that failed",
    "inspector.off": "disabled",
    "inspector.toolOff": "This tool is disabled and cannot run.",
    "inspector.arguments": "Arguments",
    "inspector.noArguments": "No arguments.",
    "inspector.required": "required",
    "inspector.badJson": "Arguments must be a valid JSON object.",
    "inspector.run": "Run",
    "inspector.running": "Running…",
    "inspector.approval": "Approve this call?",
    "inspector.approvalNote": "Exactly these arguments will be used.",
    "inspector.result": "Result",
    "inspector.failed": "Failed",
    "inspector.getPrompt": "Get prompt",
    "inspector.read": "Read resource",
    "inspector.template": "template",
    "inspector.subscribe": "Subscribe",
    "inspector.unsubscribe": "Unsubscribe",
    "inspector.subscribeNote": "Change notifications show up in the Protocol tab when refreshed.",
    "inspector.protocolNote": "Only what the Inspector caused. Long text is cut.",
    "inspector.notification": "Notification",
  },
};

export function translate(locale: AppLocale, key: TranslationKey) {
  return translations[locale][key];
}
