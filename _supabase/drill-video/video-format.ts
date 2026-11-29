type Box = { type: string; start: number; end: number };

function* boxes(view: DataView, start: number, end: number): Generator<Box> {
  for (let count = 0; count < 4096 && start + 8 <= end; count++) {
    let size = view.getUint32(start);
    const type = String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + start + 4, 4));
    let header = 8;
    if (size === 1) {
      if (start + 16 > end) return;
      size = Number(view.getBigUint64(start + 8));
      header = 16;
    } else if (size === 0) {
      size = end - start;
    }
    if (size < header || size > end - start) return;
    yield { type, start: start + header, end: start + size };
    start += size;
  }
}

export function videoInfo(buffer: ArrayBuffer): { seconds: number; type: string } | null {
  const view = new DataView(buffer);
  const root = [...boxes(view, 0, view.byteLength)];
  const format = root.find(box => box.type === 'ftyp' && box.end - box.start >= 8);
  const movie = root.find(box => box.type === 'moov');
  if (!format || !movie || !root.some(box => box.type === 'mdat' && box.end > box.start)) return null;
  const tracks = [...boxes(view, movie.start, movie.end)];
  const hasVideo = tracks.filter(box => box.type === 'trak').some(track =>
    [...boxes(view, track.start, track.end)].filter(box => box.type === 'mdia').some(media =>
      [...boxes(view, media.start, media.end)].some(box =>
        box.type === 'hdlr' && box.end - box.start >= 12 && view.getUint32(box.start + 8) === 0x76696465)));
  const header = tracks.find(box => box.type === 'mvhd');
  if (!header || !hasVideo || header.end - header.start < 20) return null;
  const version = view.getUint8(header.start);
  if (version > 1 || (version === 1 && header.end - header.start < 32)) return null;
  const timescale = view.getUint32(header.start + (version === 1 ? 20 : 12));
  const duration = version === 1 ? Number(view.getBigUint64(header.start + 24)) : view.getUint32(header.start + 16);
  if (!timescale || !duration) return null;
  const type = view.getUint32(format.start) === 0x71742020 ? 'video/quicktime' : 'video/mp4';
  return {seconds: duration / timescale, type};
}
