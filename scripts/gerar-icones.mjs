// Gera os ícones da aplicação (PNG) a partir de public/favicon.svg.
// Uso: npm run icones:gerar   (precisa do Google Chrome ou do Microsoft Edge instalado)
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')
const destino = join(raiz, 'public', 'icones')
const MARINHO = '#002060'
const svg = await readFile(join(raiz, 'public', 'favicon.svg'), 'utf8')
// O "C" do favicon, sem o fundo, para o poder redimensionar dentro da zona segura dos ícones maskable
const tracado = svg.match(/<path[^>]*\/>/)?.[0]
if (!tracado) throw new Error('Não encontrei o traçado em public/favicon.svg')

/** Quadrado azul com o "C"; "escala" é a fração do lado ocupada pelo desenho. */
function pagina(lado, { arredondar, escala }) {
  const raio = arredondar ? lado * 0.1875 : 0
  const tam = lado * escala
  const desvio = (lado - tam) / 2
  return `<!doctype html><html><body style="margin:0;background:transparent">
<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 ${lado} ${lado}">
  <rect width="${lado}" height="${lado}" rx="${raio}" fill="${MARINHO}"/>
  <g transform="translate(${desvio} ${desvio}) scale(${tam / 64})">${tracado}</g>
</svg></body></html>`
}

const icones = [
  { ficheiro: 'icone-192.png', lado: 192, arredondar: true, escala: 1 },
  { ficheiro: 'icone-512.png', lado: 512, arredondar: true, escala: 1 },
  // Maskable: o sistema recorta a forma, por isso o desenho fica dentro dos 80% centrais
  { ficheiro: 'icone-maskable-512.png', lado: 512, arredondar: false, escala: 0.6 },
  // iOS aplica os seus próprios cantos arredondados
  { ficheiro: 'apple-touch-icon.png', lado: 180, arredondar: false, escala: 0.8 },
]

await mkdir(destino, { recursive: true })
let navegador
for (const canal of ['chrome', 'msedge']) {
  try {
    navegador = await chromium.launch({ channel: canal })
    break
  } catch {
    // tenta o seguinte
  }
}
if (!navegador) throw new Error('Instale o Google Chrome ou o Microsoft Edge para gerar os ícones.')

for (const i of icones) {
  const p = await navegador.newPage({ viewport: { width: i.lado, height: i.lado } })
  await p.setContent(pagina(i.lado, i))
  await writeFile(join(destino, i.ficheiro), await p.screenshot({ omitBackground: true }))
  await p.close()
  console.log('gerado', i.ficheiro)
}
await navegador.close()
