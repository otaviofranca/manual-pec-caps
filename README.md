# Manual PEC · CAPS AD (app instalável)

App do manual do PEC e-SUS APS para a equipe do CAPS AD II Dr. Clidenor (Teresina).
Funciona no navegador, pode ser **instalado no Android e no iPhone** (PWA), funciona **sem internet** e,
a cada alteração publicada, mostra nos aparelhos o aviso **“Nova versão do manual disponível · Atualizar”**.

- App: `https://SEU-USUARIO.github.io/manual-pec-caps/`
- Painel de edição: `https://SEU-USUARIO.github.io/manual-pec-caps/admin/`

---

## 1. Publicar pela primeira vez (uma vez só)

1. No GitHub, crie um repositório **público** chamado `manual-pec-caps` (vazio, sem README).
2. Envie esta pasta para ele:
   ```bash
   cd manual-pec-caps
   git init -b main
   git add .
   git commit -m "Primeira versão do app do manual"
   git remote add origin https://github.com/SEU-USUARIO/manual-pec-caps.git
   git push -u origin main
   ```
3. No repositório: **Settings › Pages › Build and deployment › Source: GitHub Actions**.
4. Abra a aba **Actions** e espere o fluxo **Publicar o manual** ficar verde (1 a 2 minutos).
   Se ele rodou antes do passo 3 e falhou, clique nele e em **Re-run jobs**.
5. Em `admin/config.yml`, troque `SEU-USUARIO` pelo seu usuário do GitHub e envie (`git commit` + `git push`).

## 2. Como atualizar o manual

Toda alteração enviada para a branch `main` publica uma versão nova sozinha (GitHub Actions).
O script `ferramentas/build.py` gera o número da versão, a lista de arquivos para uso sem internet e o `sw.js`.

### Opção A: você, direto no repositório
- Módulos: `conteudo/modulos/*.json` (um arquivo por módulo).
- Imagens: `conteudo/imagens/` (prefira `.webp` ou `.png`, com largura de 800 a 1200 px).
- Novidades: `conteudo/novidades.json`. Mude `versao_conteudo` para os aparelhos mostrarem “O manual foi atualizado”.
- Para testar no computador antes de enviar:
  ```bash
  python3 ferramentas/build.py
  python3 -m http.server 8000      # abra http://localhost:8000
  ```

### Opção B: pelo painel de edição (sem saber programar)
1. Quem vai editar precisa de uma conta no GitHub com acesso de escrita ao repositório
   (**Settings › Collaborators › Add people**).
2. Essa pessoa cria um **token** uma vez:
   GitHub › foto › **Settings › Developer settings › Personal access tokens › Fine-grained tokens › Generate new token**
   - Repository access: **Only select repositories** › `manual-pec-caps`
   - Permissions › Repository permissions › **Contents: Read and write**
   - Validade: até 1 ano (anote a data para renovar).
3. Abra `…/manual-pec-caps/admin/`, clique em **Sign in with Token** e cole o token.
4. Edite e clique em **Save**. Em 1 a 2 minutos a versão nova está publicada.

Dicas do painel:
- **Figura**: envie o print, escreva a legenda e cadastre os **números** (x e y em %).
  Para achar x e y, use no app **Mais › Ferramenta para quem edita** e toque no ponto da imagem.
- **Quadro de destaque**: escolha a cor (Atenção, Exemplo, Combinar, Faça, Não faça).
- O token fica guardado só no navegador de quem editou. Não compartilhe o token.

## 3. Como a atualização chega aos aparelhos
1. Cada publicação gera uma versão nova do `sw.js` (service worker).
2. Quando a pessoa abre o app com internet, ele baixa a versão nova em segundo plano.
3. Aparece o aviso **Nova versão do manual disponível**. Ao tocar em **Atualizar**, o app recarrega com o conteúdo novo.
4. Sem internet, o app abre a última versão baixada.

## 4. Estrutura
```
index.html, css/, js/app.js     app (sem framework, sem etapa de build)
js/marked.js                    conversor de Markdown (MIT)
sw.template.js                  modelo do service worker (o build gera sw.js)
manifest.webmanifest, icones/   instalação (Android e iPhone)
conteudo/modulos/*.json         o manual
conteudo/imagens/               prints (CPF, CNS e nomes cobertos)
conteudo/novidades.json         “O que mudou”
admin/                          painel de edição (Sveltia CMS)
ferramentas/build.py            prepara a versão (roda no GitHub Actions)
.github/workflows/publicar.yml  publica no GitHub Pages
```

## 5. Se algo der errado
- **O aviso “Nova versão” aparece e o botão não faz nada:** feche todas as abas e janelas do app e abra de novo.
  A partir desta versão, se a troca não acontecer em 4 segundos, o app baixa o manual de novo sozinho.
  Também dá para usar **Mais › Baixar o manual de novo**.
- **A versão nova não chega aos aparelhos:** confira em **Settings › Pages** se a fonte é **GitHub Actions**
  (não “Deploy from a branch”) e se o fluxo **Publicar o manual** está verde na aba **Actions**.
  Sem ele, o `sw.js` não muda e os aparelhos não percebem a atualização.

## 6. Cuidados
- Não coloque dados de pacientes reais no manual. Cubra CPF, CNS e nomes nos prints.
- O repositório e o app são públicos (link aberto).
