# Eliseu Codinhoto

## Como editar e publicar

1. Edite o site no Cursor. O arquivo principal é `index.html`.
2. Abra um pull request.
3. Os checks do PR rodam sozinhos: HTML, links e arquivos internos, e ausência de overflow horizontal em 320, 375 e 1280 px nos quatro idiomas (pt, en, es, it). Se algo quebrar, o PR falha.
4. Merge na `master`: o GitHub Pages publica o site em cerca de 1–2 minutos.
5. Os PDFs do currículo (`/resume.pdf`, `/resume-pt.pdf`, `/resume-es.pdf`, `/resume-it.pdf`) são gerados de novo automaticamente a partir da página do currículo.

## Cliques nos links dos apps

- As páginas de link (como `/piano-cascade/link`) usam `/link.js`, que soma os cliques no Firestore, sem cookies nem dados pessoais.
- Os números ficam no [Firestore do projeto piano-cascade](https://console.firebase.google.com/project/piano-cascade/firestore/databases/-default-/data/~2Flinks~2Fpiano-cascade): o total de cada app em `links` e o de cada dia em `dias`.
- Para um app novo: use `<script src="/link.js" data-app="nome" defer></script>` na página, `data-store` nos botões e o nome do app em `scripts/firebase/firestore.rules`. Publique as regras com `firebase deploy --only firestore:rules --project piano-cascade`, dentro de `scripts/firebase`.
