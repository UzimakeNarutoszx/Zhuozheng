import { writeFile } from 'node:fs/promises'
import { planSvgMarkup } from '../src/utils/garden-plan-art.js'

const out = process.argv[2] || '/tmp/zhuozheng-plan.svg'
await writeFile(out, planSvgMarkup())
console.log('wrote', out)
