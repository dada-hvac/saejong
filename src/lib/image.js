// 업로드 전에 사진을 줄여서(긴 변 1600px, JPEG) AI 분석 속도와 무료 사용량을 아낍니다.
export async function prepareImage(file, maxSide = 1600, quality = 0.85) {
  let bitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error(
      '이 이미지 형식은 브라우저에서 열 수 없어요. JPG 또는 PNG로 변환해서 올려 주세요. (아이폰 HEIC 사진은 JPG로 바꾸거나 스크린샷으로 올릴 수 있어요)'
    )
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
  if (!blob) throw new Error('이미지를 처리하지 못했어요. 다른 사진으로 시도해 주세요.')
  const base64 = await blobToBase64(blob)
  return { blob, base64, previewUrl: URL.createObjectURL(blob) }
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(blob)
  })
}
