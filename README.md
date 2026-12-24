# 🏰 Arkhron — Bastion Manager — Foundry VTT

[Português (Brasil)](README.md) · [English](README-EN.md) · [Español](README-ES.md) · [Русский](README-RU.md) · [Deutsch](README-DE.md) · [Français](README-FR.md) · [Italiano](README-IT.md)

Gerencie bastiões compartilhados e acompanhe instalações, pessoal, produção e tesouraria em D&D5e.

## ✨ Por que usar?

Concentre a administração da base do grupo, do progresso das ordens à venda da produção.

## 🎯 Principais recursos

- 🏰 **Painel do bastião** — Vincule personagens, capa e cena e acompanhe o dia local, tesouraria e atividade.
- 🛠️ **Instalações nativas** — Consulte instalações, contrate pessoal e emita ordens disponíveis pelo sistema.
- 👥 **Habitantes** — Recrute trabalhadores, guardas e residentes, com vínculo opcional a um NPC do mundo.
- 📦 **Oficina** — Organize lotes por produto, prazo e custo, e venda o estoque produzido.
- 📅 **Avanço de dias** — Atualize a produção e o progresso das ordens dos personagens vinculados.

## ⚙️ Compatibilidade

| Requisito | Versão |
| --- | --- |
| Foundry VTT | 13.341 até V14 (faixa declarada no manifesto) |
| Arkhron — Bastion Manager | 0.4.1 |
| D&D5e | 5.0.4 ou superior |
| [Arkhron Hub](https://github.com/DMArkhron/Arkhron-Hub) | 0.8.5 ou superior |

## 📦 Instalação

1. Na tela inicial do Foundry, abra **Módulos Adicionais → Instalar Módulo**.
2. Cole o endereço abaixo no campo **Manifest URL**.
3. Clique em **Instalar** e aguarde o download.
4. Abra o mundo e ative o **Arkhron Hub** e o **Arkhron — Bastion Manager** em **Gerenciar Módulos**.

```text
https://raw.githubusercontent.com/DMArkhron/Arkhron-Bastion-Manager/main/module.json
```

### Instalação manual

1. Baixe o [ZIP da versão 0.4.1](https://github.com/DMArkhron/Arkhron-Bastion-Manager/releases/download/v0.4.1/arkhron-bastion-manager-v0.4.1.zip).
2. Com o Foundry fechado, extraia o conteúdo para `Data/modules/arkhron-bastion-manager`.
3. Confira se o manifesto está em `Data/modules/arkhron-bastion-manager/module.json`.
4. Abra o Foundry e ative o módulo no mundo.

## 🎮 Primeiros passos

- No Hub, abra **Bastion Manager** como mestre e crie um bastião.
- Vincule os proprietários e configure instalações, pessoal e oficina.
- Antes de avançar dias, confira os lotes e ordens pendentes.

O dia e o saldo do bastião são locais. Os proprietários vinculados podem consultar o bastião conforme as permissões, e o mestre administra o conjunto. Testes: `node --test tests/*.test.mjs`.

## 🔄 Atualizações

Use **Atualizar** em **Módulos Adicionais** na tela inicial do Foundry. Confira a compatibilidade do manifesto e consulte as [releases](https://github.com/DMArkhron/Arkhron-Bastion-Manager/releases) quando houver notas da versão.

## 🐛 Problemas e sugestões

Abra uma [**Issue**](https://github.com/DMArkhron/Arkhron-Bastion-Manager/issues) e inclua, quando possível:

- As versões do Foundry, do sistema de jogo e do módulo.
- Os passos para reproduzir o problema.
- Uma captura de tela ou mensagem relevante.
- Os outros módulos ativos no mundo.

## 👤 Créditos

**Desenvolvido por DM Arkhron** como módulo independente para o Foundry VTT.

## Licença

[Licença Arkhron de uso e distribuição gratuita v1.0](LICENSE.md)

Uso em mesas pagas e comissionadas é permitido. A venda de cópias e a cobrança pelo acesso ao módulo ou sistema exigem autorização. Os termos se aplicam aos materiais autorais de DM Arkhron. As licenças de terceiros e os termos das versões já distribuídas continuam aplicáveis.

[Português (Brasil)](LICENSE.md) · [English](LICENSES/Arkhron.en.md) · [Español](LICENSES/Arkhron.es.md) · [Русский](LICENSES/Arkhron.ru.md) · [Deutsch](LICENSES/Arkhron.de.md) · [Français](LICENSES/Arkhron.fr.md) · [Italiano](LICENSES/Arkhron.it.md)
