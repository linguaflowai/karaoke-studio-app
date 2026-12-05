// Loest die AAC-Tonspur aus einer MP4/MOV/M4V-Datei und gibt sie als ADTS-Stream (.aac) zurueck.
// Reines TypeScript ohne native Bibliothek. Es werden nur die noetigen Byte-Bereiche gelesen,
// das Video selbst wird nie komplett geladen.

export type ByteReader = (position: number, length: number) => Promise<Uint8Array>;

interface Box {
  type: string;
  start: number; // Beginn der Nutzdaten
  end: number; // Ende der Box
}

const u16 = (b: Uint8Array, o: number): number => (b[o] << 8) | b[o + 1];
const u32 = (b: Uint8Array, o: number): number =>
  ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
const u64 = (b: Uint8Array, o: number): number => u32(b, o) * 4294967296 + u32(b, o + 4);
const fourcc = (b: Uint8Array, o: number): string =>
  String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);

const listBoxes = (b: Uint8Array, start: number, end: number): Box[] => {
  const boxes: Box[] = [];
  let o = start;
  while (o + 8 <= end) {
    let size = u32(b, o);
    const type = fourcc(b, o + 4);
    let header = 8;
    if (size === 1) {
      if (o + 16 > end) break;
      size = u64(b, o + 8);
      header = 16;
    } else if (size === 0) {
      size = end - o;
    }
    if (size < header || o + size > end) break;
    boxes.push({ type, start: o + header, end: o + size });
    o += size;
  }
  return boxes;
};

const findChild = (b: Uint8Array, parent: Box, type: string): Box | undefined =>
  listBoxes(b, parent.start, parent.end).find((x) => x.type === type);

interface AudioConfig {
  profile: number; // ADTS-Profil (AOT - 1)
  freqIndex: number;
  channels: number;
}

const readDescriptorHeader = (
  b: Uint8Array,
  o: number
): { tag: number; len: number; next: number } => {
  const tag = b[o];
  let len = 0;
  let i = o + 1;
  for (let n = 0; n < 4; n++) {
    const byte = b[i++];
    len = (len << 7) | (byte & 0x7f);
    if ((byte & 0x80) === 0) break;
  }
  return { tag, len, next: i };
};

const parseAudioSpecificConfig = (asc: Uint8Array): AudioConfig => {
  let bitPos = 0;
  const bits = (n: number): number => {
    let v = 0;
    for (let i = 0; i < n; i++) {
      const byte = asc[bitPos >> 3] ?? 0;
      v = (v << 1) | ((byte >> (7 - (bitPos & 7))) & 1);
      bitPos++;
    }
    return v;
  };
  let aot = bits(5);
  if (aot === 31) aot = 32 + bits(6);
  const freqIndex = bits(4);
  if (freqIndex === 15) {
    throw new Error('Nicht unterstuetzte Abtastrate in der Tonspur');
  }
  const channels = bits(4);
  if (aot === 5) {
    // explizite SBR-Signalisierung: Kern-Objekttyp folgt nach der Erweiterungs-Frequenz
    bits(4);
    aot = bits(5);
    if (aot === 31) aot = 32 + bits(6);
  }
  if (aot < 1 || aot > 4) {
    throw new Error(`Nicht unterstuetzter AAC-Typ (${aot})`);
  }
  if (channels < 1 || channels > 7) {
    throw new Error('Nicht unterstuetzte Kanalkonfiguration');
  }
  return { profile: aot - 1, freqIndex, channels };
};

