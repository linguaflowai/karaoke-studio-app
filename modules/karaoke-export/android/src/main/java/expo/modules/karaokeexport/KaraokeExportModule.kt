@file:OptIn(UnstableApi::class)

package expo.modules.karaokeexport

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.content.ContentUris
import android.provider.MediaStore
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.text.Layout
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.StaticLayout
import android.text.TextPaint
import android.text.TextUtils
import android.text.style.ForegroundColorSpan
import androidx.media3.common.C
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.audio.AudioProcessor
import androidx.media3.common.audio.BaseAudioProcessor
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.BitmapOverlay
import androidx.media3.effect.OverlayEffect
import androidx.media3.effect.TextureOverlay
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.ProgressHolder
import androidx.media3.transformer.Transformer
import com.google.common.collect.ImmutableList
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.PI
import kotlin.math.exp
import kotlin.math.roundToInt

/** Eine Textzeile mit Startzeit je Wort (alle Zeiten in Millisekunden der Videozeit). */
private class Cue(
  val start: Long,
  val words: List<String>,
  val wordStarts: LongArray,
  val next: String
)

/**
 * Zeichnet den Karaoke-Text als Overlay ueber jedes Videobild.
 * Die Bitmap hat immer die Groesse des Videobildes, damit sie 1:1 darueber liegt.
 */
private class CaptionOverlay(
  private val cues: List<Cue>,
  private val frameWidth: Int,
  private val frameHeight: Int,
  private val highlight: Int
) : BitmapOverlay() {

  private val unit = minOf(frameWidth, frameHeight).toFloat()
  private val mainSize = unit * 0.062f
  private val nextSize = unit * 0.038f
  private val pad = unit * 0.03f
  private val sideMargin = frameWidth * 0.04f
  private val bottomMargin = unit * 0.07f

  private val empty: Bitmap = Bitmap.createBitmap(frameWidth, frameHeight, Bitmap.Config.ARGB_8888)
  // Zwei Puffer im Wechsel, damit nicht fuer jede Aenderung neuer Speicher noetig ist
  private val buffers: Array<Bitmap> = arrayOf(
    Bitmap.createBitmap(frameWidth, frameHeight, Bitmap.Config.ARGB_8888),
    Bitmap.createBitmap(frameWidth, frameHeight, Bitmap.Config.ARGB_8888)
  )
  private var bufferIndex = 0
  private var lastKey = Long.MIN_VALUE
  private var lastBitmap: Bitmap = empty

  override fun getBitmap(presentationTimeUs: Long): Bitmap {
    val t = presentationTimeUs / 1000L
    val index = findCue(t)
    if (index < 0) return showEmpty()
    val cue = cues[index]
    // Nach der letzten Zeile den Text nach einigen Sekunden ausblenden
    val lastWordStart = if (cue.wordStarts.isNotEmpty()) cue.wordStarts.last() else cue.start
    if (index == cues.size - 1 && t > lastWordStart + 6000L) return showEmpty()

    var lit = 0
    for (i in cue.wordStarts.indices) {
      if (cue.wordStarts[i] <= t) lit = i + 1 else break
    }
    val key = index.toLong() * 10000L + lit
    if (key == lastKey) return lastBitmap

    bufferIndex = 1 - bufferIndex
    val target = buffers[bufferIndex]
    draw(target, cue, lit)
    lastKey = key
    lastBitmap = target
    return target
  }

  private fun showEmpty(): Bitmap {
    lastKey = Long.MIN_VALUE
    lastBitmap = empty
    return empty
  }

  private fun findCue(t: Long): Int {
    var lo = 0
    var hi = cues.size - 1
    var answer = -1
    while (lo <= hi) {
      val mid = (lo + hi) ushr 1
      if (cues[mid].start <= t) {
        answer = mid
        lo = mid + 1
      } else {
        hi = mid - 1
      }
    }
    return answer
  }

  private fun draw(bitmap: Bitmap, cue: Cue, lit: Int) {
    bitmap.eraseColor(Color.TRANSPARENT)
    val canvas = Canvas(bitmap)
    val textWidth = (frameWidth - 2f * sideMargin - 2f * pad).toInt().coerceAtLeast(100)

    val mainPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      textSize = mainSize
      typeface = Typeface.DEFAULT_BOLD
      color = Color.WHITE
      setShadowLayer(unit * 0.006f, 0f, unit * 0.003f, Color.BLACK)
    }
    val text = SpannableStringBuilder()
    cue.words.forEachIndexed { i, word ->
      val start = text.length
      text.append(word)
      val color = if (i < lit) highlight else Color.WHITE
      text.setSpan(ForegroundColorSpan(color), start, text.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
      if (i < cue.words.size - 1) text.append(' ')
    }
    val mainLayout = StaticLayout.Builder
      .obtain(text, 0, text.length, mainPaint, textWidth)
      .setAlignment(Layout.Alignment.ALIGN_CENTER)
      .build()

    var nextLayout: StaticLayout? = null
    if (cue.next.isNotEmpty()) {
      val nextPaint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        textSize = nextSize
        typeface = Typeface.DEFAULT_BOLD
        color = Color.argb(200, 255, 255, 255)
        setShadowLayer(unit * 0.005f, 0f, unit * 0.0025f, Color.BLACK)
      }
      nextLayout = StaticLayout.Builder
        .obtain(cue.next, 0, cue.next.length, nextPaint, textWidth)
        .setAlignment(Layout.Alignment.ALIGN_CENTER)
        .setMaxLines(2)
        .setEllipsize(TextUtils.TruncateAt.END)
        .build()
    }

    val gap = unit * 0.012f
    val contentHeight = mainLayout.height + (if (nextLayout != null) nextLayout.height + gap else 0f)
    val boxHeight = contentHeight + 2f * pad
    val boxBottom = frameHeight - bottomMargin
    val boxTop = (boxBottom - boxHeight).coerceAtLeast(0f)

    val background = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.argb(150, 0, 0, 0) }
    canvas.drawRoundRect(
      RectF(sideMargin, boxTop, frameWidth - sideMargin, boxBottom),
      pad,
      pad,
      background
    )

    canvas.save()
    canvas.translate((frameWidth - textWidth) / 2f, boxTop + pad)
    mainLayout.draw(canvas)
    if (nextLayout != null) {
      canvas.translate(0f, mainLayout.height + gap)
      nextLayout.draw(canvas)
    }
    canvas.restore()
  }
}

