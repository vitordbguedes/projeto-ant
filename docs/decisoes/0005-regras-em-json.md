# 5. Pesos e catálogo fora do código

**Contexto.** Os pesos do risco são uma hipótese de negócio. Cada operação teria os seus, e mudar um peso não pode depender de quem programa.

**Opções.** Constantes no código; tela de configuração; arquivo versionado.

**Decisão.** Um arquivo, `spec/rules.json`, com número de versão. Cada caso aberto grava no livro a versão das regras que o abriu.

**Consequência.** Dá para saber com que regra uma decisão antiga foi tomada. Quem muda um peso precisa subir a versão e refazer a evidência, e o teste automático reprova se esquecer da segunda parte.
