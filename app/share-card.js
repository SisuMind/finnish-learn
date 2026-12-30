/* Offline PNG cards. Height grows for long Finnish sentences and glosses.
   The preview supplies embedded artwork when opened directly from file://. */
(function () {
  const FI = (window.FI = window.FI || {})
  const W = 1080
  const H = 1440
  const C = {
    bg: '#F4F7FB',
    card: '#FFFFFF',
    ink: '#142033',
    muted: '#64748B',
  }
  const FONT = "system-ui, -apple-system, 'PingFang SC', 'Microsoft YaHei', sans-serif"

  function roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2)
    ctx.beginPath()
    ctx.moveTo(x + rr, y)
    ctx.arcTo(x + w, y, x + w, y + h, rr)
    ctx.arcTo(x + w, y + h, x, y + h, rr)
    ctx.arcTo(x, y + h, x, y, rr)
    ctx.arcTo(x, y, x + w, y, rr)
    ctx.closePath()
  }

  function text(ctx, value, x, y, size, color, weight = 500, align = 'left', width = W - 148) {
    ctx.font = `${weight} ${size}px ${FONT}`
    ctx.textAlign = align
    ctx.fillStyle = color
    ctx.fillText(value, x, y, width)
  }

  // Prefer spaces for Finnish and English. A single long compound, or Chinese
  // without spaces, still wraps on a character boundary.
  function wrap(ctx, value, size, weight, width) {
    ctx.font = `${weight} ${size}px ${FONT}`
    const lines = []
    let line = ''
    for (const token of String(value ?? '').split(/(\s+)/)) {
      if (ctx.measureText(line + token).width > width && line.trim()) {
        lines.push(line.trim())
        line = ''
      }
      if (!line && !token.trim()) continue
      for (const ch of token) {
        if (ctx.measureText(line + ch).width > width) { lines.push(line); line = '' }
        line += ch
      }
    }
    if (line.trim()) lines.push(line.trim())
    return lines
  }

  function loadImage(src) {
    return new Promise((resolve) => {
      if (!src) { resolve(null); return }
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => resolve(null)
      img.src = src
    })
  }

  function box(ctx, x, y, w, h, r, color) {
    roundRect(ctx, x, y, w, h, r)
    ctx.fillStyle = color
    ctx.fill()
  }

  // Draw in the outer margin only. Vector snowflakes keep the exported
  // canvas origin-clean and work offline, even with a variable card height.
  // Read the active phase at export time rather than persisting decoration
  // in a share preference or including new fields in the shared data.
  function winterFrame(ctx) {
    const phase = document.documentElement.dataset.holiday
    if (!phase) return
    const bottom = ctx.canvas.height
    ctx.save()
    ctx.strokeStyle = phase === 'winter' ? '#437095' : '#17644f'
    ctx.lineWidth = 4
    roundRect(ctx, 14, 14, W-28, bottom-28, 28)
    ctx.stroke()
    for (const x of [32,W-32]) {
      for (const y of [32,bottom-32]) {
        ctx.save()
        ctx.translate(x,y)
        ctx.strokeStyle = '#b67b1e'
        ctx.lineWidth = 3
        ctx.lineCap = 'round'
        for (let i=0; i<6; i++) {
          ctx.rotate(Math.PI/3)
          ctx.beginPath()
          ctx.moveTo(0,0)
          ctx.lineTo(0,15)
          ctx.moveTo(-4,12)
          ctx.lineTo(0,8)
          ctx.lineTo(4,12)
          ctx.stroke()
        }
        ctx.restore()
      }
    }
    ctx.restore()
  }

  function footer(ctx, atlas, tr) {
    const bottom = ctx.canvas.height
    box(ctx, 74, bottom - 94, 58, 58, 16, '#155ba1')
    text(ctx, 'FI', 103, bottom - 54, 30, 'white', 800, 'center')
    text(ctx, 'Finnish Learn', 150, bottom - 55, 31, C.ink, 700)
    text(ctx, atlas ? tr('share.attribution') : tr('brand.subtitle'), W - 74, bottom - (atlas ? 73 : 56), 23, C.muted, 500, 'right', 620)
    if (atlas) text(ctx, 'creativecommons.org/licenses/by/4.0/ · resized', W - 74, bottom - 43, 20, C.muted, 500, 'right', 620)
  }

  function skyline(ctx, data, image) {
    ctx.drawImage(image, 0, 0, W, 432)
    if (data.lakeCard) {
      const water = ctx.createLinearGradient(0, 0, 0, 432)
      water.addColorStop(0,'#ffe9cb')
      water.addColorStop(.44,'#9ae3f190')
      water.addColorStop(.8,'#207992')
      water.addColorStop(1,'#0b4d6a')
      ctx.fillStyle = water
      ctx.fillRect(0,0,W,432)
      ctx.fillStyle='#e9fffa90'
      for(let i=0;i<42;i++) ctx.fillRect((i*113)%W,348+i*2,16+i%7*9,2)
    }
    const night = data.auroraCard || data.stop.scene === 5
    if (data.auroraCard) {
      const sky = ctx.createLinearGradient(0, 0, W, 420)
      sky.addColorStop(0, '#0c2e56')
      sky.addColorStop(.53, '#165d71cf')
      sky.addColorStop(.69, '#52d6a887')
      sky.addColorStop(.84, '#633baa77')
      sky.addColorStop(1, '#13274555')
      ctx.fillStyle = sky
      ctx.fillRect(0, 0, W, 432)
    }
    const ink = night ? '#effbff' : '#133854'
    const wash = ctx.createLinearGradient(0, 0, 670, 0)
    wash.addColorStop(0, night ? '#10284e' : '#e2f4ff')
    wash.addColorStop(.53, night ? '#10284ee6' : '#e2f4ffe6')
    wash.addColorStop(1, night ? '#10284e00' : '#e2f4ff00')
    ctx.fillStyle = wash
    ctx.fillRect(0, 0, W, 432)
    text(ctx, data.date, 76, 96, 33, ink, 550)
    text(ctx, 'Hienoa!', 70, 221, 106, ink, 800)
    text(ctx, `FI  ${String(data.stop.index + 1).padStart(2, '0')}   /   ${data.stop.name}`, 78, 304, 38, ink, 650)
  }

  // Measure the exact column used for painting. Long compounds and both
  // translations grow the row instead of squeezing the thumbnail or footer.
  function layout(ctx, data, art) {
    const width = W - 80 - (art ? 252 : 170)
    return data.items.map(item => {
      const lines = []
      function add(value, size, weight, color) {
        for (const line of wrap(ctx, value, size, weight, width)) {
          lines.push({ line, size, weight, color, height: Math.ceil(size * 1.28) })
        }
      }
      add(item.label, 43, 700, C.ink)
      add(item.zh, 32, 500, '#146c68')
      add(item.en, 30, 450, C.muted)
      const content = lines.reduce((sum, part) => sum + part.height, 0)
      return { lines, content, height: Math.max(art ? 175 : 98, content + 30) }
    })
  }

  async function build(data, tr) {
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    const [images, scene] = await Promise.all([
      Promise.all(data.items.map(item => loadImage(item.imageSrc))),
      // Set the canvas dimensions before drawing, as resizing clears pixels.
      data.scene(),
    ])
    const art = images.some(Boolean)
    const top = 544
    const rows = layout(ctx, data, art)
    const rowsHeight = rows.reduce((sum, row) => sum + row.height, 0)
    const foot = 142
    canvas.width = W
    canvas.height = Math.max(H, top + rowsHeight + foot)
    const room = canvas.height - foot - top
    ctx.fillStyle = C.bg
    ctx.fillRect(0, 0, W, canvas.height)
    const title = tr(data.kind === 'word' ? 'share.words' : 'share.sentences', { n: data.items.length })
    skyline(ctx, data, scene)
    text(ctx, title, 73, 515, 47, C.ink, 750, 'left', 660)
    text(ctx, data.groupId, W - 76, 512, 27, C.muted, 600, 'right', 254)
    let y = top
    for (const [index, row] of rows.entries()) {
      const h = row.height + (room - rowsHeight) / rows.length
      box(ctx, 52, y + 4, W - 104, h - 8, 24, C.card)
      const center = y + h / 2
      if (images[index]) {
        ctx.save()
        roundRect(ctx, 76, center - 72, 144, 144, 20)
        ctx.clip()
        ctx.drawImage(images[index], 76, center - 72, 144, 144)
        ctx.restore()
      } else {
        text(ctx, String(index + 1).padStart(2, '0'), art ? 146 : 116, center + 13, 34, '#34729b', 600, 'center')
      }
      let lineY = center - row.content / 2
      for (const line of row.lines) {
        text(ctx, line.line, art ? 252 : 170, lineY + line.size, line.size, line.color, line.weight)
        lineY += line.height
      }
      y += h
    }
    // Older share payloads only carried Atlas art. Preserve its credit
    // while allowing cards made solely from original illustrations.
    const atlas = images.some((image,i)=>image && data.items[i].imageSource !== 'generated')
    footer(ctx, atlas, tr)
    winterFrame(ctx)
    return { canvas, hasArt: art, dataUrl: canvas.toDataURL('image/png') }
  }

  function fileName(data) {
    const id = String(data.groupId || 'group').replace(/[^a-zA-Z0-9_-]+/g, '-')
    const day = String(data.date || '').replace(/[^0-9-]+/g, '')
    return `finnish-learn-${id}-${day}.png`
  }

  FI.ShareCard = {
    available: Boolean(document.createElement('canvas').getContext),
    width: W,
    height: H,
    build,
    fileName,
  }
})()