/** Grenzfrequenz des Tiefpasses, der den Bass in der Instrumentalspur erhaelt (Hz). */
private const val BASS_CUTOFF_HZ = 120.0

/** Lautstaerke der Instrumentalspur bei Mono-Dateien (gedaempftes Original). */
private const val MONO_INSTRUMENTAL_GAIN = 0.3f

private fun lowPassAlpha(sampleRate: Int): Float =
  (1.0 - exp(-2.0 * PI * BASS_CUTOFF_HZ / sampleRate.toDouble())).toFloat()

internal fun clampToShort(value: Float): Short =
  value.roundToInt().coerceIn(-32768, 32767).toShort()

/**
 * Mischt beim Export den Originalton genau so, wie der Player die beiden Spuren mischt.
 *
 * stems = "midside": Instrumental = S + low, Stimme = M - low
 *     (M = (L+R)/2, S = (L-R)/2, low = Tiefpass(M));  Ausgabe = a*S + b*M + (a-b)*low
 * stems = "phase":   wie midside ohne Bass-Anteil (aeltere Projekte)
 * stems = "mono":    Gewicht a*0.3 + b
 * stems = "copy":    Gewicht a + b
 */
private class MixProcessor(
  private val instGain: Float,
  private val vocGain: Float,
  private val stems: String
) : BaseAudioProcessor() {

  private var mode = 0 // 0 = durchreichen, 1 = Mitte/Seite, 2 = Lautstaerke
  private var gain = 1f
  private var alpha = 0f
  private var low = 0f

  override fun onConfigure(inputAudioFormat: AudioProcessor.AudioFormat): AudioProcessor.AudioFormat {
    if (inputAudioFormat.encoding != C.ENCODING_PCM_16BIT) {
      throw AudioProcessor.UnhandledAudioFormatException(inputAudioFormat)
    }
    low = 0f
    val stereo = inputAudioFormat.channelCount == 2
    if ((stems == "midside" || stems == "phase") && stereo) {
      mode = 1
      alpha = if (stems == "midside") lowPassAlpha(inputAudioFormat.sampleRate) else 0f
    } else {
      mode = 2
      gain = if (stems == "mono") instGain * MONO_INSTRUMENTAL_GAIN + vocGain else instGain + vocGain
      if (kotlin.math.abs(gain - 1f) < 0.001f) mode = 0
    }
    return if (mode == 0) AudioProcessor.AudioFormat.NOT_SET else inputAudioFormat
  }

  override fun queueInput(inputBuffer: ByteBuffer) {
    val out = replaceOutputBuffer(inputBuffer.remaining())
    if (mode == 1) {
      while (inputBuffer.remaining() >= 4) {
        val l = inputBuffer.getShort().toFloat()
        val r = inputBuffer.getShort().toFloat()
        val mid = (l + r) * 0.5f
        val side = (l - r) * 0.5f
        low += alpha * (mid - low)
        val v = clampToShort(instGain * side + vocGain * mid + (instGain - vocGain) * low)
        out.putShort(v)
        out.putShort(v)
      }
    } else {
      while (inputBuffer.remaining() >= 2) {
        out.putShort(clampToShort(inputBuffer.getShort().toFloat() * gain))
      }
    }
    inputBuffer.position(inputBuffer.limit())
    out.flip()
  }
}

/** Schreibt 16-Bit-PCM als WAV-Datei; die Kopfdaten werden am Ende nachgetragen. */
internal class WavWriter(path: String) {
  private val file = RandomAccessFile(path, "rw")
  private var dataBytes = 0L

  init {
    file.setLength(0)
    file.write(ByteArray(44))
  }

  fun write(bytes: ByteArray, length: Int) {
    file.write(bytes, 0, length)
    dataBytes += length
  }

  fun finish(sampleRate: Int, channels: Int) {
    val header = ByteBuffer.allocate(44).order(ByteOrder.LITTLE_ENDIAN)
    header.put("RIFF".toByteArray())
    header.putInt((36 + dataBytes).toInt())
    header.put("WAVE".toByteArray())
    header.put("fmt ".toByteArray())
    header.putInt(16)
    header.putShort(1)
    header.putShort(channels.toShort())
    header.putInt(sampleRate)
    header.putInt(sampleRate * channels * 2)
    header.putShort((channels * 2).toShort())
    header.putShort(16)
    header.put("data".toByteArray())
    header.putInt(dataBytes.toInt())
    file.seek(0)
    file.write(header.array())
    file.close()
  }

  fun abort() {
    try {
      file.close()
    } catch (ignored: Exception) {
    }
  }
}

/** Einfache FFT (Radix-2) fuer die Spektral-Trennung. */
internal class Fft(private val n: Int) {
  private val cosT = FloatArray(n / 2)
  private val sinT = FloatArray(n / 2)
  private val rev = IntArray(n)

