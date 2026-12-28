import sharp from 'sharp'
for (const n of [192, 512]) {
  const icon = await sharp('public/mark.svg')
    .resize(Math.floor(n * 0.7))
    .png()
    .toBuffer()
  await sharp({ create: { width: n, height: n, channels: 3, background: '#111318' } })
    .composite([{ input: icon }])
    .png()
    .toFile('public/icon-' + n + '.png')
}
