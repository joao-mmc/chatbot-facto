# Chatbot Facto

Modelo de conversa guiada para qualificação inicial de leads, versão 0.1.0. O visitante responde às perguntas, revisa as informações e pode baixar um resumo em JSON.

O fluxo reúne nome, empresa, necessidade e prazo, oferece um contato opcional e termina com a revisão e o resumo. É um ponto de partida para adaptar o atendimento ao seu negócio.

## Executar localmente

É necessário ter Node.js 22 ou superior. O projeto não tem dependências externas nem exige chaves de API.

```sh
git clone https://github.com/joao-mmc/chatbot-facto.git
cd chatbot-facto
npm start
```

Abra [http://localhost:4177](http://localhost:4177) no navegador. `npm run dev` inicia o mesmo servidor local.

Para executar os testes:

```sh
npm test
```

O servidor usa `127.0.0.1:4177` por padrão. A variável `PORT` aceita uma porta de 1 a 65535. Se precisar alterar `HOST`, os valores aceitos são `127.0.0.1`, `localhost` e `::1`; o servidor permanece restrito ao próprio computador.

## Funcionamento e dados

A conversa segue regras locais no navegador. Esta versão não usa um modelo de IA e não se conecta ao WhatsApp, a um CRM ou a outros serviços.

As respostas ficam apenas na memória da aba. Atualizar ou fechar a página apaga a conversa; baixar o resumo salva uma cópia JSON no dispositivo por ação do usuário. O servidor entrega os arquivos da interface e a rota `/health`, sem receber ou armazenar as respostas.

## Adaptar as perguntas

Edite as perguntas, etapas e regras de validação em [`src/chatbot.mjs`](src/chatbot.mjs). A interface e as interações ficam em [`public/app.mjs`](public/app.mjs); o layout e os estilos ficam em [`public/index.html`](public/index.html) e [`public/styles.css`](public/styles.css).

Depois de alterar o fluxo, execute `npm test` e confira uma conversa completa no navegador, incluindo a revisão, o contato opcional e o download do resumo.

## Contribuir

Abra uma issue descrevendo o problema ou a melhoria. Para enviar uma alteração, crie um fork, faça uma mudança com escopo claro e abra um pull request explicando o comportamento esperado e a verificação realizada. Ajuste os testes quando mudar regras do fluxo ou o comportamento do servidor.

## Licença

O código é distribuído sob a [licença MIT](LICENSE). Essa licença se aplica ao software; não concede direitos sobre marcas de terceiros.