  init {
    for (i in 0 until n / 2) {
      cosT[i] = Math.cos(2.0 * PI * i / n).toFloat()
      sinT[i] = Math.sin(2.0 * PI * i / n).toFloat()
    }
    val bits = Integer.numberOfTrailingZeros(n)
    for (i in 0 until n) rev[i] = Integer.reverse(i) ushr (32 - bits)
  }

  /** Vorwaerts-FFT (e^-i). Fuer die Rueckrichtung: conj, transform, conj, durch n. */
  fun transform(re: FloatArray, im: FloatArray) {
    for (i in 0 until n) {
      val j = rev[i]
      if (j > i) {
        val tr = re[i]; re[i] = re[j]; re[j] = tr
        val ti = im[i]; im[i] = im[j]; im[j] = ti
      }
    }
    var size = 2
    while (size <= n) {
      val half = size / 2
      val step = n / size
      var start = 0
      while (start < n) {
        var k = 0
        for (j in start until start + half) {
          val wr = cosT[k]
          val wi = -sinT[k]
          val xr = re[j + half] * wr - im[j + half] * wi
          val xi = re[j + half] * wi + im[j + half] * wr
          re[j + half] = re[j] - xr
          im[j + half] = im[j] - xi
          re[j] += xr
          im[j] += xi
          k += step
        }
        start += size
      }
      size *= 2
    }
  }

  fun inverse(re: FloatArray, im: FloatArray) {
    for (i in 0 until n) im[i] = -im[i]
    transform(re, im)
    val scale = 1f / n
    for (i in 0 until n) {
      re[i] *= scale
      im[i] = -im[i] * scale
    }
  }
}

// Parameter der Spektral-Trennung (Mitten-Entfernung per Zeit-Frequenz-Maske)
private const val STFT_SIZE = 2048
private const val STFT_HOP = 512
private const val MASK_START = 0.1f // Aehnlichkeit L/R, ab der entfernt wird
private const val MASK_WIDTH = 0.3f // Bereich bis zur vollstaendigen Entfernung
private const val MASK_HOLD = 0.7f  // Nachhalten der Entfernung von Frame zu Frame
private const val BAND_START_HZ = 130f   // darunter bleibt alles (Bass, Kick)
private const val BAND_RAMP_HZ = 60f
private const val BAND_TOP_HZ = 9000f    // darueber wird sanft weniger entfernt

/**
 * Liest die zwischengespeicherten Stereo-Samples (16 Bit, L/R abwechselnd) und schreibt
 *   Instrumental (Stereo) = Original mit entfernter Mitte
 *   Stimme (Mono)         = entfernte Mitte
 * Die Mitte wird pro Frequenz-Bin erkannt: L und R muessen aehnlich laut UND gleichphasig sein.
 */