const parseEsds = (b: Uint8Array, entryStart: number, entryEnd: number): AudioConfig => {
  // 'esds' im Audio-Sample-Entry suchen (robust gegenueber MP4- und QuickTime-Varianten)
  let esdsAt = -1;
  for (let i = entryStart; i + 4 <= entryEnd; i++) {
    if (b[i] === 0x65 && b[i + 1] === 0x73 && b[i + 2] === 0x64 && b[i + 3] === 0x73) {
      esdsAt = i + 4;
      break;
    }
  }
  if (esdsAt < 0) throw new Error('Keine AAC-Konfiguration (esds) gefunden');

  let o = esdsAt + 4; // Version + Flags ueberspringen
  const es = readDescriptorHeader(b, o);
  if (es.tag !== 0x03) throw new Error('Unerwartete Tonspur-Beschreibung');
  o = es.next + 2; // ES_ID
  const flags = b[o++];
  if (flags & 0x80) o += 2;
  if (flags & 0x40) o += 1 + b[o];
  if (flags & 0x20) o += 2;

  const dc = readDescriptorHeader(b, o);
  if (dc.tag !== 0x04) throw new Error('Unerwartete Decoder-Konfiguration');
  const objectType = b[dc.next];
  if (objectType !== 0x40 && objectType !== 0x66 && objectType !== 0x67 && objectType !== 0x68) {
    throw new Error('Die Tonspur ist nicht im AAC-Format');
  }
  o = dc.next + 13; // OTI(1) + StreamType(1) + Buffer(3) + MaxBitrate(4) + AvgBitrate(4)

  const dsi = readDescriptorHeader(b, o);
  if (dsi.tag !== 0x05) throw new Error('AAC-Konfiguration fehlt');
  return parseAudioSpecificConfig(b.subarray(dsi.next, dsi.next + dsi.len));
};

