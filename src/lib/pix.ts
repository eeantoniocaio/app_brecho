// Gera o "Pix copia e cola" (BR Code estático) com valor, conforme o padrão do Banco Central.
// Não passa por nenhum intermediário: o texto é montado aqui e vira QR Code na tela.

const campo = (id: string, valor: string) => id + String(valor.length).padStart(2, '0') + valor

const semAcento = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 ]/g, '').trim()

function crc16(texto: string): string {
  let crc = 0xffff
  for (let i = 0; i < texto.length; i++) {
    crc ^= texto.charCodeAt(i) << 8
    for (let b = 0; b < 8; b++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

export interface DadosPix {
  chave: string
  nome: string
  cidade: string
  valorCentavos: number
  identificador?: string
}

export function gerarPix({ chave, nome, cidade, valorCentavos, identificador }: DadosPix): string {
  const txid = (identificador ?? '***').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***'
  const corpo =
    campo('00', '01') +
    campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', chave.trim())) +
    campo('52', '0000') +
    campo('53', '986') +
    campo('54', (valorCentavos / 100).toFixed(2)) +
    campo('58', 'BR') +
    campo('59', semAcento(nome).slice(0, 25) || 'BRECHO') +
    campo('60', semAcento(cidade).slice(0, 15) || 'BRASIL') +
    campo('62', campo('05', txid)) +
    '6304'
  return corpo + crc16(corpo)
}