private fun separateSpectral(
  pcmFile: File,
  totalFrames: Long,
  sampleRate: Int,
  instOut: WavWriter,
  vocOut: WavWriter,
  onProgress: (Int) -> Unit
) {
  val n = STFT_SIZE
  val hop = STFT_HOP
  val fft = Fft(n)
  val window = FloatArray(n) { (0.5 - 0.5 * Math.cos(2.0 * PI * it / n)).toFloat() }
  val bins = n / 2 + 1
  val bandWeight = FloatArray(bins) { k ->
    val hz = k * sampleRate.toFloat() / n
    val low = ((hz - BAND_START_HZ) / BAND_RAMP_HZ).coerceIn(0f, 1f)
    val high = (1f - (hz - BAND_TOP_HZ) / 5000f * 0.6f).coerceIn(0.4f, 1f)
    low * high
  }

  val inL = FloatArray(n)
  val inR = FloatArray(n)
  val olaL = FloatArray(n)
  val olaR = FloatArray(n)
  val olaV = FloatArray(n)
  val re = FloatArray(n)
  val im = FloatArray(n)
  val yRe = FloatArray(n)
  val yIm = FloatArray(n)
  val vRe = FloatArray(n)
  val vIm = FloatArray(n)
  val sim = FloatArray(bins)
  val simSmooth = FloatArray(bins)
  val simPrev = FloatArray(bins)
  val removalPrev = FloatArray(bins)
  val readBuf = ByteArray(hop * 4)
  val instBytes = ByteArray(hop * 4)
  val vocBytes = ByteArray(hop * 2)
  val norm = 1f / 1.5f // Summe der quadrierten Hann-Fenster bei 75 % Ueberlappung

  RandomAccessFile(pcmFile, "r").use { input ->
    var step = 0L
    var lastPercent = -10
    while (true) {
      val blockStart = step * hop - (n - hop) // Position des ersten Ausgabe-Samples dieses Schritts
      if (blockStart >= totalFrames) break

      // neue Samples einlesen (Rest mit Nullen auffuellen)
      System.arraycopy(inL, hop, inL, 0, n - hop)
      System.arraycopy(inR, hop, inR, 0, n - hop)
      val readPos = step * hop
      var got = 0
      if (readPos < totalFrames) {
        input.seek(readPos * 4)
        val wanted = minOf(hop.toLong(), totalFrames - readPos).toInt()
        input.readFully(readBuf, 0, wanted * 4)
        got = wanted
      }
      for (i in 0 until hop) {
        if (i < got) {
          inL[n - hop + i] = ((readBuf[i * 4].toInt() and 0xFF) or (readBuf[i * 4 + 1].toInt() shl 8)).toShort().toFloat()
          inR[n - hop + i] = ((readBuf[i * 4 + 2].toInt() and 0xFF) or (readBuf[i * 4 + 3].toInt() shl 8)).toShort().toFloat()
        } else {
          inL[n - hop + i] = 0f
          inR[n - hop + i] = 0f
        }
      }

      // L und R in einer komplexen FFT (L real, R imaginaer)
      for (i in 0 until n) {
        re[i] = inL[i] * window[i]
        im[i] = inR[i] * window[i]
      }
      fft.transform(re, im)

      // Aehnlichkeit pro Bin: 2*Re(L*conj(R)) / (|L|^2 + |R|^2)
      for (k in 0 until bins) {
        val nk = (n - k) % n
        val lr = (re[k] + re[nk]) * 0.5f
        val li = (im[k] - im[nk]) * 0.5f
        val rr = (im[k] + im[nk]) * 0.5f
        val ri = (re[nk] - re[k]) * 0.5f
        val cross = lr * rr + li * ri
        val power = lr * lr + li * li + rr * rr + ri * ri
        sim[k] = (2f * cross / (power + 1e-6f)).coerceIn(0f, 1f)
      }
      for (k in 0 until bins) {
        var sum = 0f
        var count = 0
        for (d in -2..2) {
          val idx = k + d
          if (idx in 0 until bins) {
            sum += sim[idx]
            count++
          }
        }
        simSmooth[k] = 0.5f * simPrev[k] + 0.5f * (sum / count)
        simPrev[k] = simSmooth[k]
      }

      // Maske anwenden und Spektren zusammensetzen
      for (k in 0 until bins) {
        val nk = (n - k) % n
        val lr = (re[k] + re[nk]) * 0.5f
        val li = (im[k] - im[nk]) * 0.5f
        val rr = (im[k] + im[nk]) * 0.5f
        val ri = (re[nk] - re[k]) * 0.5f
        val raw = bandWeight[k] * ((simSmooth[k] - MASK_START) / MASK_WIDTH).coerceIn(0f, 1f)
        val removal = maxOf(raw, removalPrev[k] * MASK_HOLD)
        removalPrev[k] = removal
        // Instrumental = Original minus die erkannte Mitte (Seitenanteile bleiben erhalten)
        val mr0 = (lr + rr) * 0.5f * removal
        val mi0 = (li + ri) * 0.5f * removal
        val ar = lr - mr0
        val ai = li - mi0
        val br = rr - mr0
        val bi = ri - mi0
        // Instrumental links/rechts verpackt: Y = A + i*B (mit Spiegel-Bin)
        yRe[k] = ar - bi
        yIm[k] = ai + br
        if (k != 0 && k != n / 2) {
          yRe[n - k] = ar + bi
          yIm[n - k] = br - ai
        }
        // Stimme = entfernte Mitte (hermitesch)
        val mr = (lr + rr) * 0.5f * removal
        val mi = (li + ri) * 0.5f * removal
        vRe[k] = mr
        vIm[k] = mi
        if (k != 0 && k != n / 2) {
          vRe[n - k] = mr
          vIm[n - k] = -mi
        }
      }
      fft.inverse(yRe, yIm)
      fft.inverse(vRe, vIm)
      for (i in 0 until n) {
        olaL[i] += yRe[i] * window[i]
        olaR[i] += yIm[i] * window[i]
        olaV[i] += vRe[i] * window[i]
      }

      // fertige Samples ausgeben
      var instPos = 0
      var vocPos = 0
      for (i in 0 until hop) {
        val pos = blockStart + i
        if (pos in 0 until totalFrames) {
          val il = clampToShort(olaL[i] * norm).toInt()
          val ir = clampToShort(olaR[i] * norm).toInt()
          val v = clampToShort(olaV[i] * norm).toInt()
          instBytes[instPos++] = (il and 0xFF).toByte()
          instBytes[instPos++] = ((il shr 8) and 0xFF).toByte()
          instBytes[instPos++] = (ir and 0xFF).toByte()
          instBytes[instPos++] = ((ir shr 8) and 0xFF).toByte()
          vocBytes[vocPos++] = (v and 0xFF).toByte()
          vocBytes[vocPos++] = ((v shr 8) and 0xFF).toByte()
        }
      }
      if (instPos > 0) {
        instOut.write(instBytes, instPos)
        vocOut.write(vocBytes, vocPos)
      }
      System.arraycopy(olaL, hop, olaL, 0, n - hop)
      System.arraycopy(olaR, hop, olaR, 0, n - hop)
      System.arraycopy(olaV, hop, olaV, 0, n - hop)
      for (i in n - hop until n) {
        olaL[i] = 0f
        olaR[i] = 0f
        olaV[i] = 0f
      }

      step++
      val percent = ((readPos * 100L) / maxOf(1L, totalFrames)).toInt()
      if (percent >= lastPercent + 5) {
        lastPercent = percent
        onProgress(percent.coerceIn(0, 100))
      }
    }
  }
}

/** Liest 16-Bit-PCM aus einer eigenen WAV-Datei (44 Byte Kopf) Sample fuer Sample. */
private class PcmReader(path: String) {
  private val stream = java.io.BufferedInputStream(java.io.FileInputStream(path), 1 shl 16)
  val channels: Int
  val sampleRate: Int

  init {
    val header = ByteArray(44)
    var read = 0
    while (read < 44) {
      val r = stream.read(header, read, 44 - read)
      if (r < 0) break
      read += r
    }
    val bb = ByteBuffer.wrap(header).order(ByteOrder.LITTLE_ENDIAN)
    channels = bb.getShort(22).toInt()
    sampleRate = bb.getInt(24)
  }

  fun next(): Float {
    val lo = stream.read()
    if (lo < 0) return 0f
    val hi = stream.read()
    if (hi < 0) return 0f
    return ((lo and 0xFF) or (hi shl 8)).toShort().toFloat()
  }

