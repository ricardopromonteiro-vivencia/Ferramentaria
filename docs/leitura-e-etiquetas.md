# Leitura de códigos e etiquetas

## Como a ferramenta é identificada

Cada ferramenta tem um **código interno** (único) e, opcionalmente, um **ID de rastreamento** (único), que é o valor lido de um QR, código de barras ou tag NFC. Ao ler um código, a aplicação procura primeiro o ID de rastreamento e depois o código interno, sem distinguir maiúsculas.

Isto permite usar códigos de barras ou tags que já existam: basta escrever o valor no campo "ID de rastreamento". Se ler um código que não existe, o responsável ou administrador tem a opção "Criar ferramenta com este código".

## Ler (todos os utilizadores)

Menu "Ler código", com três modos:

| Modo | Funciona em | Notas |
| --- | --- | --- |
| Câmara | Telemóvel, tablet e computador, com HTTPS | Lê QR, Code 128, Code 39, EAN-13, EAN-8, UPC-A, ITF e DataMatrix. O browser pede permissão no primeiro uso. |
| NFC | Chrome para Android | Lê o conteúdo da tag e, se não corresponder a nenhuma ferramenta, o número de série da tag (com e sem ":"). |
| Pesquisa manual | Todos | Por código, ID, nome, local ou pessoa em posse. |

Depois de identificada, a ferramenta mostra o estado e os botões de levantar, devolver, atribuir ou transferir. O código fica no endereço (`/ler?codigo=...`), por isso a leitura de uma etiqueta com a câmara nativa do telemóvel, ou de uma tag NFC, abre diretamente a ferramenta na aplicação (depois do início de sessão).

## Etiquetas QR (administrador e responsável)

Menu "Etiquetas". Escolha as ferramentas (uma, várias, ou todas as visíveis depois de filtrar) e o formato:

- **Folha A4, 21 etiquetas de 63,5 x 38,1 mm** (3 x 7, formato comum de folhas autocolantes). Imprima a 100% de escala, sem ajustar à página.
- **Rolo, 62 x 29 mm**, uma etiqueta por página, para impressoras de etiquetas.

Cada etiqueta tem o código QR, o código interno e o nome. O QR contém a ligação `https://<endereço da aplicação>/ler?codigo=<código>`. Se a ferramenta não tiver ID de rastreamento, usa-se o código interno. Se mudar o código interno de uma ferramenta que usa essa regra, tem de reimprimir a etiqueta.

**Endereço da aplicação.** As ligações usam o endereço do browser. Gere as etiquetas a partir do endereço publicado (Netlify), não de `localhost`. Para fixar um endereço, defina `VITE_APP_URL` (por exemplo `https://ferramentaria.netlify.app`) nas variáveis do Netlify. Se mudar o domínio mais tarde, as etiquetas antigas deixam de abrir a aplicação, mas continuam a ser lidas dentro da aplicação, que só usa o código.

## Tags NFC (administrador e responsável)

Na ficha da ferramenta, cartão "Código e etiqueta": "Gravar tag NFC" escreve a mesma ligação da etiqueta QR na próxima tag aproximada do telemóvel. Só está disponível no Chrome para Android. Use tags NTAG213 ou superiores.

O iPhone não lê nem grava NFC por browser. No iPhone, use a câmara ou a pesquisa manual. A câmara nativa do iPhone lê as etiquetas QR e abre a aplicação.
