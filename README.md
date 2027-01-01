# Eliseu Codinhoto

## Como editar e publicar

1. Edite o site no Cursor. O arquivo principal é `index.html`.
2. Abra um pull request.
3. Os checks do PR rodam sozinhos: HTML, links e arquivos internos, e ausência de overflow horizontal em 320, 375 e 1280 px nos quatro idiomas (pt, en, es, it). Se algo quebrar, o PR falha.
4. Merge na `master`: o GitHub Pages publica o site em cerca de 1–2 minutos.
5. Os PDFs do currículo (`/resume.pdf`, `/resume-pt.pdf`, `/resume-es.pdf`, `/resume-it.pdf`) são gerados de novo automaticamente a partir da página do currículo.

## Cliques nos links dos apps

- As páginas de link (`/piano-cascade/link` e `/calculadora/link`) usam `/link.js`, que soma os cliques no Firestore, sem dados pessoais. O navegador só guarda que já foi contado, para separar pessoas (`pessoas`) de aberturas (`total`).
- Os números ficam no [Firestore do projeto piano-cascade](https://console.firebase.google.com/project/piano-cascade/firestore/databases/-default-/data/~2Flinks~2Fpiano-cascade): o total de cada app em `links`, o de cada dia em `dias` e o de cada origem em `origens`.
- Para saber de onde veio o clique, ponha a origem no link: `?utm_source=instagram&utm_campaign=natal` ou `?src=grupo-x`. Sem origem no link, vale o app ou site que abriu a página. O Google Play recebe a origem e a campanha (`referrer`), e o Analytics guarda de onde veio cada instalação; a App Store não tem isso por pessoa. Para testar sem contar: `?teste`. Os robôs que se identificam no navegador contam só em `robos`. Para ir direto a uma loja em qualquer aparelho, como nos botões do portfólio: `loja=ios` ou `loja=android`.
- Para um app novo: use `<script src="/link.js" data-app="nome" defer></script>` na página, `data-store` nos botões e o nome do app em `scripts/firebase/firestore.rules`. Publique as regras com `firebase deploy --only firestore:rules --project piano-cascade`, dentro de `scripts/firebase`.
- As opiniões que o app do Piano recebe ficam em `feedback/<app>/mensagens`, no mesmo Firestore: qualquer um cria, só quem está em `acesso` lê, e apagar é pelo console. Aparecem na aba Opiniões do portal. As de versões que ainda não estavam à venda contam como teste e ficam fora da média: no iPhone vale a data da App Store, no Android a hora em que a primeira pessoa usou a versão.
- O portal **Métricas** fica em `/metricas` (`/cliques` leva para lá), com login do Google. Junta estes cliques e o resumo do Google Analytics dos dois apps, que uma tarefa do repositório privado do Piano Cascade grava de hora em hora em `metricas/<app>`, no Firestore. A aba Assinaturas lê `metricas/<app>-assinaturas`, que o servidor de cada app grava já somado, sem os testes; para ligar em outro app, ponha o nome dele em `modules`, em `metricas/entrar.js`. A aba Regiões mostra estados e cidades, sem configurar nada, e um mapa que abre as jornadas de cada lugar; o desenho, `metricas/mapa.json`, sai do IBGE com `python3 scripts/mapa.py`. Os filtros por dia, uso e quem paga valem em Uso do app, Jornadas, Regiões e Acessórios: com um deles ligado, `metricas/filtros.js` soma tudo de novo a partir de `metricas/<app>-jornadas`. A aba Acessórios mostra quem usa o app com e sem algo ligado ao aparelho, como um teclado; para ligar em outro app, ponha os eventos dele em `acessorio`, em `functions/metricas/copiar.js` do Piano, e o nome em `modules`. A comparação entre quem paga e quem não paga, na mesma aba, usa os tipos de `pagantes`, no mesmo arquivo. Só lê quem está na coleção `acesso` do Firestore: um documento por e-mail, criado no console.
