@file:OptIn(UnstableApi::class)

package expo.modules.karaokeexport

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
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
import androidx.media3.common.Effect
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.audio.AudioProcessor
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
import java.io.File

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

class KaraokeExportModule : Module() {
  private val mainHandler = Handler(Looper.getMainLooper())

  override fun definition() = ModuleDefinition {
    Name("KaraokeExport")

    Events("onProgress")

    AsyncFunction("exportVideo") { inputUri: String, outputUri: String, cuesJson: String, highlightColor: String, promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject("ERR_NO_CONTEXT", "Kein Android-Kontext verfuegbar", null)
      } else {
        try {
          startExport(context, inputUri, outputUri, cuesJson, highlightColor, promise)
        } catch (e: Exception) {
          promise.reject("ERR_EXPORT", e.message ?: "Export fehlgeschlagen", e)
        }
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

  private fun startExport(
    context: Context,
    inputUri: String,
    outputUri: String,
    cuesJson: String,
    highlightColor: String,
    promise: Promise
  ) {
    val cues = parseCues(cuesJson)
    val (width, height) = readVideoSize(context, inputUri)
    val outputPath = Uri.parse(outputUri).path ?: outputUri
    val outputFile = File(outputPath)
    outputFile.parentFile?.mkdirs()
    if (outputFile.exists()) outputFile.delete()

    val overlay = CaptionOverlay(cues, width, height, Color.parseColor(highlightColor))
    val overlayEffect = OverlayEffect(ImmutableList.of<TextureOverlay>(overlay))
    val videoEffects: List<Effect> = listOf(overlayEffect)
    val effects = Effects(emptyList<AudioProcessor>(), videoEffects)
    val editedItem = EditedMediaItem.Builder(MediaItem.fromUri(Uri.parse(inputUri)))
      .setEffects(effects)
      .build()

    // Transformer muss auf einem Thread mit Looper laufen: Hauptthread
    mainHandler.post {
      var finished = false
      val holder = ProgressHolder()
      lateinit var transformer: Transformer

      val poll = object : Runnable {
        override fun run() {
          if (finished) return
          if (transformer.getProgress(holder) != Transformer.PROGRESS_STATE_NOT_STARTED) {
            sendEvent("onProgress", mapOf("progress" to holder.progress))
          }
          mainHandler.postDelayed(this, 500)
        }
      }

      try {
        transformer = Transformer.Builder(context)
          .setVideoMimeType(MimeTypes.VIDEO_H264)
          .addListener(object : Transformer.Listener {
            override fun onCompleted(composition: Composition, exportResult: ExportResult) {
              finished = true
              sendEvent("onProgress", mapOf("progress" to 100))
              promise.resolve(outputUri)
            }

            override fun onError(
              composition: Composition,
              exportResult: ExportResult,
              exportException: ExportException
            ) {
              finished = true
              promise.reject(
                "ERR_EXPORT",
                exportException.message ?: "Export fehlgeschlagen",
                exportException
              )
            }
          })
          .build()
        transformer.start(editedItem, outputPath)
        mainHandler.postDelayed(poll, 500)
      } catch (e: Exception) {
        finished = true
        promise.reject("ERR_EXPORT", e.message ?: "Export fehlgeschlagen", e)
      }
    }
  }
}
