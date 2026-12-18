import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export async function extractPdfText(file) {
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  try {
    const document = await loadingTask.promise
    if (document.numPages > 40) throw new Error('PDF is over the 40-page import limit. Export only the timetable pages and try again.')
    const lines = []
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber)
      const content = await page.getTextContent()
      const fragments = content.items
        .filter((item) => 'str' in item && item.str.trim())
        .map((item) => ({ text: item.str.trim(), x: item.transform[4], y: item.transform[5] }))
        .sort((a, b) => b.y - a.y || a.x - b.x)
      let currentY = null
      let currentLine = []
      fragments.forEach((fragment) => {
        if (currentY !== null && Math.abs(fragment.y - currentY) > 3) {
          lines.push(currentLine.join(' '))
          currentLine = []
        }
        currentY = fragment.y
        currentLine.push(fragment.text)
      })
      if (currentLine.length) lines.push(currentLine.join(' '))
      page.cleanup()
    }
    return lines.join('\n')
  } finally {
    await loadingTask.destroy()
  }
}