  fun close() {
    try {
      stream.close()
    } catch (ignored: Exception) {
    }
  }
}

/**
 * Export: ersetzt den Ton durch die Mischung der beiden gespeicherten Spuren
 * (Instrumental Stereo, Stimme Mono) mit den Reglerwerten. Die Eingabe liefert nur den Takt.
 * Haben Spuren und Video verschiedene Abtastraten (z. B. 44,1 kHz zu 48 kHz), wird linear angepasst.
 */
private class StemFileMixProcessor(
  private val instPath: String,
  private val vocPath: String,
  private val instGain: Float,
  private val vocGain: Float
) : BaseAudioProcessor() {

  private var inst: PcmReader? = null
  private var voc: PcmReader? = null
  private var channels = 2
  private var fallbackGain = false
  private var ratio = 1.0
  private var outIndex = 0L
  private var srcIndex = 0L
  private var aL = 0f
  private var aR = 0f
  private var aV = 0f
  private var bL = 0f
  private var bR = 0f
  private var bV = 0f

  private fun readFrame(i: PcmReader, v: PcmReader) {
    aL = bL
    aR = bR
    aV = bV
    bL = i.next()
    bR = i.next()
    bV = v.next()
  }

  override fun onConfigure(inputAudioFormat: AudioProcessor.AudioFormat): AudioProcessor.AudioFormat {
    if (inputAudioFormat.encoding != C.ENCODING_PCM_16BIT) {
      throw AudioProcessor.UnhandledAudioFormatException(inputAudioFormat)
    }
    inst?.close()
    voc?.close()
    channels = inputAudioFormat.channelCount
    val i = PcmReader(instPath)
    val v = PcmReader(vocPath)
    inst = i
    voc = v
    fallbackGain = channels > 2 || i.channels != 2 || i.sampleRate <= 0
    ratio = i.sampleRate.toDouble() / inputAudioFormat.sampleRate
    outIndex = 0L
    srcIndex = 0L
    aL = 0f; aR = 0f; aV = 0f
    bL = 0f; bR = 0f; bV = 0f
    if (!fallbackGain) {
      readFrame(i, v) // a = 0, b = Frame 0
      readFrame(i, v) // a = Frame 0, b = Frame 1
    }
    return inputAudioFormat
  }

  override fun queueInput(inputBuffer: ByteBuffer) {
    val out = replaceOutputBuffer(inputBuffer.remaining())
    val i = inst
    val v = voc
    while (inputBuffer.remaining() >= channels * 2) {
      if (fallbackGain || i == null || v == null) {
        val g = instGain + vocGain
        for (c in 0 until channels) out.putShort(clampToShort(inputBuffer.getShort().toFloat() * g))
      } else {
        for (c in 0 until channels) inputBuffer.getShort()
        val target = outIndex * ratio
        val base = target.toLong()
        while (srcIndex < base) {
          readFrame(i, v)
          srcIndex++
        }
        val frac = (target - base).toFloat()
        val il = aL + (bL - aL) * frac
        val ir = aR + (bR - aR) * frac
        val vv = aV + (bV - aV) * frac
        outIndex++
        if (channels == 1) {
          out.putShort(clampToShort(instGain * (il + ir) * 0.5f + vocGain * vv))
        } else {
          out.putShort(clampToShort(instGain * il + vocGain * vv))
          out.putShort(clampToShort(instGain * ir + vocGain * vv))
        }
      }
    }
    inputBuffer.position(inputBuffer.limit())
    out.flip()
  }
}

class KaraokeExportModule : Module() {
  private val mainHandler = Handler(Looper.getMainLooper())

  override fun definition() = ModuleDefinition {
    Name("KaraokeExport")

    Events("onProgress")

    AsyncFunction("exportVideo") { inputUri: String, outputUri: String, cuesJson: String, optionsJson: String, promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject("ERR_NO_CONTEXT", "Kein Android-Kontext verfuegbar", null)
      } else {
        try {
          startExport(context, inputUri, outputUri, cuesJson, optionsJson, promise)
        } catch (e: Exception) {
          promise.reject("ERR_EXPORT", e.message ?: "Export fehlgeschlagen", e)
        }
      }
    }