export const extractAacAsAdts = async (
  read: ByteReader,
  fileSize: number
): Promise<Uint8Array> => {
  // 1) 'moov'-Box auf oberster Ebene finden
  let offset = 0;
  let moovStart = -1;
  let moovLen = 0;
  while (offset + 8 <= fileSize) {
    const hdr = await read(offset, 16);
    if (hdr.length < 8) break;
    let size = u32(hdr, 0);
    const type = fourcc(hdr, 4);
    let header = 8;
    if (size === 1 && hdr.length >= 16) {
      size = u64(hdr, 8);
      header = 16;
    } else if (size === 0) {
      size = fileSize - offset;
    }
    if (size < header) break;
    if (type === 'moov') {
      moovStart = offset + header;
      moovLen = size - header;
      break;
    }
    offset += size;
  }
  if (moovStart < 0) throw new Error('Datei-Struktur nicht lesbar (kein moov)');
  if (moovLen <= 0 || moovLen > 96 * 1024 * 1024) {
    throw new Error('Datei-Struktur zu gross oder ungueltig');
  }
  const moov = await read(moovStart, moovLen);
  if (listBoxes(moov, 0, moov.length).some((x) => x.type === 'mvex')) {
    throw new Error('Fragmentierte MP4-Dateien werden nicht unterstuetzt');
  }

  // 2) Audio-Spur (Handler 'soun') finden
  const moovBox: Box = { type: 'moov', start: 0, end: moov.length };
  let stbl: Box | undefined;
  for (const trak of listBoxes(moov, moovBox.start, moovBox.end).filter((x) => x.type === 'trak')) {
    const mdia = findChild(moov, trak, 'mdia');
    if (!mdia) continue;
    const hdlr = findChild(moov, mdia, 'hdlr');
    if (!hdlr || fourcc(moov, hdlr.start + 8) !== 'soun') continue;
    const minf = findChild(moov, mdia, 'minf');
    const found = minf ? findChild(moov, minf, 'stbl') : undefined;
    if (found) {
      stbl = found;
      break;
    }
  }
  if (!stbl) throw new Error('Keine Tonspur im Video gefunden');

  const sb = listBoxes(moov, stbl.start, stbl.end);
  const stsd = sb.find((x) => x.type === 'stsd');
  const stsz = sb.find((x) => x.type === 'stsz');
  const stsc = sb.find((x) => x.type === 'stsc');
  const stco = sb.find((x) => x.type === 'stco');
  const co64 = sb.find((x) => x.type === 'co64');
  if (!stsd || !stsz || !stsc || (!stco && !co64)) {
    throw new Error('Unvollstaendige Tonspur-Tabellen');
  }

  // 3) Codec pruefen und AAC-Konfiguration lesen
  const entry = listBoxes(moov, stsd.start + 8, stsd.end)[0];
  if (!entry || entry.type !== 'mp4a') {
    throw new Error(`Die Tonspur ist nicht im AAC-Format (${entry ? entry.type : 'unbekannt'})`);
  }
  const cfg = parseEsds(moov, entry.start, entry.end);

  // 4) Tabellen lesen
  const defaultSize = u32(moov, stsz.start + 4);
  const sampleCount = u32(moov, stsz.start + 8);
  const sampleSize = (i: number): number =>
    defaultSize !== 0 ? defaultSize : u32(moov, stsz.start + 12 + i * 4);

  const stscCount = u32(moov, stsc.start + 4);
  const stscFirst: number[] = [];
  const stscPer: number[] = [];
  for (let i = 0; i < stscCount; i++) {
    const base = stsc.start + 8 + i * 12;
    stscFirst.push(u32(moov, base));
    stscPer.push(u32(moov, base + 4));
  }

  const chunkBox = (stco ?? co64) as Box;
  const is64 = !stco;
  const chunkCount = u32(moov, chunkBox.start + 4);
  const chunkOffset = (i: number): number =>
    is64
      ? u64(moov, chunkBox.start + 8 + i * 8)
      : u32(moov, chunkBox.start + 8 + i * 4);

  // 5) Chunks mit Sample-Anzahl und Position beschreiben
  interface Chunk {
    offset: number;
    firstSample: number;
    samples: number;
    bytes: number;
  }
  const chunks: Chunk[] = [];
  let sampleIdx = 0;
  let stscPtr = 0;
  let totalOut = 0;
  for (let c = 0; c < chunkCount && sampleIdx < sampleCount; c++) {
    while (stscPtr + 1 < stscCount && stscFirst[stscPtr + 1] <= c + 1) stscPtr++;
    const per = Math.min(stscPer[stscPtr], sampleCount - sampleIdx);
    let bytes = 0;
    for (let s = 0; s < per; s++) bytes += sampleSize(sampleIdx + s);
    chunks.push({ offset: chunkOffset(c), firstSample: sampleIdx, samples: per, bytes });
    totalOut += bytes + 7 * per;
    sampleIdx += per;
  }
  if (chunks.length === 0 || totalOut === 0) throw new Error('Tonspur ist leer');

  // 6) Daten lesen und ADTS-Rahmen schreiben
  const out = new Uint8Array(totalOut);
  let outPos = 0;
  const writeChunk = (chunk: Chunk, data: Uint8Array): void => {
    let p = 0;
    for (let s = 0; s < chunk.samples; s++) {
      const size = sampleSize(chunk.firstSample + s);
      const frameLen = size + 7;
      out[outPos++] = 0xff;
      out[outPos++] = 0xf1;
      out[outPos++] = (cfg.profile << 6) | (cfg.freqIndex << 2) | ((cfg.channels >> 2) & 1);
      out[outPos++] = ((cfg.channels & 3) << 6) | ((frameLen >> 11) & 3);
      out[outPos++] = (frameLen >> 3) & 0xff;
      out[outPos++] = ((frameLen & 7) << 5) | 0x1f;
      out[outPos++] = 0xfc;
      out.set(data.subarray(p, p + size), outPos);
      outPos += size;
      p += size;
    }
  };

  // Benachbarte Chunks (kleine Luecken) in einem Lesevorgang zusammenfassen
  const MAX_GAP = 64 * 1024;
  const MAX_WINDOW = 4 * 1024 * 1024;
  interface ReadWindow {
    start: number;
    end: number;
    items: Chunk[];
  }
  const windows: ReadWindow[] = [];
  let current: ReadWindow | null = null;
  for (const ch of chunks) {
    const chEnd = ch.offset + ch.bytes;
    if (
      current &&
      ch.offset >= current.end &&
      ch.offset - current.end <= MAX_GAP &&
      chEnd - current.start <= MAX_WINDOW
    ) {
      current.end = chEnd;
      current.items.push(ch);
    } else {
      current = { start: ch.offset, end: chEnd, items: [ch] };
      windows.push(current);
    }
  }

  const BATCH = 6;
  for (let i = 0; i < windows.length; i += BATCH) {
    const group = windows.slice(i, i + BATCH);
    const datas = await Promise.all(group.map((w) => read(w.start, w.end - w.start)));
    for (let k = 0; k < group.length; k++) {
      const w = group[k];
      if (datas[k].length < w.end - w.start) {
        throw new Error('Datei ist unvollstaendig oder beschaedigt');
      }
      for (const ch of w.items) {
        writeChunk(ch, datas[k].subarray(ch.offset - w.start, ch.offset - w.start + ch.bytes));
      }
    }
  }
  return out.subarray(0, outPos);
};
