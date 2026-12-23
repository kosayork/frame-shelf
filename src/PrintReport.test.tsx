import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { buildFrame, initial, type FrameConfig } from './frame'
import { parseProject } from './projects'
import { ReportBody } from './PrintReport'
import example from '../docs/cutting-example.json'

function report(config: FrameConfig) {
  const { parts, warnings } = buildFrame(config)
  const markup = renderToStaticMarkup(<ReportBody name="棚の設計" {...{ config, parts, warnings }}/>)
  const text = markup.replace(/<[^>]+>/g, '')
  expect(text).toContain('構造未検証・加工前に接合部および実寸確認')
  for (const view of ['正面図', '右側面図', '平面図']) expect(text).toContain(view)
  const table = text.split('購入する原材料')[0]
  for (const part of parts) expect(table).toContain(part.id)
  return text
}

describe('印刷用の資料', () => {
  it('木取りの順番、切りしろ、端材と棚板の隙間を反映する', () => {
    const { config } = parseProject(JSON.stringify(example))
    const text = report(config)
    for (const label of ['棚板奥行き 178', '全52点', '20本', '1枚目', '未割当　0点',
      '端材合計 3,256 mm', '1,105 → 1,408 → 1,711', '上から 721', '1,800 × 186', '7 × 910'])
      expect(text).toContain(label)
  })
  it('規格なしのときも未割当部材をIDと理由付きで表示する', () => {
    const text = report({ ...initial, materials: { ...initial.materials, stocks: [] } })
    const missing = text.split('未割当　42点')[1]
    expect(missing).toContain('材種・厚さ')
    for (const part of buildFrame(initial).parts) expect(missing).toContain(part.id)
  })
  it('一部だけ割り当てられた場合も不足の理由とIDを残す', () => {
    const { config } = parseProject(JSON.stringify(example))
    config.materials.stocks[0].quantity = 1
    const text = report(config)
    expect(text).toContain('割当済み 5 / 52点')
    expect(text).toContain('未割当　47点')
    expect(text).toContain('登録した数量では不足します')
  })
})