    AsyncFunction("listMedia") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject("ERR_NO_CONTEXT", "Kein Android-Kontext verfuegbar", null)
      } else {
        Thread {
          try {
            promise.resolve(queryMedia(context))
          } catch (e: Exception) {
            promise.reject("ERR_MEDIA", e.message ?: "Medien konnten nicht gelesen werden", e)
          }
        }.start()
      }
    }

    AsyncFunction("separateAudioStems") { inputUri: String, instrumentalOutUri: String, vocalsOutUri: String, promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject("ERR_NO_CONTEXT", "Kein Android-Kontext verfuegbar", null)
      } else {
        // Dekodieren dauert einige Sekunden: eigener Thread
        Thread {
          try {
            val result = separateStemsBlocking(context, inputUri, pathOf(instrumentalOutUri), pathOf(vocalsOutUri))
            promise.resolve(result)
          } catch (e: Exception) {
            promise.reject("ERR_SEPARATE", e.message ?: "Trennung fehlgeschlagen", e)
          }
        }.start()
      }
    }
  }

  private fun parseCues(json: String): List<Cue> {
    val array = JSONArray(json)
    val result = ArrayList<Cue>(array.length())
    for (i in 0 until array.length()) {
      val obj = array.getJSONObject(i)
      val wordArray = obj.getJSONArray("w")
      val words = ArrayList<String>(wordArray.length())
      val starts = LongArray(wordArray.length())
      for (j in 0 until wordArray.length()) {
        val pair = wordArray.getJSONArray(j)
        words.add(pair.getString(0))
        starts[j] = pair.getLong(1)
      }
      result.add(Cue(obj.getLong("s"), words, starts, obj.optString("n", "")))
    }
    return result.sortedBy { it.start }
  }

  private fun readVideoSize(context: Context, uri: String): Pair<Int, Int> {
    val retriever = MediaMetadataRetriever()
    try {
      retriever.setDataSource(context, Uri.parse(uri))
      var width = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toIntOrNull() ?: 1280
      var height = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toIntOrNull() ?: 720
      val rotation = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull() ?: 0
      if (rotation == 90 || rotation == 270) {
        val swap = width
        width = height
        height = swap
      }
      return Pair(width, height)
    } finally {
      retriever.release()
    }
  }

  /** Listet Audio- und Videodateien des Geraets (MediaStore) als JSON-Text. */
  private fun queryMedia(context: Context): String {
    val result = JSONArray()
    addMedia(context, result, MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, "audio")
    addMedia(context, result, MediaStore.Video.Media.EXTERNAL_CONTENT_URI, "video")
    return result.toString()
  }

  private fun addMedia(context: Context, target: JSONArray, base: Uri, kind: String) {
    val sdk = Build.VERSION.SDK_INT
    val cols = mutableListOf("_id", "_display_name", "duration", "_size", "date_added")
    if (kind == "audio") {
      cols.add("artist")
      cols.add("album")
      if (sdk >= 30) cols.add("genre")
    }
    // Ordner: relative_path ab Android 10; zusaetzlich _data als Rueckfall, falls relative_path leer ist
    if (sdk >= 29) cols.add("relative_path")
    cols.add("_data")
    val projection = cols.toTypedArray()
    val cursor = context.contentResolver.query(
      base, projection, "duration > ?", arrayOf("5000"), "date_added DESC"
    ) ?: return
    cursor.use { c ->
      val idCol = c.getColumnIndexOrThrow("_id")
      val nameCol = c.getColumnIndexOrThrow("_display_name")
      val durCol = c.getColumnIndexOrThrow("duration")
      val sizeCol = c.getColumnIndexOrThrow("_size")
      val addedCol = c.getColumnIndexOrThrow("date_added")
      val artistCol = if (kind == "audio") c.getColumnIndex("artist") else -1
      val albumCol = if (kind == "audio") c.getColumnIndex("album") else -1
      val genreCol = if (kind == "audio" && sdk >= 30) c.getColumnIndex("genre") else -1
      val relCol = if (sdk >= 29) c.getColumnIndex("relative_path") else -1
      val dataCol = c.getColumnIndex("_data")
      var count = 0
      while (c.moveToNext() && count < 5000) {
        val id = c.getLong(idCol)
        val item = JSONObject()
        item.put("id", "$kind-$id")
        item.put("kind", kind)
        item.put("uri", ContentUris.withAppendedId(base, id).toString())
        item.put("name", c.getString(nameCol) ?: "")
        item.put("durationMs", c.getLong(durCol))
        item.put("size", c.getLong(sizeCol))
        item.put("added", c.getLong(addedCol))
        val artist = if (artistCol >= 0) c.getString(artistCol) else null
        item.put("artist", if (artist == null || artist == "<unknown>") "" else artist)
        val album = if (albumCol >= 0) c.getString(albumCol) else null
        item.put("album", if (album == null || album == "<unknown>") "" else album)
        val genre = if (genreCol >= 0) c.getString(genreCol) else null
        item.put("genre", if (genre == null || genre == "<unknown>") "" else genre)
        var folder = if (relCol >= 0) (c.getString(relCol) ?: "") else ""
        if (folder.isEmpty() && dataCol >= 0) {
          val path = c.getString(dataCol) ?: ""
          if (path.contains("/")) {
            folder = path.substringBeforeLast('/').removePrefix("/storage/emulated/0").removePrefix("/") + "/"
          }
        }
        item.put("folder", folder)
        target.put(item)
        count++
      }
    }
  }

  private fun resultJson(method: String, note: String): String =
    JSONObject().put("method", method).put("note", note).toString()

  private fun emitProgress(value: Int) {
    try {
      sendEvent("onProgress", mapOf("progress" to value))
    } catch (ignored: Exception) {
      // Fortschritt ist nur Anzeige
    }
  }

  private fun pathOf(uri: String): String = Uri.parse(uri).path ?: uri

  private fun prepareOutput(path: String) {
    val file = File(path)
    file.parentFile?.mkdirs()
    if (file.exists()) file.delete()
  }

  /** Startet einen Transformer-Lauf auf dem Hauptthread und meldet Fortschritt, Ende oder Fehler. */
  private fun runTransform(
    context: Context,
    item: EditedMediaItem,
    outputPath: String,
    audioOnly: Boolean,
    onProgress: (Int) -> Unit,
    onDone: () -> Unit,
    onFail: (Exception) -> Unit
  ) {
    mainHandler.post {
      var finished = false
      val holder = ProgressHolder()
      lateinit var transformer: Transformer

      val poll = object : Runnable {
        override fun run() {
          if (finished) return
          if (transformer.getProgress(holder) != Transformer.PROGRESS_STATE_NOT_STARTED) {
            onProgress(holder.progress)
          }
          mainHandler.postDelayed(this, 500)
        }
      }

      try {
        val builder = Transformer.Builder(context)
        if (audioOnly) {
          builder.setAudioMimeType(MimeTypes.AUDIO_AAC)
        } else {
          builder.setVideoMimeType(MimeTypes.VIDEO_H264)
        }
        transformer = builder
          .addListener(object : Transformer.Listener {
            override fun onCompleted(composition: Composition, exportResult: ExportResult) {
              finished = true
              onDone()
            }

            override fun onError(
              composition: Composition,
              exportResult: ExportResult,
              exportException: ExportException
            ) {
              finished = true
              onFail(exportException)
            }
          })
          .build()
        transformer.start(item, outputPath)
        mainHandler.postDelayed(poll, 500)
      } catch (e: Exception) {
        finished = true
        onFail(e)
      }
    }
  }

  /**
   * Dekodiert die Datei zu PCM (in eine Zwischendatei) und erzeugt zwei WAV-Spuren:
   *   Stereo: Spektral-Trennung (siehe separateSpectral): Instrumental Stereo, Stimme Mono.
   *   Mono:   Stimme = Original, Instrumental = gedaempftes Original (beide Mono).
   * Rueckgabe (JSON-Text): {"method": "ai" | "spectral" | "mono", "note": "..."}.
   * Mit eingebautem KI-Modell wird zuerst dieses benutzt, bei Fehlern das Spektralverfahren.
   */
  private fun separateStemsBlocking(
    context: Context,
    inputUri: String,
    instrumentalPath: String,
    vocalsPath: String
  ): String {
    val extractor = MediaExtractor()
    var codec: MediaCodec? = null
    var instWriter: WavWriter? = null
    var vocWriter: WavWriter? = null
    var finished = false
    var note = ""
    val tempFile = File(instrumentalPath + ".tmp")
    try {
      extractor.setDataSource(context, Uri.parse(inputUri), null)
      var trackFormat: MediaFormat? = null
      var trackIndex = -1
      for (i in 0 until extractor.trackCount) {
        val candidate = extractor.getTrackFormat(i)
        val mime = candidate.getString(MediaFormat.KEY_MIME) ?: continue
        if (mime.startsWith("audio/")) {
          trackIndex = i
          trackFormat = candidate
          break
        }
      }
      val format = trackFormat ?: throw IllegalStateException("Keine Tonspur gefunden")
      extractor.selectTrack(trackIndex)
      val mimeType = format.getString(MediaFormat.KEY_MIME) ?: throw IllegalStateException("Unbekanntes Format")
      val durationUs = if (format.containsKey(MediaFormat.KEY_DURATION)) format.getLong(MediaFormat.KEY_DURATION) else 0L

      var sampleRate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
      var channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
      var isFloat = false
      var storedChannels = 0 // 1 oder 2: so wurde die Zwischendatei geschrieben
      var totalFrames = 0L

      val decoder = MediaCodec.createDecoderByType(mimeType)
      codec = decoder
      decoder.configure(format, null, null, 0)
      decoder.start()

      tempFile.parentFile?.mkdirs()
      val temp = java.io.BufferedOutputStream(java.io.FileOutputStream(tempFile), 1 shl 16)
      val info = MediaCodec.BufferInfo()
      var inputDone = false
      var outputDone = false
      var lastPercent = -10

      while (!outputDone) {
        if (!inputDone) {
          val inIndex = decoder.dequeueInputBuffer(10000)
          if (inIndex >= 0) {
            val inBuffer = decoder.getInputBuffer(inIndex)
            val size = if (inBuffer != null) extractor.readSampleData(inBuffer, 0) else -1
            if (size < 0) {
              decoder.queueInputBuffer(inIndex, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              inputDone = true
            } else {
              decoder.queueInputBuffer(inIndex, 0, size, extractor.sampleTime, 0)
              extractor.advance()
            }
          }
        }

        val outIndex = decoder.dequeueOutputBuffer(info, 10000)
        if (outIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
          val newFormat = decoder.outputFormat
          sampleRate = newFormat.getInteger(MediaFormat.KEY_SAMPLE_RATE)
          channels = newFormat.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
          isFloat = newFormat.containsKey(MediaFormat.KEY_PCM_ENCODING) &&
            newFormat.getInteger(MediaFormat.KEY_PCM_ENCODING) == AudioFormat.ENCODING_PCM_FLOAT
        } else if (outIndex >= 0) {
          val outBuffer = decoder.getOutputBuffer(outIndex)
          if (outBuffer != null && info.size > 0 && channels > 0) {
            if (storedChannels == 0) storedChannels = if (channels == 1) 1 else 2
            outBuffer.position(info.offset)
            outBuffer.limit(info.offset + info.size)
            val ordered = outBuffer.order(ByteOrder.nativeOrder())
            val shorts = if (isFloat) null else ordered.asShortBuffer()
            val floats = if (isFloat) ordered.asFloatBuffer() else null
            val total = if (isFloat) floats!!.remaining() else shorts!!.remaining()
            val frames = total / channels
            val chunk = ByteArray(frames * storedChannels * 2)
            var pos = 0
            for (frame in 0 until frames) {
              var left = 0f
              var right = 0f
              for (ch in 0 until channels) {
                val sample = if (isFloat) floats!!.get() * 32767f else shorts!!.get().toFloat()
                if (ch == 0) left = sample else if (ch == 1) right = sample
              }
              val lv = clampToShort(left).toInt()
              chunk[pos++] = (lv and 0xFF).toByte()
              chunk[pos++] = ((lv shr 8) and 0xFF).toByte()
              if (storedChannels == 2) {
                val rv = clampToShort(right).toInt()
                chunk[pos++] = (rv and 0xFF).toByte()
                chunk[pos++] = ((rv shr 8) and 0xFF).toByte()
              }
            }
            temp.write(chunk, 0, pos)
            totalFrames += frames

            if (durationUs > 0) {
              val percent = (info.presentationTimeUs * 50L / durationUs).toInt()
              if (percent >= lastPercent + 5) {
                lastPercent = percent
                emitProgress(percent.coerceIn(0, 50))
              }
            }
          }
          decoder.releaseOutputBuffer(outIndex, false)
          if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outputDone = true
        }
      }
      temp.close()
      if (totalFrames <= 0L || storedChannels == 0) throw IllegalStateException("Tonspur ist leer")

      if (storedChannels == 2) {
        if (aiModelAvailable(context)) {
          var resampled: File? = null
          try {
            val config = readAiConfig(context) ?: throw IllegalStateException("Modell-Konfiguration fehlt")
            var aiFile = tempFile
            var aiFrames = totalFrames
            if (sampleRate != AI_MODEL_RATE) {
              val target = File(instrumentalPath + ".44k.tmp")
              resampled = target
              aiFrames = resampleStereoPcm(tempFile, totalFrames, sampleRate, AI_MODEL_RATE, target)
              aiFile = target
            }
            val aiInst = WavWriter(instrumentalPath)
            instWriter = aiInst
            val aiVoc = WavWriter(vocalsPath)
            vocWriter = aiVoc
            AiVocalSeparator(context, config).run(aiFile, aiFrames, aiInst, aiVoc) { p ->
              emitProgress(50 + p / 2)
            }
            aiInst.finish(AI_MODEL_RATE, 2)
            aiVoc.finish(AI_MODEL_RATE, 1)
            finished = true
            return resultJson("ai", "")
          } catch (e: Throwable) {
            note = (e.message ?: e.javaClass.simpleName).take(300)
            instWriter?.abort()
            vocWriter?.abort()
            instWriter = null
            vocWriter = null
            File(instrumentalPath).delete()
            File(vocalsPath).delete()
          } finally {
            resampled?.delete()
          }
        } else {
          note = "no_model"
        }
      }

      val vocOut = WavWriter(vocalsPath)
      vocWriter = vocOut
      val instOut = WavWriter(instrumentalPath)
      instWriter = instOut

      if (storedChannels == 1) {
        // Mono: Stimme = Original, Instrumental = gedaempftes Original
        java.io.BufferedInputStream(java.io.FileInputStream(tempFile), 1 shl 16).use { input ->
          val buffer = ByteArray(8192)
          val instBuffer = ByteArray(8192)
          while (true) {
            val read = input.read(buffer)
            if (read <= 0) break
            val even = read - (read % 2)
            var i = 0
            while (i < even) {
              val v = ((buffer[i].toInt() and 0xFF) or (buffer[i + 1].toInt() shl 8)).toShort().toFloat()
              val q = clampToShort(v * MONO_INSTRUMENTAL_GAIN).toInt()
              instBuffer[i] = (q and 0xFF).toByte()
              instBuffer[i + 1] = ((q shr 8) and 0xFF).toByte()
              i += 2
            }
            vocOut.write(buffer, even)
            instOut.write(instBuffer, even)
          }
        }
        instOut.finish(sampleRate, 1)
        vocOut.finish(sampleRate, 1)
        finished = true
        return resultJson("mono", "")
      }

      separateSpectral(tempFile, totalFrames, sampleRate, instOut, vocOut) { p ->
        emitProgress(50 + p / 2)
      }
      instOut.finish(sampleRate, 2)
      vocOut.finish(sampleRate, 1)
      finished = true
      return resultJson("spectral", note)
    } finally {
      try {
        codec?.stop()
      } catch (ignored: Exception) {
      }
      try {
        codec?.release()
      } catch (ignored: Exception) {
      }
      extractor.release()
      tempFile.delete()
      if (!finished) {
        instWriter?.abort()
        vocWriter?.abort()
        File(instrumentalPath).delete()
        File(vocalsPath).delete()
      }
    }
  }

  private fun startExport(
    context: Context,
    inputUri: String,
    outputUri: String,
    cuesJson: String,
    optionsJson: String,
    promise: Promise
  ) {
    val options = JSONObject(optionsJson)
    val highlight = Color.parseColor(options.optString("color", "#F43F5E"))
    val instGain = options.optDouble("instVol", 1.0).toFloat().coerceIn(0f, 1f)
    val vocGain = options.optDouble("vocVol", 0.0).toFloat().coerceIn(0f, 1f)
    val stems = options.optString("stems", "copy")
    val instPath = options.optString("instPath", "")
    val vocPath = options.optString("vocPath", "")

    val cues = parseCues(cuesJson)
    val (width, height) = readVideoSize(context, inputUri)
    val outputPath = pathOf(outputUri)
    prepareOutput(outputPath)

    val overlay = CaptionOverlay(cues, width, height, highlight)
    val overlayEffect = OverlayEffect(ImmutableList.of<TextureOverlay>(overlay))
    val videoEffects: List<Effect> = listOf(overlayEffect)
    val audioProcessors: List<AudioProcessor> =
      if ((stems == "spectral" || stems == "ai") && instPath.isNotEmpty() && vocPath.isNotEmpty()) {
        listOf(StemFileMixProcessor(pathOf(instPath), pathOf(vocPath), instGain, vocGain))
      } else {
        listOf(MixProcessor(instGain, vocGain, stems))
      }
    val editedItem = EditedMediaItem.Builder(MediaItem.fromUri(Uri.parse(inputUri)))
      .setEffects(Effects(audioProcessors, videoEffects))
      .build()

    runTransform(
      context, editedItem, outputPath, false,
      { p -> emitProgress(p) },
      {
        emitProgress(100)
        promise.resolve(outputUri)
      },
      { e -> promise.reject("ERR_EXPORT", e.message ?: "Export fehlgeschlagen", e) }
    )
  }
}
