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
import android.net.Uri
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

private fun clampToShort(value: Float): Short =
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
private class WavWriter(path: String) {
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

    AsyncFunction("separateAudioStems") { inputUri: String, instrumentalOutUri: String, vocalsOutUri: String, promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject("ERR_NO_CONTEXT", "Kein Android-Kontext verfuegbar", null)
      } else {
        // Dekodieren dauert einige Sekunden: eigener Thread
        Thread {
          try {
            val method = separateStemsBlocking(context, inputUri, pathOf(instrumentalOutUri), pathOf(vocalsOutUri))
            promise.resolve(method)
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
   * Dekodiert die Datei zu PCM und erzeugt per Mitte/Seite-Verfahren zwei WAV-Spuren (Mono):
   *   low          = Tiefpass(~120 Hz) auf (L+R)/2          (Bass und Kick)
   *   Instrumental = (L-R)/2 + low                          (mittiger Gesang entfernt, Bass bleibt)
   *   Stimme       = (L+R)/2 - low                          (Mitte ohne Bass)
   * Mono-Dateien: Stimme = Original, Instrumental = gedaempftes Original.
   * Rueckgabe: "midside" oder "mono".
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

      val decoder = MediaCodec.createDecoderByType(mimeType)
      codec = decoder
      decoder.configure(format, null, null, 0)
      decoder.start()

      prepareOutput(instrumentalPath)
      prepareOutput(vocalsPath)
      val instOut = WavWriter(instrumentalPath)
      instWriter = instOut
      val vocOut = WavWriter(vocalsPath)
      vocWriter = vocOut

      var alpha = lowPassAlpha(sampleRate)
      var low = 0f
      var sourceChannels = channels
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
          alpha = lowPassAlpha(sampleRate)
          sourceChannels = channels
        } else if (outIndex >= 0) {
          val outBuffer = decoder.getOutputBuffer(outIndex)
          if (outBuffer != null && info.size > 0 && channels > 0) {
            outBuffer.position(info.offset)
            outBuffer.limit(info.offset + info.size)
            val ordered = outBuffer.order(ByteOrder.nativeOrder())
            val shorts = if (isFloat) null else ordered.asShortBuffer()
            val floats = if (isFloat) ordered.asFloatBuffer() else null
            val total = if (isFloat) floats!!.remaining() else shorts!!.remaining()
            val frames = total / channels
            val instBytes = ByteArray(frames * 2)
            val vocBytes = ByteArray(frames * 2)
            var pos = 0
            for (frame in 0 until frames) {
              var left = 0f
              var right = 0f
              for (ch in 0 until channels) {
                val sample = if (isFloat) floats!!.get() * 32767f else shorts!!.get().toFloat()
                if (ch == 0) left = sample else if (ch == 1) right = sample
              }
              val inst: Float
              val voc: Float
              if (channels == 1) {
                voc = left
                inst = left * MONO_INSTRUMENTAL_GAIN
              } else {
                val mid = (left + right) * 0.5f
                val side = (left - right) * 0.5f
                low += alpha * (mid - low)
                inst = side + low
                voc = mid - low
              }
              val iv = clampToShort(inst).toInt()
              val vv = clampToShort(voc).toInt()
              instBytes[pos] = (iv and 0xFF).toByte()
              instBytes[pos + 1] = ((iv shr 8) and 0xFF).toByte()
              vocBytes[pos] = (vv and 0xFF).toByte()
              vocBytes[pos + 1] = ((vv shr 8) and 0xFF).toByte()
              pos += 2
            }
            instOut.write(instBytes, pos)
            vocOut.write(vocBytes, pos)

            if (durationUs > 0) {
              val percent = (info.presentationTimeUs * 100L / durationUs).toInt()
              if (percent >= lastPercent + 5) {
                lastPercent = percent
                sendEvent("onProgress", mapOf("progress" to percent.coerceIn(0, 100)))
              }
            }
          }
          decoder.releaseOutputBuffer(outIndex, false)
          if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outputDone = true
        }
      }

      instOut.finish(sampleRate, 1)
      vocOut.finish(sampleRate, 1)
      finished = true
      return if (sourceChannels == 1) "mono" else "midside"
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

    val cues = parseCues(cuesJson)
    val (width, height) = readVideoSize(context, inputUri)
    val outputPath = pathOf(outputUri)
    prepareOutput(outputPath)

    val overlay = CaptionOverlay(cues, width, height, highlight)
    val overlayEffect = OverlayEffect(ImmutableList.of<TextureOverlay>(overlay))
    val videoEffects: List<Effect> = listOf(overlayEffect)
    val audioProcessors: List<AudioProcessor> = listOf(MixProcessor(instGain, vocGain, stems))
    val editedItem = EditedMediaItem.Builder(MediaItem.fromUri(Uri.parse(inputUri)))
      .setEffects(Effects(audioProcessors, videoEffects))
      .build()

    runTransform(
      context, editedItem, outputPath, false,
      { p -> sendEvent("onProgress", mapOf("progress" to p)) },
      {
        sendEvent("onProgress", mapOf("progress" to 100))
        promise.resolve(outputUri)
      },
      { e -> promise.reject("ERR_EXPORT", e.message ?: "Export fehlgeschlagen", e) }
    )
  }
}
